import { z } from "zod";

/** What the lead fills in to hand work to a worker. Kept small: briefs, not transcripts. */
export const TaskRequest = z.object({
  kind: z
    .enum(["scout", "summarize", "diagnose", "plan"])
    .describe(
      "scout: find or list things. summarize: condense known files. " +
        "diagnose: work out why something is wrong. plan: design a change.",
    ),
  goal: z.string().min(1).max(2000).describe("The one outcome this worker must produce."),
  constraints: z.array(z.string().max(500)).max(10).describe("Limits to respect. May be empty."),
  contextRefs: z.array(z.string().max(300)).max(20).describe("File paths worth reading first."),
  doneWhen: z.array(z.string().max(500)).max(10).describe("How to tell the goal is met."),
});
export type TaskRequest = z.infer<typeof TaskRequest>;
