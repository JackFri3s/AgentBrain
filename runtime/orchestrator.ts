import { randomUUID } from "node:crypto";
import type { ChatMessage } from "../schemas/api.ts";
import type { NodeRun, TaskBrief } from "../schemas/node-run.ts";
import type { ProjectManifest } from "../schemas/project-manifest.ts";
import type { RoutingPolicy, TaskKind } from "../schemas/routing-policy.ts";
import type { Inbox } from "./inbox.ts";
import { formatMemory } from "./memory-edit.ts";
import { runNode, type RunnerDeps } from "./node-runner.ts";
import type { Agent, ChatSession, LeadContext } from "./ports.ts";
import { routeTask } from "./routing.ts";
import { RunBudget } from "./run-budget.ts";
import type { TaskRequest } from "./task-request.ts";

export interface OrchestratorDeps extends RunnerDeps {
  policy: RoutingPolicy;
  inbox: Inbox;
  /** Asked at the start of each run, so a newly saved API key works right away. */
  getAgent: () => Agent;
}

interface Run {
  id: string;
  project: ProjectManifest;
  agent: Agent;
  budget: RunBudget;
  controller: AbortController;
}

/** Turns a chat message into a run: one lead node, plus the workers it asks for. */
export class Orchestrator {
  private readonly deps: OrchestratorDeps;
  private readonly active = new Map<string, Run>();
  private queue: Promise<void> = Promise.resolve();

  constructor(deps: OrchestratorDeps) {
    this.deps = deps;
  }

  /** Records the message right away. Runs go one at a time, since they share a chat. */
  handleMessage(project: ProjectManifest, text: string): { runId: string; finished: Promise<void> } {
    const run: Run = {
      id: randomUUID(),
      project,
      agent: this.deps.getAgent(),
      budget: new RunBudget(project.runCaps.maxUsd),
      controller: new AbortController(),
    };
    this.active.set(run.id, run);
    this.post(project.id, "user", text);
    const brief = { goal: text, constraints: [], contextRefs: [], doneWhen: [] };
    const granted = run.budget.reserve(this.deps.policy.routes.lead.caps.maxUsd) ?? 0.01;
    const lead = this.createNode(run, "lead", null, brief, granted);
    const finished = this.queue
      .then(() => this.runLead(run, lead))
      .finally(() => this.active.delete(run.id));
    this.queue = finished.catch(() => {});
    return { runId: run.id, finished };
  }

  /** Stops the lead and every worker in the run. False if it already ended. */
  cancel(runId: string): boolean {
    const run = this.active.get(runId);
    run?.controller.abort();
    return run !== undefined;
  }

  isBusy(): boolean {
    return this.active.size > 0;
  }

  /** Forgets the conversation, which also keeps long chats from getting expensive. */
  startNewChat(projectId: string): void {
    this.deps.store.setChat(projectId, null);
    this.post(projectId, "note", "New chat. Earlier messages are no longer remembered.");
  }

  private async runLead(run: Run, lead: NodeRun): Promise<void> {
    const { store } = this.deps;
    const { signal } = run.controller;
    const projectId = run.project.id;
    const chat = run.agent.mode === "live" ? store.getChat(projectId) : null;
    const memory = formatMemory(this.deps.inbox.readMemory(projectId));
    const context: LeadContext = {
      signal,
      projectPath: run.project.repoPath,
      memory,
      memoryChanged: chat?.memorySent !== memory,
      chat,
      saveChat: (next: ChatSession) => store.setChat(projectId, { ...next, memorySent: memory }),
      dispatch: (task) => this.runWorker(run, lead.id, task),
      proposeMemory: (input) => this.deps.inbox.propose(lead, input),
    };
    const ended = await runNode(lead, () => run.agent.runLead(lead, context), signal, this.deps);

    if (ended.status === "cancelled") this.post(projectId, "note", "Stopped.");
    else if (ended.result) this.post(projectId, "assistant", ended.result.summary);
    else this.post(projectId, "assistant", `That did not work. ${ended.error?.excerpt}`);
  }

  private async runWorker(run: Run, leadId: string, task: TaskRequest): Promise<string> {
    const { signal } = run.controller;
    const { kind, ...brief } = task;
    const wanted = this.deps.policy.routes[kind].caps.maxUsd;
    const granted = run.budget.reserve(wanted);
    if (granted === null) {
      return "Not started: this run has used its spending cap. Answer with what you have.";
    }
    const node = this.createNode(run, kind, leadId, brief, granted);
    const memory = this.deps.inbox.readMemory(run.project.id).project;
    const context = { signal, projectPath: run.project.repoPath, memory };
    const ended = await runNode(node, () => run.agent.runWorker(node, context), signal, this.deps);
    run.budget.settle(granted, ended.usage.estimatedUsd);
    return ended.result?.summary ?? `The worker failed: ${ended.error?.excerpt ?? "stopped"}`;
  }

  private post(projectId: string, role: ChatMessage["role"], text: string): void {
    const createdAt = new Date().toISOString();
    const message: ChatMessage = { id: randomUUID(), projectId, role, text, createdAt };
    this.deps.store.addMessage(message);
    this.deps.publish({ type: "message", message });
  }

  private createNode(
    run: Run,
    kind: TaskKind,
    parentId: string | null,
    brief: TaskBrief,
    maxUsd: number,
  ): NodeRun {
    const route = routeTask(this.deps.policy, kind);
    const node: NodeRun = {
      ...route,
      caps: { ...route.caps, maxUsd },
      id: randomUUID(),
      runId: run.id,
      projectId: run.project.id,
      parentId,
      retryOf: null,
      status: "queued",
      brief,
      result: null,
      error: null,
      sessionId: null,
      worktree: null,
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, estimatedUsd: 0 },
      simulated: run.agent.mode === "demo",
      createdAt: new Date().toISOString(),
      endedAt: null,
    };
    this.deps.store.saveNode(node);
    this.deps.publish({ type: "node", node });
    return node;
  }
}
