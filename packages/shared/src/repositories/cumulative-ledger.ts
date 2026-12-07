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
   * Adds every entry to the grant's totals, but only if each one stays within
   * its cap. All or nothing. Throws when the totals cannot be read or written;
   * the caller must then refuse the request.
   */
  reserveAll(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult>;
}

export class InMemoryCumulativeLedger implements CumulativeLedger {
  private readonly totals = new Map<string, number>();

  async reserveAll(
    grantId: string,
    entries: readonly CumulativeEntry[],
  ): Promise<CumulativeReserveResult> {
    // No await between the check and the add: nothing else runs in between.
    for (const entry of entries) {
      const current = this.totals.get(key(grantId, entry.path)) ?? 0;
      const wouldBeTotal = current + entry.amount;
      if (wouldBeTotal > entry.cap) {
        return { ok: false, path: entry.path, wouldBeTotal, cap: entry.cap };
      }
    }

    for (const entry of entries) {
      const k = key(grantId, entry.path);
      this.totals.set(k, (this.totals.get(k) ?? 0) + entry.amount);
    }

    return { ok: true };
  }

  /** The running total for a grant and path. For tests and operations. */
  total(grantId: string, path: string): number {
    return this.totals.get(key(grantId, path)) ?? 0;
  }
}

function key(grantId: string, path: string): string {
  return `${grantId}\u0000${path}`;
}
