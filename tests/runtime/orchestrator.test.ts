import { describe, expect, it } from "vitest";
import { DemoAgent } from "../../runtime/demo-agent.ts";
import { failInterruptedNodes } from "../../runtime/node-runner.ts";
import { Inbox } from "../../runtime/inbox.ts";
import { Orchestrator } from "../../runtime/orchestrator.ts";
import type { Agent } from "../../runtime/ports.ts";
import { defaultRoutingPolicy } from "../../runtime/routing.ts";
import { RunBudget } from "../../runtime/run-budget.ts";
import type { StreamEvent } from "../../schemas/api.ts";
import { defaultProject } from "../../server/config.ts";
import { openDatabase } from "../../storage/database.ts";
import { ProposalStore } from "../../storage/proposal-store.ts";
import { RunStore } from "../../storage/run-store.ts";
import { FakeMemory } from "../support/fake-memory.ts";

const project = { ...defaultProject, id: "p" };

function setup(agent: Agent = new DemoAgent(0)) {
  const db = openDatabase(":memory:");
  const store = new RunStore(db);
  const memory = new FakeMemory();
  const proposals = new ProposalStore(db);
  const events: StreamEvent[] = [];
  const publish = (event: StreamEvent) => void events.push(event);
  const policy = defaultRoutingPolicy;
  const inbox = new Inbox({ memory, proposals, publish });
  const orchestrator = new Orchestrator({ getAgent: () => agent, store, publish, policy, inbox });
  return { store, events, orchestrator };
}

describe("Orchestrator", () => {
  it("turns a message into a lead, a worker, a report and a reply", async () => {
    const { store, events, orchestrator } = setup();
    await orchestrator.handleMessage(project, "Map the repo").finished;

    const [lead, node] = store.listNodes("p");
    expect(lead).toMatchObject({ status: "done", kind: "lead", parentId: null });
    expect(node!.parentId).toBe(lead!.id);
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
    await orchestrator.handleMessage(project, "please fail").finished;
    expect(store.listNodes("p")[1]).toMatchObject({ status: "failed", result: null });
    expect(store.listMessages("p")[1]!.text).toContain("failed");
  });

  it("treats an agent that stops without a result as a failure", async () => {
    const silent: Agent = {
      mode: "demo",
      async *runLead() {
        yield { type: "log", text: "hello" };
      },
      async *runWorker() {},
    };
    const { store, orchestrator } = setup(silent);
    await orchestrator.handleMessage(project, "x").finished;
    expect(store.listNodes("p")[0]!.status).toBe("failed");
  });

  it("marks runs cut off by a restart as failed", async () => {
    const { store, orchestrator } = setup();
    const { finished } = orchestrator.handleMessage(project, "x");
    expect(failInterruptedNodes(store)).toBe(1);
    expect(store.listNodes("p")[0]!.error!.signature).toBe("interrupted");
    await finished;
  });

  it("stops the whole run, including queued ones", async () => {
    const { store, orchestrator } = setup(new DemoAgent(60_000));
    const first = orchestrator.handleMessage(project, "slow");
    const second = orchestrator.handleMessage(project, "waiting");
    await new Promise((done) => setTimeout(done, 5));
    expect(orchestrator.cancel(first.runId)).toBe(true);
    expect(orchestrator.cancel(second.runId)).toBe(true);
    await second.finished;
    expect(store.listNodes("p").map((n) => n.status)).toEqual(["cancelled", "cancelled"]);
    expect(orchestrator.cancel(first.runId)).toBe(false);
  });
});

describe("RunBudget", () => {
  it("never grants more than the cap, even to nodes running side by side", () => {
    const budget = new RunBudget(1);
    expect([budget.reserve(0.6), budget.reserve(0.6), budget.reserve(0.6)]).toEqual([0.6, 0.4, null]);
    budget.settle(0.6, 0.1);
    expect(budget.reserve(0.6)).toBeCloseTo(0.5);
  });
});
