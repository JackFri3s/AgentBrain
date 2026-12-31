import type { ChatMessage, StreamEvent } from "../schemas/api.ts";
import type { InboxProposal, MemoryScope } from "../schemas/inbox-proposal.ts";
import type { Artifact, LogEntry, NodeRun, Usage } from "../schemas/node-run.ts";
import type { TaskRequest } from "./task-request.ts";

/** What the runtime needs from the outside. server/ supplies the implementations. */

/** The lead's ongoing conversation, so a new message can pick up where it left off. */
export interface ChatSession {
  sessionId: string;
  /** Claude reports a resumed session's lifetime cost; this is what was already counted. */
  countedUsd: number;
}

export interface SavedChat extends ChatSession {
  /** The memory this conversation has already been told about. */
  memorySent: string;
}

export interface MemoryPort {
  read(scope: MemoryScope, projectId: string): string;
  /** Returns an id that `revert` accepts. */
  write(scope: MemoryScope, projectId: string, content: string, reason: string): string;
  revert(id: string): boolean;
}

export interface ProposalStorePort {
  save(proposal: InboxProposal): void;
  get(id: string): InboxProposal | null;
  listPending(projectId: string): InboxProposal[];
}

export interface RunStorePort {
  addMessage(message: ChatMessage): void;
  saveNode(node: NodeRun): void;
  listUnfinishedNodes(): NodeRun[];
  addLog(entry: LogEntry): void;
  addArtifact(artifact: Artifact): void;
  getChat(projectId: string): SavedChat | null;
  setChat(projectId: string, chat: SavedChat | null): void;
}

export type Publish = (event: Exclude<StreamEvent, { type: "snapshot" }>) => void;

export type AgentEvent =
  | { type: "log"; text: string }
  | { type: "session"; id: string }
  | { type: "usage"; usage: Usage } // running total for this node
  | { type: "artifact"; name: string; mediaType: string; content: string }
  | { type: "result"; summary: string };

export interface WorkerContext {
  signal: AbortSignal;
  /** The only folder the agent may read. */
  projectPath: string;
  /** What to remember: everything for the lead, only the project's part for workers. */
  memory: string;
}

export interface LeadContext extends WorkerContext {
  chat: ChatSession | null;
  /** True when memory changed after the conversation last saw it. */
  memoryChanged: boolean;
  saveChat(chat: ChatSession): void;
  /** Runs a worker to the end and returns a short report for the lead. */
  dispatch(task: TaskRequest): Promise<string>;
  /** Files a proposal in the inbox and returns a sentence for the lead. */
  proposeMemory(input: unknown): string;
}

/** Both methods yield progress and end with one result. They throw if the task fails. */
export interface Agent {
  readonly mode: "demo" | "live";
  runLead(node: NodeRun, context: LeadContext): AsyncIterable<AgentEvent>;
  runWorker(node: NodeRun, context: WorkerContext): AsyncIterable<AgentEvent>;
}
