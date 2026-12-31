import { randomUUID } from "node:crypto";
import type { NodeRun } from "../schemas/node-run.ts";
import type { Agent, Publish, RunStorePort } from "./ports.ts";

export interface RunnerDeps {
  agent: Agent;
  store: RunStorePort;
  publish: Publish;
}

const now = () => new Date().toISOString();

/** Runs one node to the end, recording every step. Never throws for a failed task. */
export async function runNode(queued: NodeRun, deps: RunnerDeps): Promise<NodeRun> {
  const { agent, store, publish } = deps;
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

  update({ status: "running" });
  try {
    for await (const event of agent.run(node)) {
      if (event.type === "log") log(event.text);
      else if (event.type === "usage") update({ usage: event.usage });
      else if (event.type === "result") summary = event.summary;
      else {
        const { name, mediaType, content } = event;
        const id = randomUUID();
        store.addArtifact({ id, nodeId: node.id, name, mediaType, content });
        artifactIds.push(id);
        publish({ type: "activity", nodeId: node.id });
      }
    }
    if (summary === null) throw new Error("The agent stopped without a result.");
    update({ status: "done", result: { summary, artifactIds }, endedAt: now() });
  } catch (error) {
    const excerpt = error instanceof Error ? error.message : String(error);
    log(`Failed: ${excerpt}`);
    update({ status: "failed", error: { signature: excerpt, excerpt }, endedAt: now() });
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
