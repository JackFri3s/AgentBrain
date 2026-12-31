import { describe, expect, it } from "vitest";
import { DemoAgent } from "../../runtime/demo-agent.ts";
import { failInterruptedNodes } from "../../runtime/node-runner.ts";
import { Orchestrator } from "../../runtime/orchestrator.ts";
import type { Agent } from "../../runtime/ports.ts";
import { defaultRoutingPolicy } from "../../runtime/routing.ts";
import type { StreamEvent } from "../../schemas/api.ts";
import { openDatabase } from "../../storage/database.ts";
import { RunStore } from "../../storage/run-store.ts";

function setup(agent: Agent = new DemoAgent(0)) {
  const store = new RunStore(openDatabase(":memory:"));
  const events: StreamEvent[] = [];
  const publish = (event: StreamEvent) => void events.push(event);
  const orchestrator = new Orchestrator({ agent, store, publish, policy: defaultRoutingPolicy });
  return { store, events, orchestrator };
}

describe("Orchestrator", () => {
  it("turns a message into one node, one output and a reply", async () => {
    const { store, events, orchestrator } = setup();
    await orchestrator.handleMessage("p", "Map the repo").finished;

    const [node] = store.listNodes("p");
    expect(node).toMatchObject({ status: "done", kind: "scout", tier: "haiku" });
    const [artifact] = store.listArtifacts(node!.id);
    expect(artifact!.content).toContain("Map the repo");
    expect(node!.result!.artifactIds).toEqual([artifact!.id]);
    expect(store.listMessages("p").map((m) => m.role)).toEqual(["user", "assistant"]);

    const statuses = events.flatMap((e) => (e.type === "node" ? [e.node.status] : []));
    expect([...new Set(statuses)]).toEqual(["queued", "running", "done"]);
  });

  it("records a failure and tells the user", async () => {
    const { store, orchestrator } = setup();
    await orchestrator.handleMessage("p", "please fail").finished;
    expect(store.listNodes("p")[0]).toMatchObject({ status: "failed", result: null });
    expect(store.listMessages("p")[1]!.text).toContain("failed");
  });

  it("treats an agent that stops without a result as a failure", async () => {
    const silent: Agent = {
      mode: "demo",
      async *run() {
        yield { type: "log", text: "hello" };
      },
    };
    const { store, orchestrator } = setup(silent);
    await orchestrator.handleMessage("p", "x").finished;
    expect(store.listNodes("p")[0]!.status).toBe("failed");
  });

  it("marks runs cut off by a restart as failed", async () => {
    const { store, orchestrator } = setup();
    const { finished } = orchestrator.handleMessage("p", "x");
    expect(failInterruptedNodes(store)).toBe(1);
    expect(store.listNodes("p")[0]!.error!.signature).toBe("interrupted");
    await finished;
  });
});
