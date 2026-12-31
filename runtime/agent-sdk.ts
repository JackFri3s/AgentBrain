import {
  createSdkMcpServer,
  type HookCallback,
  type Options,
  query,
  type SDKMessage,
  type SDKResultMessage,
  tool,
} from "@anthropic-ai/claude-agent-sdk";
import type { NodeRun } from "../schemas/node-run.ts";
import { AgentFailure } from "./agent-failure.ts";
import { MemoryProposalInput } from "./inbox.ts";
import type { Agent, AgentEvent, LeadContext, WorkerContext } from "./ports.ts";
import { extractSummary, formatBrief, LEAD_PROMPT, withMemory, WORKER_PROMPT } from "./prompts.ts";
import { refuseRead } from "./read-guard.ts";
import { TaskRequest } from "./task-request.ts";
import { type ApiUsage, UsageTally } from "./usage-tally.ts";

/** Everything else in the server's environment stays hidden from agents. */
const PASSED_ENV = [
  ...["PATH", "HOME", "LANG", "TMPDIR", "TEMP", "TMP", "SystemRoot", "APPDATA", "USERPROFILE"],
  ...["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS", "ANTHROPIC_BASE_URL"],
];

const DISPATCH = "mcp__agentbrain__dispatch_task";
const PROPOSE = "mcp__agentbrain__propose_memory";

/** Runs nodes with Claude. The only file that knows the Agent SDK exists. */
export class ClaudeAgent implements Agent {
  readonly mode = "live";
  private readonly env: Record<string, string | undefined>;

  constructor(options: { apiKey: string; configDir: string; env?: NodeJS.ProcessEnv }) {
    const source = options.env ?? process.env;
    this.env = {
      ...Object.fromEntries(PASSED_ENV.map((name) => [name, source[name]])),
      ANTHROPIC_API_KEY: options.apiKey,
      // Keeps this apart from any personal Claude Code login, settings or memory.
      CLAUDE_CONFIG_DIR: options.configDir,
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    };
  }

  async *runWorker(node: NodeRun, context: WorkerContext): AsyncGenerator<AgentEvent> {
    const guard: HookCallback = async (input) => {
      if (input.hook_event_name !== "PreToolUse") return {};
      const toolInput = input.tool_input as Record<string, unknown>;
      const reason = refuseRead(context.projectPath, input.tool_name, toolInput);
      if (reason === null) return {};
      return {
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: reason,
        },
      };
    };
    const brief = formatBrief(node.brief);
    const prompt = context.memory.trim() ? withMemory(context.memory, brief) : brief;
    const report = yield* this.converse(node, context, prompt, {
      systemPrompt: WORKER_PROMPT,
      tools: ["Read", "Glob", "Grep"],
      hooks: { PreToolUse: [{ hooks: [guard] }] },
    });
    yield { type: "artifact", name: "report.md", mediaType: "text/markdown", content: report };
    yield { type: "result", summary: extractSummary(report) };
  }

  async *runLead(node: NodeRun, context: LeadContext): AsyncGenerator<AgentEvent> {
    try {
      yield* this.lead(node, context);
    } catch (error) {
      const lost = error instanceof AgentFailure && /No conversation found/.test(error.message);
      if (!lost || !context.chat) throw error;
      yield { type: "log", text: "The earlier conversation is gone, so this starts a new one" };
      yield* this.lead(node, { ...context, chat: null });
    }
  }

  private async *lead(node: NodeRun, context: LeadContext): AsyncGenerator<AgentEvent> {
    const dispatchTask = tool(
      "dispatch_task",
      "Give one worker one task and wait for its short report.",
      TaskRequest.shape,
      async (task) => ({ content: [{ type: "text", text: await context.dispatch(task) }] }),
      // Lets Claude run several workers at once. They only read.
      { annotations: { readOnlyHint: true } },
    );
    const proposeMemory = tool(
      "propose_memory",
      "Ask the owner to change memory. Leave oldText empty to add newText, or copy the exact " +
        "text to replace into oldText. Scope is user for facts about the owner in every project.",
      MemoryProposalInput.shape,
      async (input) => ({ content: [{ type: "text", text: context.proposeMemory(input) }] }),
    );
    const tools = [dispatchTask, proposeMemory];
    const options: Options = {
      systemPrompt: LEAD_PROMPT,
      tools: [],
      mcpServers: { agentbrain: createSdkMcpServer({ name: "agentbrain", tools }) },
      allowedTools: [DISPATCH, PROPOSE],
      resume: context.chat?.sessionId,
    };
    const { goal } = node.brief;
    const needsMemory = !context.chat || context.memoryChanged;
    const prompt = needsMemory ? withMemory(context.memory, goal) : goal;
    const reply = yield* this.converse(node, context, prompt, options, context);
    yield { type: "result", summary: reply };
  }

  /** Shared by both roles: streams one query and returns its final text. */
  private async *converse(
    node: NodeRun,
    { signal, projectPath }: WorkerContext,
    prompt: string,
    options: Options,
    lead?: LeadContext,
  ): AsyncGenerator<AgentEvent, string> {
    const abortController = new AbortController();
    const abort = () => abortController.abort();
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();

    const tally = new UsageTally(node.tier);
    const messages = query({
      prompt,
      options: {
        cwd: projectPath,
        env: this.env,
        model: node.tier,
        effort: node.effort,
        maxTurns: node.caps.maxTurns,
        maxBudgetUsd: node.caps.maxUsd,
        permissionMode: "dontAsk",
        // Project settings can contain hooks that run commands, so none are loaded.
        settingSources: [],
        strictMcpConfig: true,
        includePartialMessages: true,
        abortController,
        ...options,
      },
    });

    try {
      for await (const message of messages) {
        if (message.type === "system" && message.subtype === "init") {
          yield { type: "session", id: message.session_id };
        }
        for (const text of describeToolCalls(message, projectPath)) yield { type: "log", text };
        if (trackUsage(message, tally)) yield { type: "usage", usage: tally.current() };
        if (message.type !== "result") continue;

        tally.setReportedUsd(costOfThisTurn(message, lead));
        yield { type: "usage", usage: tally.current() };
        return finalText(message, node);
      }
      throw new AgentFailure("no_result", "Claude stopped without an answer.");
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }
}

function costOfThisTurn(result: SDKResultMessage, lead?: LeadContext): number {
  const total = result.total_cost_usd;
  if (!lead) return total;
  const counted = lead.chat?.countedUsd ?? 0;
  lead.saveChat({ sessionId: result.session_id, countedUsd: total });
  // A resumed session reports its lifetime cost, unless its saved total was lost.
  return total >= counted ? total - counted : total;
}

function finalText(result: SDKResultMessage, node: NodeRun): string {
  if (result.subtype === "error_max_budget_usd") {
    const cap = `$${node.caps.maxUsd.toFixed(2)}`;
    throw new AgentFailure("budget_cap", `Stopped at its ${cap} spending cap.`);
  }
  if (result.subtype === "error_max_turns") {
    throw new AgentFailure("turn_cap", `Stopped after ${node.caps.maxTurns} steps.`);
  }
  if (result.subtype !== "success") {
    throw new AgentFailure(result.subtype, result.errors.join(" ") || "Claude hit an error.");
  }
  if (result.is_error) throw new AgentFailure("api_error", result.result);
  if (!result.result.trim()) throw new AgentFailure("empty", "Claude gave an empty answer.");
  return result.result;
}

function trackUsage(message: SDKMessage, tally: UsageTally): boolean {
  if (message.type !== "stream_event") return false;
  const { event } = message;
  if (event.type === "message_start") tally.messageStarted(event.message.usage as ApiUsage);
  else if (event.type === "message_delta") tally.messageEnded(event.usage as ApiUsage);
  else return false;
  return true;
}

function describeToolCalls(message: SDKMessage, projectPath: string): string[] {
  if (message.type !== "assistant") return [];
  return message.message.content.flatMap((block) => {
    if (block.type !== "tool_use") return [];
    const input = block.input as Record<string, unknown>;
    if (block.name === DISPATCH) return [`Sent a ${input.kind} task: ${input.goal}`];
    if (block.name === PROPOSE) return [`Proposed a memory change: ${input.rationale}`];
    const target = String(input.file_path ?? input.pattern ?? input.path ?? "");
    return [`${block.name} ${target.replace(`${projectPath}/`, "")}`.trim()];
  });
}
