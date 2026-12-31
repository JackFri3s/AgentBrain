import { join } from "node:path";
import { serve } from "@hono/node-server";
import { DemoAgent } from "../runtime/demo-agent.ts";
import { failInterruptedNodes } from "../runtime/node-runner.ts";
import { Orchestrator } from "../runtime/orchestrator.ts";
import { defaultRoutingPolicy } from "../runtime/routing.ts";
import { openDatabase } from "../storage/database.ts";
import { RunStore } from "../storage/run-store.ts";
import { createApp } from "./app.ts";
import { config, defaultProject } from "./config.ts";
import { EventHub } from "./event-hub.ts";

const store = new RunStore(openDatabase(join(config.dataDir, "agentbrain.db")));
const interrupted = failInterruptedNodes(store);
if (interrupted > 0) console.log(`Marked ${interrupted} interrupted run(s) as failed.`);

const hub = new EventHub();
const agent = new DemoAgent();
const orchestrator = new Orchestrator({
  agent,
  store,
  publish: hub.publish,
  policy: defaultRoutingPolicy,
});

const app = createApp({
  agentMode: agent.mode,
  project: defaultProject,
  store,
  hub,
  orchestrator,
  uiDir: config.uiDir,
});

serve({ fetch: app.fetch, hostname: config.host, port: config.port }, () => {
  console.log(`AgentBrain is running at http://localhost:${config.port}`);
});
