import { z } from "zod";
import { Caps, Tier } from "./common.ts";

/** Draft contract. Nothing loads plugins yet. */
export const AgentBrainPlugin = z.object({
  schemaVersion: z.literal(0),
  id: z.string().regex(/^[a-z0-9-]+$/),
  version: z.string(),
  permissions: z.array(z.enum(["project:read", "worktree:write"])),
  caps: Caps.extend({ tiers: z.array(Tier) }),
  contributes: z.object({
    panels: z.array(z.object({ slot: z.enum(["inspector", "view"]), entry: z.string() })),
    hooks: z.array(
      z.object({ on: z.enum(["node.completed", "run.completed"]), entry: z.string() }),
    ),
  }),
});
export type AgentBrainPlugin = z.infer<typeof AgentBrainPlugin>;
