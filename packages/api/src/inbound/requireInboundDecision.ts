import type {
  NextFunction,
  Request,
  Response as ExpressResponse,
} from "express";

/**
 * Business-side guard for an inbound route (RFC-0024, option A, gap G-129).
 *
 * A business system mounts this guard in front of a route that an external agent can call. The guard
 * asks Parmana to check the request (POST /v1/inbound/checks), then redeems the approved decision
 * (POST /v1/inbound/checks/:decisionId/redeem) before the route runs. It fails closed:
 *
 *   - no partner credential on the request: 401, and Parmana is not contacted;
 *   - Parmana cannot be reached, or answers with an error: 503, and the route does not run;
 *   - Parmana does not approve the request: 403, and the route does not run;
 *   - the approved decision cannot be redeemed (already used, expired, or not this partner's): 403.
 *
 * The partner's own credential is forwarded to Parmana, because Parmana identifies the partner by it.
 * The guard holds no Parmana credential of its own.
 *
 * On success the decision is placed in `res.locals.inboundDecision` for the route to use.
 */

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface InboundRequestFacts {
  readonly target?: string;
  readonly amount?: number;
  readonly parameters?: Record<string, unknown>;
}

export interface RequireInboundDecisionOptions {
  /** Base URL of the Parmana API. Must be https, except for localhost in tests. */
  readonly parmanaBaseUrl: string;
  /** The capability this route performs, in namespace:verb form, for example "billing:refund". */
  readonly capability: string;
  /** Reads the facts Parmana checks from the request. Defaults to none. */
  readonly facts?: (req: Request) => InboundRequestFacts;
  /** Request function. Defaults to the global fetch. Injected in tests. */
  readonly fetch?: FetchLike;
}

/** The fields of a check response that the guard reads. */
interface CheckResponse {
  readonly decisionId?: unknown;
  readonly outcome?: unknown;
  readonly reason?: unknown;
  readonly expiresAt?: unknown;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function requireInboundDecision(
  options: RequireInboundDecisionOptions,
): (req: Request, res: ExpressResponse, next: NextFunction) => Promise<void> {
  const base = parseBaseUrl(options.parmanaBaseUrl);
  if (!/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(options.capability)) {
    throw new Error(
      "requireInboundDecision: capability must be namespace:verb, lower case",
    );
  }
  const send: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  const facts = options.facts ?? (() => ({}));

  return async (req, res, next) => {
    const credential = req.header("authorization");
    if (!credential) {
      res.status(401).json({ error: "no_parmana_decision" });
      return;
    }

    let check: CheckResponse;
    try {
      const response = await send(`${base}/v1/inbound/checks`, {
        method: "POST",
        headers: {
          authorization: credential,
          "content-type": "application/json",
        },
        body: JSON.stringify({ capability: options.capability, ...facts(req) }),
      });
      if (response.status !== 201) {
        // Only the check's own answer decides. Any other status means the request was not checked.
        res
          .status(
            response.status === 401 || response.status === 403 ? 403 : 503,
          )
          .json({
            error:
              response.status === 401 || response.status === 403
                ? "not_approved"
                : "decision_unavailable",
          });
        return;
      }
      check = (await response.json()) as CheckResponse;
    } catch {
      res.status(503).json({ error: "decision_unavailable" });
      return;
    }

    if (check.outcome !== "approved" || typeof check.decisionId !== "string") {
      res.status(403).json({
        error: "not_approved",
        reason: typeof check.reason === "string" ? check.reason : "rejected",
      });
      return;
    }

    try {
      const redeemed = await send(
        `${base}/v1/inbound/checks/${encodeURIComponent(check.decisionId)}/redeem`,
        { method: "POST", headers: { authorization: credential } },
      );
      if (redeemed.status !== 200) {
        res.status(403).json({ error: "redemption_refused" });
        return;
      }
    } catch {
      res.status(503).json({ error: "decision_unavailable" });
      return;
    }

    res.locals.inboundDecision = check;
    next();
  };
}

function parseBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("requireInboundDecision: parmanaBaseUrl is not a URL");
  }
  const local = LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new Error("requireInboundDecision: parmanaBaseUrl must be https");
  }
  if (url.search !== "" || url.hash !== "") {
    throw new Error(
      "requireInboundDecision: parmanaBaseUrl must not carry a query or fragment",
    );
  }
  return url.toString().replace(/\/$/, "");
}
