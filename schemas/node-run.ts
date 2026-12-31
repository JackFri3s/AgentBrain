import { z } from "zod";
import { Caps, Effort, Tier } from "./common.ts";
import { TaskKind } from "./routing-policy.ts";

export const NodeStatus = z.enum(["queued", "running", "blocked", "done", "failed", "cancelled"]);
export type NodeStatus = z.infer<typeof NodeStatus>;

export const TaskBrief = z.object({
  goal: z.string().min(1),
  constraints: z.array(z.string()),
  // Paths, not pasted content: briefs stay small.
  contextRefs: z.array(z.string()),
  doneWhen: z.array(z.string()),
});
export type TaskBrief = z.infer<typeof TaskBrief>;

export const Usage = z.object({
  input: z.number(),
  output: z.number(),
  cacheRead: z.number(),
  cacheWrite: z.number(),
  estimatedUsd: z.number(),
});
export type Usage = z.infer<typeof Usage>;

export const NodeRun = z.object({
  id: z.string(),
  runId: z.string(),
  projectId: z.string(),
  parentId: z.string().nullable(),
  retryOf: z.string().nullable(),
  kind: TaskKind,
  tier: Tier,
  effort: Effort,
  status: NodeStatus,
  brief: TaskBrief,
  result: z.object({ summary: z.string(), artifactIds: z.array(z.string()) }).nullable(),
  error: z.object({ signature: z.string(), excerpt: z.string() }).nullable(),
  sessionId: z.string().nullable(),
  worktree: z
    .object({ path: z.string(), baseSha: z.string(), headSha: z.string().nullable() })
    .nullable(),
  caps: Caps,
  usage: Usage,
  // Demo runs never count towards real spending.
  simulated: z.boolean().default(true),
  createdAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
});
export type NodeRun = z.infer<typeof NodeRun>;

export const LogEntry = z.object({ nodeId: z.string(), at: z.iso.datetime(), text: z.string() });
export type LogEntry = z.infer<typeof LogEntry>;

export const Artifact = z.object({
  id: z.string(),
  nodeId: z.string(),
  name: z.string(),
  mediaType: z.string(),
  content: z.string(),
});
export type Artifact = z.infer<typeof Artifact>;
