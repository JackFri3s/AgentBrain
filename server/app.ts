import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { Orchestrator } from "../runtime/orchestrator.ts";
import {
  type NodeDetail,
  SendMessageRequest,
  type Snapshot,
  type StreamEvent,
} from "../schemas/api.ts";
import type { ProjectManifest } from "../schemas/project-manifest.ts";
import type { RunStore } from "../storage/run-store.ts";
import type { EventHub } from "./event-hub.ts";

export interface AppDeps {
  agentMode: Snapshot["agentMode"];
  project: ProjectManifest;
  store: RunStore;
  hub: EventHub;
  orchestrator: Orchestrator;
  uiDir: string;
}

const PING_MS = 20_000;

export function createApp(deps: AppDeps): Hono {
  const { agentMode, project, store, hub, orchestrator } = deps;
  const app = new Hono();

  const snapshot = (): Snapshot => ({
    agentMode,
    project,
    messages: store.listMessages(project.id),
    nodes: store.listNodes(project.id),
  });

  app.get("/api/events", (c) =>
    streamSSE(c, async (stream) => {
      const send = (event: StreamEvent) => void stream.writeSSE({ data: JSON.stringify(event) });
      // Subscribing and snapshotting in the same tick means no event can slip between them.
      const unsubscribe = hub.subscribe(send);
      stream.onAbort(unsubscribe);
      send({ type: "snapshot", snapshot: snapshot() });
      while (!stream.aborted) {
        await stream.sleep(PING_MS);
        await stream.writeSSE({ event: "ping", data: "" });
      }
    }),
  );

  app.post("/api/messages", async (c) => {
    const body = SendMessageRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Message text is required." }, 400);
    const { finished } = orchestrator.handleMessage(project.id, body.data.text);
    finished.catch((error: unknown) => console.error("Run could not be recorded:", error));
    return c.json({ ok: true }, 202);
  });

  app.get("/api/nodes/:id", (c) => {
    const id = c.req.param("id");
    const detail: NodeDetail = { logs: store.listLogs(id), artifacts: store.listArtifacts(id) };
    return c.json(detail);
  });

  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));
  app.use("/*", serveStatic({ root: deps.uiDir }));
  return app;
}
