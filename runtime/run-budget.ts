/**
 * Splits one run's spending cap between its nodes. Money is set aside before a node
 * starts, so nodes running side by side cannot add up to more than the cap.
 */
export class RunBudget {
  private available: number;

  constructor(maxUsd: number) {
    this.available = maxUsd;
  }

  /** Returns what the node may spend, or null when too little is left to be useful. */
  reserve(wantedUsd: number): number | null {
    const granted = Math.min(wantedUsd, this.available);
    if (granted < 0.01) return null;
    this.available -= granted;
    return granted;
  }

  /** Hands back what a finished node did not use. Overspending is taken from the rest. */
  settle(grantedUsd: number, spentUsd: number): void {
    this.available += grantedUsd - spentUsd;
  }
}
