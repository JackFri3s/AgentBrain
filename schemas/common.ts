import { z } from "zod";

export const Tier = z.enum(["haiku", "sonnet", "opus"]);
export type Tier = z.infer<typeof Tier>;

export const Effort = z.enum(["low", "medium", "high", "xhigh", "max"]);

export const Caps = z.object({
  maxUsd: z.number().positive(),
  maxTurns: z.number().int().positive(),
});
