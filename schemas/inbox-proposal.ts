import { z } from "zod";

export const InboxProposal = z.object({
  id: z.string(),
  // null means the proposal applies to every project.
  projectId: z.string().nullable(),
  sourceNodeId: z.string().nullable(),
  kind: z.enum(["memory", "skill", "policy", "code"]),
  rationale: z.string(),
  target: z.object({ repo: z.string(), baseSha: z.string() }),
  diff: z.string(),
  // Computed by the host from the diff, never reported by a model.
  touchesProtected: z.boolean(),
  status: z.enum(["pending", "approved", "rejected", "stale", "applied"]),
  appliedSha: z.string().nullable(),
});
export type InboxProposal = z.infer<typeof InboxProposal>;
