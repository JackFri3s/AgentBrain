import type { Tier } from "../schemas/common.ts";
import type { Usage } from "../schemas/node-run.ts";

/** USD per million tokens. Only for live estimates: Claude's own total replaces them. */
const PRICES = {
  haiku: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  sonnet: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  opus: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
} satisfies Record<Tier, Omit<Usage, "estimatedUsd">>;

export interface ApiUsage {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

/** Adds up token use while a node runs, so cost is known even if it is cut short. */
export class UsageTally {
  private readonly tier: Tier;
  private readonly total = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  private reportedUsd: number | null = null;

  constructor(tier: Tier) {
    this.tier = tier;
  }

  messageStarted(usage: ApiUsage): void {
    this.total.input += usage.input_tokens ?? 0;
    this.total.cacheRead += usage.cache_read_input_tokens ?? 0;
    this.total.cacheWrite += usage.cache_creation_input_tokens ?? 0;
  }

  messageEnded(usage: ApiUsage): void {
    this.total.output += usage.output_tokens ?? 0;
  }

  setReportedUsd(usd: number): void {
    this.reportedUsd = usd;
  }

  current(): Usage {
    const price = PRICES[this.tier];
    const { input, output, cacheRead, cacheWrite } = this.total;
    const estimate =
      (input * price.input +
        output * price.output +
        cacheRead * price.cacheRead +
        cacheWrite * price.cacheWrite) /
      1_000_000;
    return { ...this.total, estimatedUsd: this.reportedUsd ?? estimate };
  }
}
