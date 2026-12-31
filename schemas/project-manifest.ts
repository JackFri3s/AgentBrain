import { z } from "zod";
import { Caps } from "./common.ts";

export const ProjectManifest = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  repoPath: z.string().min(1),
  defaultBranch: z.string().min(1),
  checks: z.array(z.object({ id: z.string(), command: z.string() })),
  protectedPaths: z.array(z.string()),
  runCaps: Caps.pick({ maxUsd: true }),
});
export type ProjectManifest = z.infer<typeof ProjectManifest>;
