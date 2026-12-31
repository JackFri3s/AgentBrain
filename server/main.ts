import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { ClaudeAgent } from "../runtime/agent-sdk.ts";
import { DemoAgent } from "../runtime/demo-agent.ts";
import { Inbox } from "../runtime/inbox.ts";
import { findKeyProblem } from "../runtime/key-check.ts";
import { failInterruptedNodes } from "../runtime/node-runner.ts";
import { Orchestrator } from "../runtime/orchestrator.ts";
import { defaultRoutingPolicy } from "../runtime/routing.ts";
import { BackupStore } from "../storage/backup-store.ts";
import { openDatabase } from "../storage/database.ts";
import { DeviceStore } from "../storage/device-store.ts";
import { MemoryRepo } from "../storage/memory-repo.ts";
import { ProposalStore } from "../storage/proposal-store.ts";
import { RunStore } from "../storage/run-store.ts";
import { SecretFile } from "../storage/secret-file.ts";
import { UpdateFiles } from "../storage/update-files.ts";
import { createApp } from "./app.ts";
import { startDailyBackups } from "./backup-schedule.ts";
import { config, defaultProject } from "./config.ts";
import { EventHub } from "./event-hub.ts";
import { findUpdate } from "./github-updates.ts";
import { generateCode, Pairing } from "./pairing.ts";

mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
const db = openDatabase(join(config.dataDir, "agentbrain.db"));
const store = new RunStore(db);
const devices = new DeviceStore(db);
const memory = new MemoryRepo(join(config.dataDir, "brain"));
const proposals = new ProposalStore(db);
const backups = new BackupStore(db, join(config.dataDir, "backups"), memory);
startDailyBackups(backups);
const apiKey = new SecretFile(join(config.dataDir, "anthropic-key"));
const setupCode = new SecretFile(join(config.dataDir, "setup-code"));

const interrupted = failInterruptedNodes(store);
if (interrupted > 0) console.log(`Marked ${interrupted} interrupted run(s) as failed.`);

const getAgent = () => {
  const key = apiKey.read();
  if (!key) return new DemoAgent();
  return new ClaudeAgent({ apiKey: key, configDir: join(config.dataDir, "claude") });
};

const hub = new EventHub();
const inbox = new Inbox({ memory, proposals, publish: hub.publish });
const app = createApp({
  agentMode: () => (apiKey.read() ? "live" : "demo"),
  project: defaultProject,
  store,
  proposals,
  inbox,
  devices,
  apiKey,
  findKeyProblem,
  pairing: new Pairing(setupCode),
  hub,
  orchestrator: new Orchestrator({
    getAgent,
    store,
    publish: hub.publish,
    policy: defaultRoutingPolicy,
    inbox,
  }),
  backups,
  release: config.release,
  findUpdate: (release) => findUpdate(config.updateSource, release),
  updateFiles: new UpdateFiles({
    request: join(config.dataDir, "update-request"),
    status: config.updateStatusFile,
  }),
  secureCookies: config.secureCookies,
  uiDir: config.uiDir,
});

serve({ fetch: app.fetch, hostname: config.host, port: config.port }, () => {
  const url = `http://localhost:${config.port}`;
  console.log(`AgentBrain is running at ${url}`);
  if (devices.list().length > 0) return;
  // On a server the code was chosen during setup and must not end up in the logs.
  if (setupCode.read() && config.secureCookies) return;
  if (!setupCode.read()) setupCode.write(generateCode());
  console.log(`Pair your first device here: ${url}/#pair=${setupCode.read()}`);
});
