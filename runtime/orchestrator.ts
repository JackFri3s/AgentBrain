import { randomUUID } from "node:crypto";
import type { ChatMessage } from "../schemas/api.ts";
import type { NodeRun } from "../schemas/node-run.ts";
import type { RoutingPolicy } from "../schemas/routing-policy.ts";
import { runNode, type RunnerDeps } from "./node-runner.ts";
import { routeTask } from "./routing.ts";

export interface OrchestratorDeps extends RunnerDeps {
  policy: RoutingPolicy;
}

/**
 * Turns a chat message into work. For now every message becomes one scout node;
 * step 2 puts a Claude session here that decides what to dispatch.
 */
export class Orchestrator {
  private readonly deps: OrchestratorDeps;

  constructor(deps: OrchestratorDeps) {
    this.deps = deps;
  }

  /** Records the message right away; `finished` settles once the reply is posted. */
  handleMessage(projectId: string, text: string): { finished: Promise<void> } {
    this.post(projectId, "user", text);
    const node = this.createNode(projectId, text);
    this.deps.store.saveNode(node);
    this.deps.publish({ type: "node", node });
    return { finished: this.runAndReply(node) };
  }

  private async runAndReply(node: NodeRun): Promise<void> {
    const ended = await runNode(node, this.deps);
    const reply = ended.result?.summary ?? `That run failed: ${ended.error?.excerpt}`;
    this.post(node.projectId, "assistant", reply);
  }

  private post(projectId: string, role: ChatMessage["role"], text: string): void {
    const createdAt = new Date().toISOString();
    const message: ChatMessage = { id: randomUUID(), projectId, role, text, createdAt };
    this.deps.store.addMessage(message);
    this.deps.publish({ type: "message", message });
  }

  private createNode(projectId: string, goal: string): NodeRun {
    return {
      ...routeTask(this.deps.policy, "scout"),
      id: randomUUID(),
      runId: randomUUID(),
      projectId,
      parentId: null,
      retryOf: null,
      status: "queued",
      brief: { goal, constraints: ["Read only"], contextRefs: [], doneWhen: [] },
      result: null,
      error: null,
      sessionId: null,
      worktree: null,
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, estimatedUsd: 0 },
      createdAt: new Date().toISOString(),
      endedAt: null,
    };
  }
}
