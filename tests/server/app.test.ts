import { expect, it } from "vitest";
import { DemoAgent } from "../../runtime/demo-agent.ts";
import { Orchestrator } from "../../runtime/orchestrator.ts";
import { defaultRoutingPolicy } from "../../runtime/routing.ts";
import { StreamEvent } from "../../schemas/api.ts";
import { createApp } from "../../server/app.ts";
import { defaultProject } from "../../server/config.ts";
import { EventHub } from "../../server/event-hub.ts";
import { openDatabase } from "../../storage/database.ts";
import { RunStore } from "../../storage/run-store.ts";

function setup() {
  const store = new RunStore(openDatabase(":memory:"));
  const hub = new EventHub();
  const agent = new DemoAgent(0);
  const policy = defaultRoutingPolicy;
  const orchestrator = new Orchestrator({ agent, store, publish: hub.publish, policy });
  return createApp({
    agentMode: "demo",
    project: defaultProject,
    store,
    hub,
    orchestrator,
    uiDir: "dist",
  });
}

const post = (text: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ text }),
});

it("streams a snapshot first, then the run as it happens", async () => {
  const app = setup();
  const abort = new AbortController();
  const response = await app.request("/api/events", { signal: abort.signal });
  expect((await app.request("/api/messages", post("hello"))).status).toBe(202);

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
  abort.abort();
  await reader.cancel();

  expect(events[0]!.type).toBe("snapshot");
  expect(events.some((e) => e.type === "node" && e.node.status === "done")).toBe(true);
});

it("rejects empty and malformed messages", async () => {
  const app = setup();
  expect((await app.request("/api/messages", post("   "))).status).toBe(400);
  const broken = { method: "POST", body: "{" };
  expect((await app.request("/api/messages", broken)).status).toBe(400);
});
