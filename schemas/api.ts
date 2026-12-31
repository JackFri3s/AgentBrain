import { z } from "zod";
import { InboxProposal } from "./inbox-proposal.ts";
import { Artifact, LogEntry, NodeRun } from "./node-run.ts";
import { ProjectManifest } from "./project-manifest.ts";

/** Everything that crosses the wire between server/ and ui/. */

export const ChatMessage = z.object({
  id: z.string(),
  projectId: z.string(),
  role: z.enum(["user", "assistant", "note"]),
  text: z.string().min(1),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

export const SendMessageRequest = z.object({ text: z.string().trim().min(1).max(20_000) });

export const NodeDetail = z.object({ logs: z.array(LogEntry), artifacts: z.array(Artifact) });
export type NodeDetail = z.infer<typeof NodeDetail>;

export const AgentMode = z.enum(["demo", "live"]);

export const Snapshot = z.object({
  agentMode: AgentMode,
  project: ProjectManifest,
  messages: z.array(ChatMessage),
  nodes: z.array(NodeRun),
  proposals: z.array(InboxProposal),
});
export type Snapshot = z.infer<typeof Snapshot>;

export const StreamEvent = z.discriminatedUnion("type", [
  // Sent first on every connection, so a reconnecting phone is never out of date.
  z.object({ type: z.literal("snapshot"), snapshot: Snapshot }),
  z.object({ type: z.literal("message"), message: ChatMessage }),
  z.object({ type: z.literal("node"), node: NodeRun }),
  z.object({ type: z.literal("proposal"), proposal: InboxProposal }),
  z.object({ type: z.literal("mode"), agentMode: AgentMode }),
  // A node has new logs or artifacts; clients viewing it refetch its detail.
  z.object({ type: z.literal("activity"), nodeId: z.string() }),
]);
export type StreamEvent = z.infer<typeof StreamEvent>;
