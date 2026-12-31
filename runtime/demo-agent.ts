import type { NodeRun } from "../schemas/node-run.ts";
import type { Agent, AgentEvent, LeadContext, WorkerContext } from "./ports.ts";

const usage = (output: number, estimatedUsd: number): AgentEvent => ({
  type: "usage",
  usage: { input: 1200, output, cacheRead: 0, cacheWrite: 0, estimatedUsd },
});

/**
 * Stands in for Claude until an API key is saved: no API calls, no cost, reads no files.
 * "fail" in a message makes it fail, and "remember ..." files a proposal in the inbox.
 */
export class DemoAgent implements Agent {
  readonly mode = "demo";
  private readonly stepMs: number;

  constructor(stepMs = 900) {
    this.stepMs = stepMs;
  }

  async *runLead(node: NodeRun, context: LeadContext): AsyncGenerator<AgentEvent> {
    const { goal } = node.brief;
    yield { type: "log", text: "Demo lead started (no model is being called)" };
    await this.step(context.signal);
    const wish = /\bremember\b(?: that)?\s+(.+)/is.exec(goal)?.[1];
    if (wish) {
      const newText = `- ${wish.trim().slice(0, 500)}`;
      const rationale = "You asked me to remember this.";
      context.proposeMemory({ scope: "user", oldText: "", newText, rationale });
      yield { type: "result", summary: "Proposed. Approve it in the inbox to make it stick." };
      return;
    }
    yield { type: "log", text: `Sent a scout task: ${goal}` };
    yield usage(80, 0.0064);
    const report = await context.dispatch({
      kind: "scout",
      goal,
      constraints: ["Read only"],
      contextRefs: [],
      doneWhen: [],
    });
    await this.step(context.signal);
    yield usage(200, 0.0088);
    yield { type: "result", summary: report };
  }

  async *runWorker(node: NodeRun, { signal }: WorkerContext): AsyncGenerator<AgentEvent> {
    yield { type: "log", text: "Pretending to read the project" };
    yield usage(0, 0.0001);
    await this.step(signal);
    if (/\bfail\b/i.test(node.brief.goal)) throw new Error("Demo failure, as requested.");
    yield { type: "log", text: "Writing the report" };
    await this.step(signal);
    yield usage(300, 0.0003);

    const content = [
      "# Demo report",
      "",
      `Task: ${node.brief.goal}`,
      "",
      `This was routed to ${node.tier} at ${node.effort} effort.`,
      "The text is a placeholder. Save an API key in Settings to get real answers.",
    ].join("\n");
    yield { type: "artifact", name: "report.md", mediaType: "text/markdown", content };
    yield { type: "result", summary: "Demo run finished. Open the run to see its report." };
  }

  private step(signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new Error("Stopped"));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      }, this.stepMs);
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    });
  }
}
