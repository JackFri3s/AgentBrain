import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { DemoAgent } from "../../runtime/demo-agent.ts";
import { Inbox } from "../../runtime/inbox.ts";
import { Orchestrator } from "../../runtime/orchestrator.ts";
import { defaultRoutingPolicy } from "../../runtime/routing.ts";
import { StreamEvent } from "../../schemas/api.ts";
import { createApp } from "../../server/app.ts";
import { defaultProject } from "../../server/config.ts";
import { EventHub } from "../../server/event-hub.ts";
import { Pairing } from "../../server/pairing.ts";
import { openDatabase } from "../../storage/database.ts";
import { BackupStore } from "../../storage/backup-store.ts";
import { DeviceStore } from "../../storage/device-store.ts";
import { MemoryRepo } from "../../storage/memory-repo.ts";
import { ProposalStore } from "../../storage/proposal-store.ts";
import { RunStore } from "../../storage/run-store.ts";
import { SecretFile } from "../../storage/secret-file.ts";
import { UpdateFiles } from "../../storage/update-files.ts";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "app-"));
  const db = openDatabase(":memory:");
  const store = new RunStore(db);
  const devices = new DeviceStore(db);
  const hub = new EventHub();
  const setupCode = new SecretFile(join(dir, "setup-code"));
  setupCode.write("first-code");
  const apiKey = new SecretFile(join(dir, "key"));
  const getAgent = () => new DemoAgent(0);
  const policy = defaultRoutingPolicy;
  const memory = new MemoryRepo(join(dir, "brain"));
  const proposals = new ProposalStore(db);
  const inbox = new Inbox({ memory, proposals, publish: hub.publish });
  const app = createApp({
    agentMode: () => (apiKey.read() ? "live" : "demo"),
    project: defaultProject,
    store,
    proposals,
    inbox,
    devices,
    apiKey,
    findKeyProblem: async (key) => (key.startsWith("bad") ? "Not accepted" : null),
    pairing: new Pairing(setupCode),
    hub,
    orchestrator: new Orchestrator({ getAgent, store, publish: hub.publish, policy, inbox }),
    backups: new BackupStore(db, join(dir, "backups"), memory),
    release: "a".repeat(40),
    findUpdate: async () => null,
    updateFiles: new UpdateFiles({ request: join(dir, "request"), status: join(dir, "status") }),
    secureCookies: true,
    uiDir: "dist",
  });
  const call = (method: string, path: string, body?: unknown, headers = {}) =>
    app.request(`/api${path}`, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const pair = async (code: string) => {
    const response = await call("POST", "/pair", { code, name: "Phone" });
    return { status: response.status, setCookie: response.headers.get("set-cookie") ?? "" };
  };
  return { app, call, pair, devices };
}

const asDevice = (setCookie: string) => ({ cookie: setCookie.split(";")[0]! });

it("lets nobody in without pairing, and each code works once", async () => {
  const { call, pair } = setup();
  for (const [method, path] of [
    ["GET", "/events"],
    ["POST", "/messages"],
    ["GET", "/nodes/x"],
    ["GET", "/settings"],
    ["PUT", "/settings/key"],
    ["POST", "/settings/pairing-codes"],
    ["GET", "/inbox/memory"],
    ["POST", "/inbox/x/approve"],
    ["GET", "/maintenance/backups"],
    ["POST", "/maintenance/restore"],
    ["POST", "/maintenance/update"],
  ] as const) {
    expect((await call(method, path)).status, path).toBe(401);
  }
  const first = await pair("first-code");
  expect(first.status).toBe(200);
  expect(first.setCookie).toMatch(/HttpOnly/);
  expect(first.setCookie).toMatch(/Secure/);
  expect((await pair("first-code")).status).toBe(403);

  const issued = await call("POST", "/settings/pairing-codes", {}, asDevice(first.setCookie));
  const { code } = (await issued.json()) as { code: string };
  expect((await pair(code)).status).toBe(200);
});

it("pauses pairing after too many wrong codes", async () => {
  const { pair } = setup();
  for (let i = 0; i < 10; i++) expect((await pair("guess")).status).toBe(403);
  expect((await pair("first-code")).status).toBe(429);
});

it("refuses requests from other websites", async () => {
  const { call, pair } = setup();
  const device = asDevice((await pair("first-code")).setCookie);
  const headers = { ...device, "sec-fetch-site": "cross-site" };
  expect((await call("POST", "/messages", { text: "x" }, headers)).status).toBe(403);
});

it("stores a working key without ever showing it", async () => {
  const { call, pair } = setup();
  const device = asDevice((await pair("first-code")).setCookie);
  const save = (key: string) => call("PUT", "/settings/key", { key }, device);
  expect((await save("bad-key-that-is-long-enough")).status).toBe(422);
  expect((await save("sk-ant-secret-long-enough")).status).toBe(200);
  const settings = await (await call("GET", "/settings", undefined, device)).text();
  expect(settings).toContain('"hasKey":true');
  expect(settings).not.toContain("secret");
});

it("streams a snapshot, then the run, and cuts off a removed device", async () => {
  const { app, call, pair, devices } = setup();
  const device = asDevice((await pair("first-code")).setCookie);
  const response = await app.request("/api/events", { headers: device });
  expect((await call("POST", "/messages", { text: "hello" }, device)).status).toBe(202);

  const events: StreamEvent[] = [];
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  const replied = () => events.some((e) => e.type === "message" && e.message.role === "assistant");
  while (!replied()) {
    buffer += (await reader.read()).value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) {
      events.push(StreamEvent.parse(JSON.parse(block.replace(/^data: /, ""))));
    }
  }
  expect(events[0]!.type).toBe("snapshot");
  expect(events.some((e) => e.type === "node" && e.node.status === "done")).toBe(true);

  devices.remove(devices.list()[0]!.id);
  expect((await call("POST", "/messages", { text: "again" }, device)).status).toBe(401);
  await reader.cancel();
});

it("only accepts a commit as the version to install", async () => {
  const { call, pair } = setup();
  const device = asDevice((await pair("first-code")).setCookie);
  const install = (sha: string) => call("POST", "/maintenance/update", { sha }, device);
  expect((await install("main; rm -rf /")).status).toBe(400);
  expect((await install("b".repeat(40))).status).toBe(202);
  const version = await (await call("GET", "/maintenance/version", undefined, device)).json();
  expect(version).toMatchObject({ update: { state: "requested" } });
});
