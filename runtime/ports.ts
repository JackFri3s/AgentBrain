import type { ChatMessage, StreamEvent } from "../schemas/api.ts";
import type { Artifact, LogEntry, NodeRun, Usage } from "../schemas/node-run.ts";

/** What the runtime needs from the outside. server/ supplies the implementations. */

export interface RunStorePort {
  addMessage(message: ChatMessage): void;
  saveNode(node: NodeRun): void;
  listUnfinishedNodes(): NodeRun[];
  addLog(entry: LogEntry): void;
  addArtifact(artifact: Artifact): void;
}

export type Publish = (event: Exclude<StreamEvent, { type: "snapshot" }>) => void;

export type AgentEvent =
  | { type: "log"; text: string }
  | { type: "usage"; usage: Usage } // running total for this node
  | { type: "artifact"; name: string; mediaType: string; content: string }
  | { type: "result"; summary: string };

export interface Agent {
  readonly mode: "demo" | "live";
  /** Yields progress and ends with one result. Throws if the task fails. */
  run(node: NodeRun): AsyncIterable<AgentEvent>;
}
