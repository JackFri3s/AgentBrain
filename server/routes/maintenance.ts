import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { failInterruptedNodes } from "../../runtime/node-runner.ts";
import { InstallRequest, type VersionInfo } from "../../schemas/maintenance.ts";
import { InvalidBackup } from "../../storage/backup-store.ts";
import type { AppDeps } from "../app.ts";
import type { DeviceEnv } from "../device-session.ts";
import { buildSnapshot } from "../snapshot.ts";

const BUSY = { error: "Wait for the current run to finish, or stop it first." };

export function maintenanceRoutes(deps: AppDeps): Hono<DeviceEnv> {
  const { backups, hub, orchestrator, release, store, updateFiles } = deps;
  const routes = new Hono<DeviceEnv>();

  routes.get("/backups", (c) => c.json({ backups: backups.list() }));

  routes.post("/backups", (c) => c.json(backups.create()));

  routes.get("/backups/:name", (c) => {
    const name = c.req.param("name");
    const file = backups.read(name);
    if (!file) return c.json({ error: "That backup no longer exists." }, 404);
    c.header("content-type", "application/gzip");
    c.header("content-disposition", `attachment; filename="${name}"`);
    return c.body(new Uint8Array(file));
  });

  routes.post("/restore", bodyLimit({ maxSize: 200 * 1024 ** 2 }), async (c) => {
    const file = new Uint8Array(await c.req.arrayBuffer());
    if (orchestrator.isBusy()) return c.json(BUSY, 409);
    try {
      backups.restore(file);
    } catch (error) {
      if (error instanceof InvalidBackup) return c.json({ error: error.message }, 422);
      throw error;
    }
    failInterruptedNodes(store);
    hub.publish({ type: "snapshot", snapshot: buildSnapshot(deps) });
    return c.json({ ok: true });
  });

  routes.get("/version", (c) => {
    const version: VersionInfo = { release, update: updateFiles.status() };
    return c.json(version);
  });

  routes.get("/update", async (c) => {
    if (!release) return c.json({ available: null });
    try {
      return c.json({ available: await deps.findUpdate(release) });
    } catch (error) {
      console.error("Update check failed:", error);
      return c.json({ error: "Could not check GitHub for updates. Try again later." }, 502);
    }
  });

  routes.post("/update", async (c) => {
    const body = InstallRequest.safeParse(await c.req.json().catch(() => null));
    if (!body.success || !release) return c.json({ error: "Nothing to install." }, 400);
    if (orchestrator.isBusy()) return c.json(BUSY, 409);
    updateFiles.request(body.data.sha);
    return c.json({ ok: true }, 202);
  });

  return routes;
}
