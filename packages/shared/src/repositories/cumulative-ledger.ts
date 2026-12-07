/**
 * Running totals for cumulativeMax limits on authority grants (gap 3).
 *
 * A grant's cumulative cap is a total over every request the grant has
 * accepted. The check and the add must be one atomic step, or two requests
 * read the same total and both pass. `reserveAll` checks every entry and adds
 * them only if all of them fit: a request that breaks one cap adds nothing to
 * any path.
 *
 * Two implementations: InMemoryCumulativeLedger (one process, tests and local
 * runs) and PostgresCumulativeLedger in @parmana/storage (shared across
 * processes, one transaction with row locks).
 */

export interface CumulativeEntry {
  /** The Intent path, such as "parameters.amount". */
  readonly path: string;
  /** The value this request adds. Never negative. */
  readonly amount: number;
  /** The grant's cap for this path. */
  readonly cap: number;
  /**
   * The window the total is kept over: "grant" for the whole validity period,
   * or a UTC calendar day ("2026-10-11"). Totals never mix windows.
   */
  readonly window: string;
}

export type CumulativeReserveResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly path: string;
      /** The total that would have resulted, had the request been added. */
      readonly wouldBeTotal: number;
      readonly cap: number;
    };

export interface CumulativeLedger {
  /**
   * Reads only: whether every entry would stay within its cap if added now.
   * Used when deciding, so a decision that is never released consumes nothing.
   * It is advisory: reserveAll decides at release time.
   */
  wouldFit(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult>;

  /**
   * Adds every entry to the grant's totals, but only if each one stays within
   * its cap. All or nothing. Called once, when a request is released. Throws
   * when the totals cannot be read or written; the caller must then refuse.
   */
  reserveAll(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult>;

  /**
   * Takes back entries reserved for a request that was not released. Never
   * takes a total below zero.
   */
  release(grantId: string, entries: readonly CumulativeEntry[]): Promise<void>;
}

export class InMemoryCumulativeLedger implements CumulativeLedger {
  private readonly totals = new Map<string, number>();

  async wouldFit(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult> {
    return this.fits(grantId, entries);
  }

  async release(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<void> {
    for (const entry of entries) {
      const k = key(grantId, entry.path, entry.window);
      this.totals.set(k, Math.max(0, (this.totals.get(k) ?? 0) - entry.amount));
    }
  }

  private fits(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): CumulativeReserveResult {
    for (const entry of entries) {
      const current =
        this.totals.get(key(grantId, entry.path, entry.window)) ?? 0;
      const wouldBeTotal = current + entry.amount;
      if (wouldBeTotal > entry.cap) {
        return { ok: false, path: entry.path, wouldBeTotal, cap: entry.cap };
      }
    }
    return { ok: true };
  }

  async reserveAll(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult> {
    // No await between the check and the add: nothing else runs in between.
    const check = this.fits(grantId, entries);
    if (!check.ok) {
      return check;
    }

    for (const entry of entries) {
      const k = key(grantId, entry.path, entry.window);
      this.totals.set(k, (this.totals.get(k) ?? 0) + entry.amount);
    }

    return { ok: true };
  }

  /** The running total for a grant, path and window. For tests and operations. */
  total(grantId: string, path: string, window = "grant"): number {
    return this.totals.get(key(grantId, path, window)) ?? 0;
  }
}

function key(grantId: string, path: string, window: string): string {
  return `${grantId}\u0000${path}\u0000${window}`;
}
