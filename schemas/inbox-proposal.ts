import { z } from "zod";

/** user: about the owner, in every project. project: about this one project. */
export const MemoryScope = z.enum(["user", "project"]);
export type MemoryScope = z.infer<typeof MemoryScope>;

/** A small change to one memory file. An empty oldText adds newText at the end. */
export const MemoryEdit = z.object({
  scope: MemoryScope,
  oldText: z.string().max(2000),
  newText: z.string().max(2000),
});
export type MemoryEdit = z.infer<typeof MemoryEdit>;

export const InboxProposal = z.object({
  id: z.string(),
  projectId: z.string(),
  sourceNodeId: z.string(),
  // Code and skill changes join this list in Phase 2.
  kind: z.enum(["memory"]),
  rationale: z.string(),
  edit: MemoryEdit,
  // stale: the text it wanted to change was changed by something else first.
  status: z.enum(["pending", "applied", "rejected", "stale", "undone"]),
  appliedSha: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type InboxProposal = z.infer<typeof InboxProposal>;

export const Memory = z.object({ user: z.string(), project: z.string() });
export type Memory = z.infer<typeof Memory>;
