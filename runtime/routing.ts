import type { NodeRun } from "../schemas/node-run.ts";
import { RoutingPolicy, type TaskKind } from "../schemas/routing-policy.ts";

const caps = { maxUsd: 0.5, maxTurns: 30 };

export const defaultRoutingPolicy = RoutingPolicy.parse({
  schemaVersion: 1,
  routes: {
    lead: { tier: "opus", effort: "medium", caps },
    plan: { tier: "opus", effort: "high", caps },
    diagnose: { tier: "opus", effort: "high", caps },
    implement: { tier: "sonnet", effort: "medium", caps },
    write: { tier: "sonnet", effort: "medium", caps },
    scout: { tier: "haiku", effort: "low", caps },
    summarize: { tier: "haiku", effort: "low", caps },
  },
  onExhausted: "escalate",
});

export function routeTask(
  policy: RoutingPolicy,
  kind: TaskKind,
): Pick<NodeRun, "kind" | "tier" | "effort" | "caps"> {
  return { kind, ...policy.routes[kind] };
}
