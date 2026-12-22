import { Router } from "express";
import type { NextFunction, Request, Response } from "express";

import { BusinessTransactionMapper } from "../mappers/BusinessTransactionMapper.js";
import { enforceTransactionCaller } from "../auth/enforceTransactionCaller.js";
import type { CallerAuditSink } from "../auth/CallerAuditSink.js";
import { recordCallerAuditEvent } from "../auth/recordCallerAuditEvent.js";
import {
  BusinessTransactionValidationError,
  DuplicateBusinessTransactionError,
  ExecutionStatusPendingError,
} from "@parmana/runtime";
import type { ExecutionTrustApplication } from "@parmana/runtime";
import {
  validateParameters,
  type ParameterSchema,
} from "@parmana/capability-registry";

/**
 * Parameter schemas by capability (decisions ACC-D2, ACC-D3). The lookup is called on each request,
 * so a schema registered or revoked for an external connector applies without a deploy. A
 * capability with no schema is not checked: rollout is opt-in.
 */
export type ParameterSchemaLookup = (
  capability: string,
) => Promise<ParameterSchema | undefined> | ParameterSchema | undefined;

/**
 * Returns true when the value is a UUID.
 */
function isValidBusinessTransactionId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

/**
 * Creates the Execute router.
 */
export function createExecuteRouter(
  application: ExecutionTrustApplication,
  auditSink?: CallerAuditSink,
  parameterSchemaFor: ParameterSchemaLookup = () => undefined,
): Router {
  const router = Router();

  router.post(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      // Declared ahead of the try block, not inside it: `catch` below
      // needs it too (G-29 audit), and `try`/`catch` are separate block
      // scopes -- a `const` declared inside `try` is not visible there.
      const { businessTransactionId } = req.body ?? {};

      try {
        if (!isValidBusinessTransactionId(businessTransactionId)) {
          if (auditSink) {
            const recorded = await recordCallerAuditEvent(
              auditSink,
              {
                type: "caller.structural_rejected",
                occurredAt: new Date().toISOString(),
                route: req.originalUrl,
                ...(req.callerId !== undefined
                  ? { callerId: req.callerId }
                  : {}),
                ...(typeof businessTransactionId === "string"
                  ? { businessTransactionId }
                  : {}),
                reason: "businessTransactionId must be a valid UUID.",
              },
              req,
              next,
            );

            if (!recorded) return;
          }

          res.status(400).json({
            error: "businessTransactionId must be a valid UUID.",
          });
          return;
        }

        let transaction = BusinessTransactionMapper.fromRequest(req.body);

        //
        // Caller permissions for this transaction: principal, capability and
        // tenant, and the matching audit records. Shared with the other routes
        // that accept or release a transaction (enforceTransactionCaller.ts).
        //
        if (
          !(await enforceTransactionCaller(
            transaction,
            req,
            res,
            next,
            auditSink,
          ))
        ) {
          return;
        }

        //
        // Parameter values against the capability's declared schema (ACC-D2). Runs before
        // policy evaluation, so a malformed value is refused as invalid, with the fields named,
        // not as a mismatch between signals. A capability with no schema is not checked.
        //
        const action = transaction.intent?.action;
        const schema =
          action !== undefined ? await parameterSchemaFor(action) : undefined;

        if (action !== undefined && schema !== undefined) {
          const parameters = transaction.intent?.parameters ?? {};
          const validation = validateParameters(schema, parameters);

          if (!validation.ok) {
            const reason = `Parameters do not match the declared schema for ${action}.`;

            if (auditSink) {
              const recorded = await recordCallerAuditEvent(
                auditSink,
                {
                  type: "caller.structural_rejected",
                  occurredAt: new Date().toISOString(),
                  route: req.originalUrl,
                  ...(req.callerId !== undefined
                    ? { callerId: req.callerId }
                    : {}),
                  ...(businessTransactionId !== undefined
                    ? { businessTransactionId }
                    : {}),
                  reason,
                },
                req,
                next,
              );

              if (!recorded) return;
            }

            res.status(400).json({
              error: reason,
              code: "PARAMETER_INVALID",
              violations: validation.violations,
            });
            return;
          }
        }

        //
        // metadata.submittedBy is server-set from the authenticated
        // caller, never trusted from the client (any client-supplied
        // value is overwritten here) — this is what
        // isOwnedByCaller.ts scopes /trust-records, /verify,
        // /verification, /replay, and /receipt* by.
        //
        // metadata.grantedCapability carries forward the exact
        // capability the isCapabilityAllowed() check above just
        // confirmed for this caller, so RuntimeEngine can sign it
        // into the authorization (ExecutionAuthorizationPayload.
        // grantedCapability) instead of discarding the check's result
        // once the request passes.
        //
        if (req.callerId !== undefined) {
          transaction = {
            ...transaction,
            metadata: {
              ...transaction.metadata,
              submittedBy: req.callerId,
              ...(transaction.intent?.action !== undefined && {
                grantedCapability: transaction.intent.action,
              }),
            },
          };
        }

        let result;

        try {
          result = await application.execute(transaction);
        } catch (error) {
          //
          // The release happened and its record is signed, but the status
          // could not be set to EXECUTED (D23, finding 18). The same 202 as the
          // declared route, with the record, not the error body the generic
          // handler would write for a RuntimeError.
          //
          if (error instanceof ExecutionStatusPendingError) {
            res.status(202).json({
              businessTransactionId: error.businessTransactionId,
              status: "EXECUTING",
              outcome: "pending",
              reconcile: `/transactions/${error.businessTransactionId}/reconcile`,
              record: error.record,
            });
            return;
          }

          throw error;
        }

        res.json(result);
        return;
      } catch (error) {
        //
        // Structural rejection audit trail (G-29,
        // docs/internal/VERIFICATION-GAPS.md): a Business Transaction that fails
        // trust-chain/required-field validation, or that reuses an
        // already-accepted businessTransactionId, is rejected correctly
        // (400/409, unchanged, below) but previously left no durable
        // record. Audited the same fail-closed way as the
        // principal/capability checks above -- before next(error), not
        // after -- so a write failure surfaces as 503 AUDIT_UNAVAILABLE
        // rather than silently letting the rejection go unrecorded.
        // Every other error this route can produce (PolicyNotFoundError,
        // NonceAlreadyConsumedError, an unexpected 500, ...) is
        // deliberately not audited here -- out of G-29's scope, which
        // covers only structural/admission-time rejections, not policy
        // or execution-layer failures.
        //
        if (
          auditSink &&
          (error instanceof BusinessTransactionValidationError ||
            error instanceof DuplicateBusinessTransactionError)
        ) {
          const recorded = await recordCallerAuditEvent(
            auditSink,
            {
              type: "caller.structural_rejected",
              occurredAt: new Date().toISOString(),
              route: req.originalUrl,
              ...(req.callerId !== undefined ? { callerId: req.callerId } : {}),
              businessTransactionId,
              reason: error.message,
            },
            req,
            next,
          );

          if (!recorded) return;
        }

        next(error);
        return;
      }
    },
  );

  return router;
}
