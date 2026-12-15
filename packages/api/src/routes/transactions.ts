import { Router } from "express";
import type { NextFunction, Request, Response } from "express";

import type { ExecutionTrustApplication } from "@parmana/runtime";
import {
  BusinessTransactionValidationError,
  DuplicateBusinessTransactionError,
  ExecutionStatusPendingError,
} from "@parmana/runtime";
import { BusinessTransactionMapper } from "../mappers/BusinessTransactionMapper.js";
import { enforceTransactionCaller } from "../auth/enforceTransactionCaller.js";
import type { CallerAuditSink } from "../auth/CallerAuditSink.js";
import { recordCallerAuditEvent } from "../auth/recordCallerAuditEvent.js";
import { parsePagination } from "./pagination.js";
import {
  NonHumanCallerDeniedError,
  type TransactionStatusEvent,
} from "@parmana/shared";
import { isHumanCaller } from "../auth/isHumanCaller.js";

/**
 * How long a declared transaction may wait for its release, counted from its
 * RECEIVED event. A declaration that is never released stays RECEIVED, and an
 * old declaration should not be releasable later with the permissions and
 * policy it was declared under. One day is the default; changing it is a
 * decision for the owner, so it is a named constant and not configuration.
 */
export const DECLARATION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** True when the transaction's RECEIVED event is older than DECLARATION_MAX_AGE_MS. */
export function declarationExpired(
  history: readonly TransactionStatusEvent[],
  now: Date,
): boolean {
  const received = history.find((event) => event.status === "RECEIVED");

  if (received === undefined) {
    return false;
  }

  return now.getTime() - received.occurredAt.getTime() > DECLARATION_MAX_AGE_MS;
}

export function createTransactionsRouter(
  application: ExecutionTrustApplication,
  auditSink?: CallerAuditSink,
): Router {
  const router = Router();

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
   * GET /transactions
   *
   * Lists accepted Business Transactions.
   */
  router.get(
    "/",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const pagination = parsePagination(req.query);

        if (!pagination.ok) {
          res.status(400).json({ error: pagination.error });
          return;
        }

        const transactions = await application.listTransactions(
          pagination.page,
          pagination.pageSize,
        );

        // Filtered post-fetch, not pushed into the repository query —
        // a smaller, route-level change than threading callerId through
        // the storage layer. Trade-off: a page can legitimately return
        // fewer than pageSize items (or none) when other callers' rows
        // occupy that page's window; it never over-discloses, only
        // under-fills a page, which is a pagination-correctness
        // follow-up, not a security gap.
        const scoped =
          req.callerId === undefined
            ? transactions
            : transactions.filter(
                (transaction) =>
                  transaction.metadata?.submittedBy === req.callerId,
              );

        res.json(scoped);
        return;
      } catch (error) {
        next(error);
        return;
      }
    },
  );

  /**
   * GET /transactions/:id
   *
   * Returns a Business Transaction.
   */
  router.get(
    "/:id",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const transaction = await application.getTransaction(
          String(req.params.id),
        );

        if (
          !transaction ||
          (req.callerId !== undefined &&
            transaction.metadata?.submittedBy !== req.callerId)
        ) {
          res.status(404).json({
            error: "Business Transaction not found.",
          });
          return;
        }

        res.json(transaction);
        return;
      } catch (error) {
        next(error);
        return;
      }
    },
  );

  /**
   * POST /transactions
   *
   * Executes a Business Transaction through Runtime
   */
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
        // metadata.submittedBy and metadata.grantedCapability are server-set
        // from the authenticated caller, never trusted from the client.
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

        //
        // Declare only (decision D23): the transaction is accepted and recorded
        // as RECEIVED. Nothing is decided, signed or released. The caller
        // releases it with POST /transactions/{id}/execute.
        //
        const accepted = await application.declare(transaction);
        const received = await application.getTransactionStatus(
          accepted.businessTransactionId,
        );

        res.status(201).json({
          businessTransactionId: accepted.businessTransactionId,
          status: received?.status ?? null,
          acceptedAt: received?.occurredAt,
          transaction: accepted,
        });
        return;
      } catch (error) {
        //
        // Structural rejection audit trail (G-29, docs/internal/VERIFICATION-GAPS.md).
        // See execute.ts's identical block for the full rationale.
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

  /**
   * GET /transactions/:id/status
   *
   * Returns the current status of a Business Transaction, and with
   * ?history=true the full status history, oldest first (decision D23).
   */
  router.get(
    "/:id/status",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const businessTransactionId = String(req.params.id);
        const transaction = await application.getTransaction(
          businessTransactionId,
        );

        if (
          !transaction ||
          (req.callerId !== undefined &&
            transaction.metadata?.submittedBy !== req.callerId)
        ) {
          res.status(404).json({
            error: "Business Transaction not found.",
          });
          return;
        }

        const current = await application.getTransactionStatus(
          businessTransactionId,
        );

        if (!current) {
          res.status(404).json({
            error: "No status is recorded for this Business Transaction.",
          });
          return;
        }

        const includeHistory = req.query.history === "true";

        res.json({
          businessTransactionId,
          current,
          ...(includeHistory && {
            history: await application.getTransactionStatusHistory(
              businessTransactionId,
            ),
          }),
        });
        return;
      } catch (error) {
        next(error);
        return;
      }
    },
  );

  /**
   * POST /transactions/:id/execute
   *
   * Decides, signs and releases a declared Business Transaction, then verifies
   * it (decision D23). The caller must be the one that declared it, and must
   * still be allowed the principal and capability the transaction names.
   */
  router.post(
    "/:id/execute",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const businessTransactionId = String(req.params.id);
        const transaction = await application.getTransaction(
          businessTransactionId,
        );

        if (
          !transaction ||
          (req.callerId !== undefined &&
            transaction.metadata?.submittedBy !== req.callerId)
        ) {
          res.status(404).json({
            error: "Business Transaction not found.",
          });
          return;
        }

        if (
          !(await enforceTransactionCaller(
            transaction,
            req,
            res,
            next,
            auditSink,
            // The grant was recorded at declare and carried here, so a
            // release does not record it again.
            false,
          ))
        ) {
          return;
        }

        //
        // A declared transaction is released only within its window, counted
        // from its RECEIVED event. See DECLARATION_MAX_AGE_MS.
        //
        const history = await application.getTransactionStatusHistory(
          businessTransactionId,
        );

        if (declarationExpired(history, new Date())) {
          res.status(409).json({
            businessTransactionId,
            error:
              "This declared transaction is too old to release. Declare it again.",
            code: "DECLARATION_EXPIRED",
          });
          return;
        }

        let record;

        try {
          record = await application.executeAccepted(businessTransactionId);
        } catch (error) {
          //
          // The action was released and its record is signed, but the status
          // could not be set to EXECUTED (D23, finding 18). 202, not 200: the
          // transaction is not complete until reconciliation writes EXECUTED.
          //
          if (error instanceof ExecutionStatusPendingError) {
            res.status(202).json({
              businessTransactionId,
              status: "EXECUTING",
              outcome: "pending",
              reconcile: `/transactions/${businessTransactionId}/reconcile`,
              record: error.record,
            });
            return;
          }

          throw error;
        }

        res.status(200).json(record);
        return;
      } catch (error) {
        next(error);
        return;
      }
    },
  );

  /**
   * POST /transactions/:id/reconcile
   *
   * Operator reconciliation of a transaction left in EXECUTING (design section
   * 6a). Human operator credentials only. Never releases anything.
   */
  router.post(
    "/:id/reconcile",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!isHumanCaller(req.callerCredentialHolderType)) {
          const denied = new NonHumanCallerDeniedError();

          res.status(denied.status).json({
            error: denied.message,
            code: denied.code,
          });
          return;
        }

        const businessTransactionId = String(req.params.id);
        const result = await application.reconcileTransaction(
          businessTransactionId,
          req.callerId ?? "unidentified-operator",
        );

        res.status(200).json({
          businessTransactionId,
          ...result,
        });
        return;
      } catch (error) {
        next(error);
        return;
      }
    },
  );

  return router;
}
