import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ClaudeAgent } from "../../runtime/agent-sdk.ts";
import { Orchestrator } from "../../runtime/orchestrator.ts";
import { defaultRoutingPolicy } from "../../runtime/routing.ts";
import { defaultProject } from "../../server/config.ts";
import { openDatabase } from "../../storage/database.ts";
import { RunStore } from "../../storage/run-store.ts";
import { type MockReply, type MockRequest, startMockClaudeApi } from "../support/mock-claude-api.ts";

/** The real Agent SDK against a local mock API: free, and close to production. */
async function setup(respond: (request: MockRequest) => MockReply) {
  const api = await startMockClaudeApi(respond);
  const env = { ...process.env, ANTHROPIC_BASE_URL: api.url, NO_PROXY: "127.0.0.1" };
  const configDir = mkdtempSync(join(tmpdir(), "claude-"));
  const agent = new ClaudeAgent({ apiKey: "sk-ant-mock", configDir, env });
  const store = new RunStore(openDatabase(":memory:"));
  const policy = defaultRoutingPolicy;
  const orchestrator = new Orchestrator({ getAgent: () => agent, store, publish: () => {}, policy });
  const send = (text: string) => orchestrator.handleMessage(defaultProject, text);
  return { api, store, orchestrator, send };
}

const isLead = (r: MockRequest) => r.model.includes("opus");
const answered = (r: MockRequest) =>
  JSON.stringify(r.messages.findLast((m) => m.role === "user")).includes("tool_result");
const task = { kind: "scout", goal: "g", constraints: [], contextRefs: [], doneWhen: [] };
const dispatch = { type: "tool_use", name: "mcp__agentbrain__dispatch_task", input: task } as const;
const text = (value: string): MockReply => ({ blocks: [{ type: "text", text: value }] });

it("dispatches a read-only worker, then counts each turn's cost once", async () => {
  const { api, store, send } = await setup((r) => {
    if (isLead(r)) return answered(r) ? text("All good.") : { blocks: [dispatch] };
    if (answered(r)) return text("## Summary\nShort answer.\n\n## Details\nLong part.");
    const outside = { type: "tool_use", name: "Read", input: { file_path: "/etc/hostname" } } as const;
    return { blocks: [outside] };
  });
  await send("one").finished;
  await send("two").finished;
  api.close();

  const [lead, worker, secondLead] = store.listNodes(defaultProject.id);
  expect(lead).toMatchObject({ status: "done", simulated: false });
  expect(worker).toMatchObject({ status: "done", result: { summary: "Short answer." } });
  expect(store.listArtifacts(worker!.id)[0]!.content).toContain("Long part.");
  expect(lead!.usage.estimatedUsd).toBeCloseTo(0.012);
  expect(secondLead!.usage.estimatedUsd).toBeCloseTo(0.012);

  const sent = JSON.stringify(api.requests);
  expect(sent).toContain("Only files inside the project folder can be read.");
  // The second message continues the first conversation.
  expect(JSON.stringify(api.requests.filter(isLead).at(-1))).toContain("All good.");
}, 30_000);

it("stops at the spending cap and keeps the cost", async () => {
  const { api, store, send } = await setup(() => ({
    blocks: [dispatch],
    usage: { input: 200_000, output: 0 },
  }));
  await send("expensive").finished;
  api.close();
  const lead = store.listNodes(defaultProject.id)[0]!;
  expect(lead.error?.signature).toBe("budget_cap");
  expect(lead.usage.estimatedUsd).toBeGreaterThan(0.5);
}, 30_000);

it("starts over when the saved conversation is gone", async () => {
  const { api, store, send } = await setup(() => text("Hello"));
  const sessionId = "00000000-0000-4000-8000-000000000000";
  store.setChat(defaultProject.id, { sessionId, countedUsd: 1 });
  await send("hi").finished;
  api.close();
  expect(store.listNodes(defaultProject.id)[0]!.error?.excerpt).toBeUndefined();
  expect(store.getChat(defaultProject.id)!.sessionId).not.toBe(sessionId);
}, 30_000);
