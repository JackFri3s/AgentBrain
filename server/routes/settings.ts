import { Hono } from "hono";
import { SaveKeyRequest, type Settings } from "../../schemas/device.ts";
import type { AppDeps } from "../app.ts";
import type { DeviceEnv } from "../device-session.ts";

export function settingsRoutes(deps: AppDeps): Hono<DeviceEnv> {
  const { apiKey, devices, hub, pairing } = deps;
  const routes = new Hono<DeviceEnv>();

  routes.get("/", (c) => {
    // The key itself never leaves the server again, only whether there is one.
    const settings: Settings = { hasKey: apiKey.read() !== null, devices: devices.list() };
    return c.json(settings);
  });

  routes.put("/key", async (c) => {
    const body = SaveKeyRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "That does not look like an API key." }, 400);
    const problem = await deps.findKeyProblem(body.data.key);
    if (problem) return c.json({ error: problem }, 422);
    apiKey.write(body.data.key);
    hub.publish({ type: "mode", agentMode: deps.agentMode() });
    return c.json({ ok: true });
  });

  routes.delete("/key", (c) => {
    apiKey.remove();
    hub.publish({ type: "mode", agentMode: deps.agentMode() });
    return c.json({ ok: true });
  });

  routes.post("/pairing-codes", (c) => c.json(pairing.issue()));

  routes.delete("/devices/:id", (c) => {
    const id = c.req.param("id");
    if (id === c.get("device").id) {
      return c.json({ error: "Remove this device from another one." }, 409);
    }
    return c.json({ removed: devices.remove(id) });
  });

  return routes;
}
