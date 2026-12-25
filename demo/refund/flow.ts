// Loads the Express Request augmentation (req.callerId) used by the inbound routes.
import "../../packages/api/src/middleware/caller-auth.js";
import {
  AUDIENCE,
  postJson,
  startInboundServer,
  verifyDecision,
  type IssuedDecision,
} from "../../examples/shared/helpers/inbound-server.js";

export const PARTNER_LIMIT_INR = 1000;
const DECISIONS_PATH = "/v1/inbound/decisions";
const OUTCOMES_PATH = "/v1/inbound/outcomes";
const ORDER_ID = "ORD-DEMO";
const PAYMENT_PATTERN = /^pay_[A-Za-z0-9_-]{1,40}$/;

export interface RunInput {
  readonly amountInr: number;
  readonly paymentId: string;
}

export type RunOutcome = "completed" | "refused_by_parmana";

export interface Step {
  readonly step: string;
  readonly detail: unknown;
}

export interface RunResult {
  readonly outcome: RunOutcome;
  readonly passed: boolean;
  readonly steps: Step[];
}

/** Checks the input. Returns the problem as text, or undefined when the input is valid. */
export function validateInput(input: unknown): string | undefined {
  const { amountInr, paymentId } = (input ?? {}) as Partial<RunInput>;
  if (
    typeof amountInr !== "number" ||
    !Number.isInteger(amountInr) ||
    amountInr < 1 ||
    amountInr > 100000
  ) {
    return "amountInr must be a whole number from 1 to 100000";
  }
  if (typeof paymentId !== "string" || !PAYMENT_PATTERN.test(paymentId)) {
    return "paymentId must look like pay_7001 (letters, digits, _ or -)";
  }
  return undefined;
}

/** Runs the refund flow once for the given amount and payment. No money moves. */
export async function runRefundFlow(input: RunInput): Promise<RunResult> {
  const steps: Step[] = [];
  const server = await startInboundServer({ "partner-a": PARTNER_LIMIT_INR });

  try {
    const asked = await postJson(
      server.url,
      DECISIONS_PATH,
      {
        subjectId: input.paymentId,
        amountInr: input.amountInr,
        audience: AUDIENCE,
      },
      "partner-a",
    );
    const decision = asked.body as unknown as IssuedDecision;
    steps.push({
      step: "1. Ask Parmana for a decision",
      detail: { http: asked.status, decision, limitInr: PARTNER_LIMIT_INR },
    });

    if (asked.status !== 201 || decision.outcome !== "approved") {
      steps.push({
        step: "2. Parmana does not approve the refund",
        detail: {
          reason: decision.reason ?? "not_approved",
          amountInr: input.amountInr,
          limitInr: PARTNER_LIMIT_INR,
        },
      });
      // Refusing an amount above the limit is the correct behaviour, so the run passes.
      return {
        outcome: "refused_by_parmana",
        passed: asked.status === 201 && decision.outcome === "rejected",
        steps,
      };
    }

    const checks = {
      decisionApproved: decision.outcome === "approved",
      signatureValid: verifyDecision(server.publicKey, decision),
      audienceMatches: decision.audience === AUDIENCE,
      notExpired: new Date(decision.expiresAt).getTime() > Date.now(),
      withinLimit: input.amountInr <= decision.limitInr,
      paymentMatches: decision.subjectId === input.paymentId,
    };
    steps.push({ step: "2. The partner checks the decision", detail: checks });
    const allPass = Object.values(checks).every((passed) => passed === true);

    const completionId = `rfnd_sim_${Date.now()}`;
    steps.push({
      step: "3. The partner makes the refund (simulated, no money moves)",
      detail: allPass ? { completionId } : "not made: a check failed",
    });

    let passed = allPass;
    if (allPass) {
      const outcomeBody = {
        decisionId: decision.decisionId,
        orderId: ORDER_ID,
        subjectId: input.paymentId,
        amountInr: input.amountInr,
        status: "completed",
        completionId,
      };
      const reported = await postJson(
        server.url,
        OUTCOMES_PATH,
        outcomeBody,
        "partner-a",
      );
      steps.push({
        step: "4. The partner reports the refund to Parmana",
        detail: { http: reported.status, recorded: reported.status === 201 },
      });
      passed = passed && reported.status === 201;

      const repeated = await postJson(
        server.url,
        OUTCOMES_PATH,
        outcomeBody,
        "partner-a",
      );
      steps.push({
        step: "5. The partner reports the same refund again",
        detail: {
          http: repeated.status,
          refused: repeated.status === 409,
          error: repeated.body.error,
        },
      });
      passed = passed && repeated.status === 409;
    }

    return { outcome: "completed", passed, steps };
  } finally {
    server.close();
  }
}
