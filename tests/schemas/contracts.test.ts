import { describe, expect, it } from "vitest";
import { InboxProposal } from "../../schemas/inbox-proposal.ts";
import { AgentBrainPlugin } from "../../schemas/plugin.ts";
import { RoutingPolicy } from "../../schemas/routing-policy.ts";
import { defaultRoutingPolicy } from "../../runtime/routing.ts";

describe("RoutingPolicy", () => {
  it("defaults to one retry and three attempts", () => {
    expect(defaultRoutingPolicy.maxRetriesPerSignature).toBe(1);
    expect(defaultRoutingPolicy.maxAttemptsPerTask).toBe(3);
  });

  it("rejects a policy that leaves a task kind without a route", () => {
    const routes: Record<string, unknown> = { ...defaultRoutingPolicy.routes };
    delete routes.plan;
    expect(RoutingPolicy.safeParse({ ...defaultRoutingPolicy, routes }).success).toBe(false);
  });
});

describe("InboxProposal", () => {
  it("requires the host to state whether protected code is touched", () => {
    const proposal = {
      id: "p1",
      projectId: null,
      sourceNodeId: null,
      kind: "memory",
      rationale: "Seen in two runs",
      target: { repo: "brain", baseSha: "abc" },
      diff: "+ prefers short answers",
      status: "pending",
      appliedSha: null,
    };
    expect(InboxProposal.safeParse(proposal).success).toBe(false);
    expect(InboxProposal.safeParse({ ...proposal, touchesProtected: false }).success).toBe(true);
  });
});

describe("AgentBrainPlugin", () => {
  it("rejects permissions outside the known list", () => {
    const plugin = {
      schemaVersion: 0,
      id: "code-graph",
      version: "0.1.0",
      permissions: ["project:read"],
      caps: { maxUsd: 0.1, maxTurns: 5, tiers: ["haiku"] },
      contributes: { panels: [{ slot: "view", entry: "graph.js" }], hooks: [] },
    };
    expect(AgentBrainPlugin.safeParse(plugin).success).toBe(true);
    const greedy = { ...plugin, permissions: ["host:shell"] };
    expect(AgentBrainPlugin.safeParse(greedy).success).toBe(false);
  });
});
