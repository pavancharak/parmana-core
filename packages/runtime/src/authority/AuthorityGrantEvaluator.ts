import type { Policy } from "@parmana/policy";
import {
  AuthorityStatus,
  type AuthorityAssessment,
  type AuthorityGrant,
  type AuthorityGrantLimit,
  type AuthorityGrantReference,
} from "@parmana/shared";

import type { CumulativeEntry, CumulativeLedger } from "./CumulativeLedger.js";

/**
 * The cumulative amounts a grant decision would add if it is released. Decided
 * reads them; only a released request reserves them (see reserve()).
 */
export interface CumulativeReservation {
  readonly grantId: string;
  readonly entries: readonly CumulativeEntry[];
}

/**
 * Where the runtime finds a caller's grant (RFC-0023 phase 3). The
 * repository of grants approved through maker checker satisfies it.
 */
export interface AuthorityGrantSource {
  /**
   * The active (not revoked) grant for this caller and capability, or
   * null. It may have expired or not yet begun. A lookup that throws is
   * treated as AUTHORITY_UNCLEAR.
   */
  findActive(
    callerId: string,
    capability: string,
  ): Promise<AuthorityGrant | null>;
}

export interface AuthorityGrantRequest {
  readonly policy: Policy;

  /** The authenticated caller: the server set metadata.submittedBy. */
  readonly callerId: string | undefined;

  readonly capability: string;

  readonly intent: {
    readonly target?: string;
    readonly parameters?: Readonly<Record<string, unknown>>;
  };
}

/**
 * Decides per-agent authority for a policy that requires it
 * (requireAuthorityGrant). Fails closed: AUTHORIZED only when the
 * authenticated caller holds an active grant for the capability, the
 * grant is in force now, and the request is within every limit it sets.
 *
 * - No authenticated caller, no grant (or only a revoked one), a grant
 *   not yet in force, or a request outside a limit: NOT_AUTHORIZED.
 * - A grant past validUntil: AUTHORITY_EXPIRED.
 * - No grant source configured, or one that fails: AUTHORITY_UNCLEAR.
 *
 * Returns undefined when the policy does not require a grant: authority
 * is then the existing checks alone.
 */
export class AuthorityGrantEvaluator {
  constructor(
    private readonly source: AuthorityGrantSource | undefined,
    private readonly options: {
      readonly now?: () => Date;
      /**
       * Running totals for cumulativeMax limits (gap 3). Without it, a grant
       * with a cumulative limit is refused as AUTHORITY_UNCLEAR.
       */
      readonly ledger?: CumulativeLedger | undefined;
    } = {},
  ) {}

  /**
   * Decides only. It reads the cumulative totals and never adds to them. When the
   * request would be authorized and the grant has cumulative caps, the amounts it
   * would reserve are written to `plan.reservation`. The caller reserves them only
   * if it releases the request (see reserve).
   */
  async evaluate(
    request: AuthorityGrantRequest,
    plan?: { reservation?: CumulativeReservation },
  ): Promise<AuthorityAssessment | undefined> {
    if (request.policy.requireAuthorityGrant !== true) {
      return undefined;
    }

    const { callerId, capability } = request;

    if (callerId === undefined || callerId === "") {
      return {
        status: AuthorityStatus.NOT_AUTHORIZED,
        reason: `The policy requires an authority grant for "${capability}", but the request has no authenticated caller to hold one.`,
      };
    }

    if (this.source === undefined) {
      return {
        status: AuthorityStatus.AUTHORITY_UNCLEAR,
        reason: `The policy requires an authority grant for "${capability}", but no grant registry is configured.`,
      };
    }

    let grant: AuthorityGrant | null;

    try {
      grant = await this.source.findActive(callerId, capability);
    } catch (error) {
      return {
        status: AuthorityStatus.AUTHORITY_UNCLEAR,
        reason: `The authority grants of "${callerId}" could not be read (${
          error instanceof Error ? error.message : String(error)
        }).`,
      };
    }

    if (grant === null) {
      return {
        status: AuthorityStatus.NOT_AUTHORIZED,
        reason: `"${callerId}" holds no authority grant for "${capability}".`,
      };
    }

    // The source is meant to return only active grants. A revoked grant must not authorize
    // even if it is returned (AUT-006, SYS-005), so the evaluator checks the status itself.
    if (grant.status === "revoked") {
      return {
        status: AuthorityStatus.NOT_AUTHORIZED,
        reason: `The authority grant of "${callerId}" for "${capability}" was revoked.`,
      };
    }

    const reference = toReference(grant);
    const now = (this.options.now ?? (() => new Date()))();

    if (now.getTime() < grant.validFrom.getTime()) {
      return {
        status: AuthorityStatus.NOT_AUTHORIZED,
        reason: `The authority grant of "${callerId}" for "${capability}" is in force only from ${grant.validFrom.toISOString()}.`,
        grant: reference,
      };
    }

    if (now.getTime() >= grant.validUntil.getTime()) {
      return {
        status: AuthorityStatus.AUTHORITY_EXPIRED,
        reason: `The authority grant of "${callerId}" for "${capability}" expired at ${grant.validUntil.toISOString()}.`,
        grant: reference,
      };
    }

    const breaches = Object.entries(grant.limits ?? {})
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .flatMap(([path, limit]) => {
        const breach = checkLimit(readIntentPath(request.intent, path), limit);
        return breach === undefined ? [] : [`${path} ${breach}`];
      });

    if (breaches.length > 0) {
      return {
        status: AuthorityStatus.NOT_AUTHORIZED,
        reason: `The request is outside the authority grant of "${callerId}" for "${capability}": ${breaches.join("; ")}.`,
        grant: reference,
      };
    }

    const cumulative = cumulativeEntries(grant, request.intent, now);

    if (cumulative.kind === "invalid") {
      return {
        status: AuthorityStatus.NOT_AUTHORIZED,
        reason: `The request is outside the authority grant of "${callerId}" for "${capability}": ${cumulative.problems.join("; ")}.`,
        grant: reference,
      };
    }

    if (cumulative.entries.length > 0) {
      if (this.options.ledger === undefined) {
        return {
          status: AuthorityStatus.AUTHORITY_UNCLEAR,
          reason: `The authority grant of "${callerId}" for "${capability}" sets a cumulative cap, but no cumulative ledger is configured.`,
          grant: reference,
        };
      }

      let fit;

      try {
        fit = await this.options.ledger.wouldFit(
          grant.grantId,
          cumulative.entries,
        );
      } catch (error) {
        return {
          status: AuthorityStatus.AUTHORITY_UNCLEAR,
          reason: `The cumulative totals of grant ${grant.grantId} could not be read (${
            error instanceof Error ? error.message : String(error)
          }).`,
          grant: reference,
        };
      }

      if (!fit.ok) {
        return {
          status: AuthorityStatus.NOT_AUTHORIZED,
          reason: `The request is outside the authority grant of "${callerId}" for "${capability}": ${fit.path} would bring the total to ${fit.wouldBeTotal}, above the cumulative cap ${fit.cap}.`,
          grant: reference,
        };
      }

      if (plan !== undefined) {
        plan.reservation = {
          grantId: grant.grantId,
          entries: cumulative.entries,
        };
      }
    }

    return {
      status: AuthorityStatus.AUTHORIZED,
      reason:
        `"${callerId}" holds authority grant ${grant.grantId} for "${capability}", ` +
        `in force until ${grant.validUntil.toISOString()}, and the request is within its limits.`,
      grant: reference,
    };
  }
  /** Reserves a released request's cumulative amounts. See reserveCumulative. */
  reserve(
    reservation: CumulativeReservation,
  ): Promise<
    { readonly ok: true } | { readonly ok: false; readonly reason: string }
  > {
    return reserveCumulative(this.options.ledger, reservation);
  }

  /** Takes back a reservation for a request that was not released. */
  release(reservation: CumulativeReservation): Promise<void> {
    return releaseCumulative(this.options.ledger, reservation);
  }
}

/**
 * The values this request adds to each cumulative cap. A value that is not a
 * number, or is negative, is refused: a negative amount would lower a total.
 */
function cumulativeEntries(
  grant: AuthorityGrant,
  intent: AuthorityGrantRequest["intent"],
  now: Date,
):
  | { readonly kind: "ok"; readonly entries: CumulativeEntry[] }
  | { readonly kind: "invalid"; readonly problems: string[] } {
  const entries: CumulativeEntry[] = [];
  const problems: string[] = [];

  for (const [path, limit] of Object.entries(grant.limits ?? {})) {
    if (limit.cumulativeMax === undefined) {
      continue;
    }

    const value = readIntentPath(intent, path);

    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      problems.push(
        `${path} must be a number of 0 or more for a cumulative cap, but the request has ${describe(value)}`,
      );
      continue;
    }

    entries.push({
      path,
      amount: value,
      cap: limit.cumulativeMax,
      window: windowKey(limit.cumulativeWindow ?? "grant", now),
    });
  }

  return problems.length > 0
    ? { kind: "invalid", problems }
    : { kind: "ok", entries };
}

/**
 * Adds a released request's cumulative amounts to the grant's totals. All or
 * nothing. A missing ledger or a failed write refuses: `ok` is false, and the
 * caller must not release the request.
 */
export async function reserveCumulative(
  ledger: CumulativeLedger | undefined,
  reservation: CumulativeReservation,
): Promise<
  { readonly ok: true } | { readonly ok: false; readonly reason: string }
> {
  if (ledger === undefined) {
    return {
      ok: false,
      reason: `The cumulative cap of grant ${reservation.grantId} cannot be reserved: no cumulative ledger is configured.`,
    };
  }

  try {
    const result = await ledger.reserveAll(
      reservation.grantId,
      reservation.entries,
    );
    if (result.ok) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: `${result.path} would bring the total of grant ${reservation.grantId} to ${result.wouldBeTotal}, above the cumulative cap ${result.cap}, by the time this request is released.`,
    };
  } catch (error) {
    return {
      ok: false,
      reason: `The cumulative totals of grant ${reservation.grantId} could not be updated (${
        error instanceof Error ? error.message : String(error)
      }).`,
    };
  }
}

/**
 * Takes back a reservation for a request that was not released. A failure here
 * leaves budget in use, which is the strict side, so it is not rethrown.
 */
export async function releaseCumulative(
  ledger: CumulativeLedger | undefined,
  reservation: CumulativeReservation,
): Promise<void> {
  if (ledger === undefined) return;
  try {
    await ledger.release(reservation.grantId, reservation.entries);
  } catch {
    // Budget stays in use. Never let a release failure change the decision.
  }
}

/**
 * The window a cumulative total is kept in at a given time. "grant" is one
 * window for the whole validity period. "day" is the UTC calendar day.
 */
export function windowKey(window: "grant" | "day", now: Date): string {
  return window === "day" ? now.toISOString().slice(0, 10) : "grant";
}

function toReference(grant: AuthorityGrant): AuthorityGrantReference {
  return {
    grantId: grant.grantId,
    callerId: grant.callerId,
    capability: grant.capability,
    validFrom: grant.validFrom,
    validUntil: grant.validUntil,
    version: grant.version ?? 1,
    ...(grant.limits !== undefined && { limits: grant.limits }),
  };
}

/**
 * Why a value breaks a limit, or undefined when it is within it.
 */
function checkLimit(
  value: unknown,
  limit: AuthorityGrantLimit,
): string | undefined {
  if (limit.min !== undefined || limit.max !== undefined) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return `must be a number, but the request has ${describe(value)}`;
    }

    if (limit.min !== undefined && value < limit.min) {
      return `is ${value}, below the granted minimum ${limit.min}`;
    }

    if (limit.max !== undefined && value > limit.max) {
      return `is ${value}, above the granted maximum ${limit.max}`;
    }
  }

  if (limit.oneOf !== undefined) {
    if (
      (typeof value !== "string" && typeof value !== "number") ||
      !limit.oneOf.includes(value)
    ) {
      return `is ${describe(value)}, not one of ${JSON.stringify(limit.oneOf)}`;
    }
  }

  return undefined;
}

function describe(value: unknown): string {
  return value === undefined ? "nothing there" : JSON.stringify(value);
}

function readIntentPath(
  intent: AuthorityGrantRequest["intent"],
  path: string,
): unknown {
  return path.split(".").reduce<unknown>((current, key) => {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object"
    ) {
      return undefined;
    }
    return (current as Record<string, unknown>)[key];
  }, intent);
}
