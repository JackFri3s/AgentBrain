import { setTimeout as sleep } from "node:timers/promises";
import type { NodeRun } from "../schemas/node-run.ts";
import type { Agent, AgentEvent } from "./ports.ts";

/**
 * Stands in for Claude: same events, no API calls, no cost, touches no files.
 * A goal containing the word "fail" fails, so the error path can be seen too.
 */
export class DemoAgent implements Agent {
  readonly mode = "demo";
  private readonly stepMs: number;

  constructor(stepMs = 900) {
    this.stepMs = stepMs;
  }

  async *run(node: NodeRun): AsyncGenerator<AgentEvent> {
    const usage = { input: 1200, output: 0, cacheRead: 0, cacheWrite: 0, estimatedUsd: 0.0001 };
    yield { type: "log", text: "Demo agent started (no model is being called)" };
    await sleep(this.stepMs);

    yield { type: "log", text: "Pretending to read the project" };
    yield { type: "usage", usage };
    await sleep(this.stepMs);

    if (/\bfail\b/i.test(node.brief.goal)) throw new Error("Demo failure, as requested");

    yield { type: "log", text: "Writing the output" };
    yield { type: "usage", usage: { ...usage, output: 300, estimatedUsd: 0.0003 } };
    await sleep(this.stepMs);

    const content = [
      "# Demo output",
      "",
      `You asked: ${node.brief.goal}`,
      "",
      `This task was routed to ${node.tier} at ${node.effort} effort.`,
      "The text is a placeholder. Real answers arrive when Claude is connected.",
    ].join("\n");
    yield { type: "artifact", name: "output.md", mediaType: "text/markdown", content };
    yield { type: "result", summary: "Demo run finished. Open the run to see its output." };
  }
}
