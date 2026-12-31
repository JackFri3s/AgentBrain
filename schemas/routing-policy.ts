import { z } from "zod";
import { Caps, Effort, Tier } from "./common.ts";

export const TaskKind = z.enum(["lead", "plan", "implement", "write", "scout", "summarize", "diagnose"]);
export type TaskKind = z.infer<typeof TaskKind>;

export const RoutingPolicy = z.object({
  schemaVersion: z.literal(1),
  routes: z.record(TaskKind, z.object({ tier: Tier, effort: Effort, caps: Caps })),
  maxRetriesPerSignature: z.number().int().nonnegative().default(1),
  // Failure signatures can shift between attempts, so total attempts are capped too.
  maxAttemptsPerTask: z.number().int().positive().default(3),
  onExhausted: z.enum(["escalate", "ask"]),
});
export type RoutingPolicy = z.infer<typeof RoutingPolicy>;
