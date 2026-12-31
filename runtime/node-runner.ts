import { randomUUID } from "node:crypto";
import type { NodeRun } from "../schemas/node-run.ts";
import { AgentFailure } from "./agent-failure.ts";
import type { AgentEvent, Publish, RunStorePort } from "./ports.ts";

export interface RunnerDeps {
  store: RunStorePort;
  publish: Publish;
}

const now = () => new Date().toISOString();

/**
 * Runs one node to the end, recording every step.
 * Never throws for a failed or cancelled task: the returned node says how it ended.
 */
export async function runNode(
  queued: NodeRun,
  start: () => AsyncIterable<AgentEvent>,
  signal: AbortSignal,
  { store, publish }: RunnerDeps,
): Promise<NodeRun> {
  const artifactIds: string[] = [];
  let summary: string | null = null;
  let node = queued;

  const update = (change: Partial<NodeRun>) => {
    node = { ...node, ...change };
    store.saveNode(node);
    publish({ type: "node", node });
  };
  const log = (text: string) => {
    store.addLog({ nodeId: node.id, at: now(), text });
    publish({ type: "activity", nodeId: node.id });
  };
  const record = (event: AgentEvent) => {
    if (event.type === "log") log(event.text);
    else if (event.type === "usage") update({ usage: event.usage });
    else if (event.type === "session") update({ sessionId: event.id });
    else if (event.type === "result") summary = event.summary;
    else {
      const { name, mediaType, content } = event;
      const id = randomUUID();
      store.addArtifact({ id, nodeId: node.id, name, mediaType, content });
      artifactIds.push(id);
      publish({ type: "activity", nodeId: node.id });
    }
  };

  try {
    signal.throwIfAborted();
    update({ status: "running" });
    for await (const event of start()) record(event);
    signal.throwIfAborted();
    if (summary === null) throw new AgentFailure("no_result", "The agent gave no result.");
    update({ status: "done", result: { summary, artifactIds }, endedAt: now() });
  } catch (error) {
    if (signal.aborted) {
      log("Stopped by you");
      update({ status: "cancelled", endedAt: now() });
      return node;
    }
    const excerpt = error instanceof Error ? error.message : String(error);
    const signature = error instanceof AgentFailure ? error.signature : "unexpected";
    log(`Failed: ${excerpt}`);
    update({ status: "failed", error: { signature, excerpt }, endedAt: now() });
  }
  return node;
}

/** After a restart nothing is really running, so say so instead of spinning forever. */
export function failInterruptedNodes(store: RunStorePort): number {
  const nodes = store.listUnfinishedNodes();
  const excerpt = "AgentBrain restarted while this was running.";
  for (const node of nodes) {
    store.saveNode({
      ...node,
      status: "failed",
      error: { signature: "interrupted", excerpt },
      endedAt: now(),
    });
  }
  return nodes.length;
}
