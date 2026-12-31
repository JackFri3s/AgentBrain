import { Hono } from "hono";
import type { AppDeps } from "../app.ts";
import type { DeviceEnv } from "../device-session.ts";

export function inboxRoutes({ inbox, project }: AppDeps): Hono<DeviceEnv> {
  const routes = new Hono<DeviceEnv>();

  routes.get("/memory", (c) => c.json(inbox.readMemory(project.id)));

  for (const decision of ["approve", "reject", "undo"] as const) {
    routes.post(`/:id/${decision}`, (c) => {
      const problem = inbox[decision](c.req.param("id"));
      return problem ? c.json({ error: problem }, 409) : c.json({ ok: true });
    });
  }

  return routes;
}
