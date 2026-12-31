import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import {
  type NodeDetail,
  SendMessageRequest,
  type Snapshot,
  type StreamEvent,
} from "../../schemas/api.ts";
import type { AppDeps } from "../app.ts";
import type { DeviceEnv } from "../device-session.ts";

const PING_MS = 20_000;

export function runRoutes(deps: AppDeps): Hono<DeviceEnv> {
  const { project, store, devices, hub, orchestrator } = deps;
  const routes = new Hono<DeviceEnv>();

  const snapshot = (): Snapshot => ({
    agentMode: deps.agentMode(),
    project,
    messages: store.listMessages(project.id),
    nodes: store.listNodes(project.id),
  });

  routes.get("/events", (c) =>
    streamSSE(c, async (stream) => {
      const deviceId = c.get("device").id;
      const send = (event: StreamEvent) => {
        // A removed device must stop receiving at once, not at its next request.
        if (devices.exists(deviceId)) void stream.writeSSE({ data: JSON.stringify(event) });
        else stream.abort();
      };
      // Subscribing and snapshotting in the same tick means no event can slip between them.
      const unsubscribe = hub.subscribe(send);
      stream.onAbort(unsubscribe);
      send({ type: "snapshot", snapshot: snapshot() });
      while (!stream.aborted && devices.exists(deviceId)) {
        await stream.sleep(PING_MS);
        await stream.writeSSE({ event: "ping", data: "" });
      }
      unsubscribe();
    }),
  );

  routes.post("/messages", async (c) => {
    const body = SendMessageRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Message text is required." }, 400);
    const { finished } = orchestrator.handleMessage(project, body.data.text);
    finished.catch((error: unknown) => console.error("Run could not be recorded:", error));
    return c.json({ ok: true }, 202);
  });

  routes.post("/chat/new", (c) => {
    orchestrator.startNewChat(project.id);
    return c.json({ ok: true });
  });

  routes.post("/runs/:id/cancel", (c) => {
    // Already finished is fine: the result the person wanted is that it is not running.
    return c.json({ stopped: orchestrator.cancel(c.req.param("id")) });
  });

  routes.get("/nodes/:id", (c) => {
    const id = c.req.param("id");
    const detail: NodeDetail = { logs: store.listLogs(id), artifacts: store.listArtifacts(id) };
    return c.json(detail);
  });

  return routes;
}
