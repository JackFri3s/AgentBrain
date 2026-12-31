import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { Orchestrator } from "../runtime/orchestrator.ts";
import type { Snapshot } from "../schemas/api.ts";
import type { ProjectManifest } from "../schemas/project-manifest.ts";
import type { DeviceStore } from "../storage/device-store.ts";
import type { RunStore } from "../storage/run-store.ts";
import type { SecretFile } from "../storage/secret-file.ts";
import { type DeviceEnv, requireDevice, sameOriginOnly } from "./device-session.ts";
import type { EventHub } from "./event-hub.ts";
import type { Pairing } from "./pairing.ts";
import { runRoutes } from "./routes/runs.ts";
import { sessionRoutes } from "./routes/session.ts";
import { settingsRoutes } from "./routes/settings.ts";

export interface AppDeps {
  agentMode: () => Snapshot["agentMode"];
  project: ProjectManifest;
  store: RunStore;
  devices: DeviceStore;
  apiKey: SecretFile;
  findKeyProblem: (key: string) => Promise<string | null>;
  pairing: Pairing;
  hub: EventHub;
  orchestrator: Orchestrator;
  secureCookies: boolean;
  uiDir: string;
}

export function createApp(deps: AppDeps): Hono<DeviceEnv> {
  const app = new Hono<DeviceEnv>();
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
      },
    }),
  );
  app.use("/api/*", sameOriginOnly);
  app.get("/api/health", (c) => c.json({ ok: true }));
  app.route("/api", sessionRoutes(deps));

  // Everything below needs a paired device.
  app.use("/api/*", requireDevice(deps.devices));
  app.route("/api", runRoutes(deps));
  app.route("/api/settings", settingsRoutes(deps));
  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  app.use("/*", serveStatic({ root: deps.uiDir }));
  return app;
}
