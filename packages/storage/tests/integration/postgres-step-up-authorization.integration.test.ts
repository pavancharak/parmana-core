import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { Pool } from "pg";

import type { PolicyChangeApprovalRecord } from "@parmana/shared";

import { PostgresPolicyChangeApprovalRecordRepository } from "../../src/postgres/PostgresPolicyChangeApprovalRecordRepository.js";

import { resolveDatabaseGate } from "../helpers/database-availability.js";

/**
 * Runs the approval record repository against a migrated database (migration
 * 20261219130000, D40): the checker's step-up authorization is stored and read
 * back, and a record without one reads back without the field.
 *
 * Gated like every other live suite: TEST_DATABASE_URL plus ALLOW_LIVE_SUPABASE=1.
 */
const databaseConfigured = resolveDatabaseGate(
  "Policy change step-up authorization (PostgreSQL)",
);

describe.skipIf(!databaseConfigured)(
  "postgres policy change approval records carry the step-up authorization (D40)",
  () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const repository = new PostgresPolicyChangeApprovalRecordRepository(pool);

    afterAll(async () => {
      await pool.end();
    });

    async function insertPendingChange(
      pendingPolicyChangeId: string,
      policyName: string,
    ): Promise<void> {
      await pool.query(
        `INSERT INTO pending_policy_changes
           (pending_policy_change_id, policy_name, policy_version, proposed_content_json,
            proposed_by, proposed_at, status, reason)
         VALUES ($1, $2, '1.0.0', '{}'::jsonb, 'maker', $3, 'APPROVED', 'step-up test')`,
        [pendingPolicyChangeId, policyName, "2026-12-19T09:00:00.000Z"],
      );
    }

    function approval(
      recordId: string,
      pendingPolicyChangeId: string,
      policyName: string,
      withStepUp: boolean,
    ): PolicyChangeApprovalRecord {
      return {
        policyChangeApprovalRecordId: recordId,
        pendingPolicyChangeId,
        policyName,
        policyVersion: "1.0.0",
        proposedBy: "maker",
        approvedBy: "checker",
        proposedAt: new Date("2026-12-19T09:00:00.000Z"),
        approvedAt: new Date("2026-12-19T09:05:00.000Z"),
        contentHashAfter: `hash-${recordId}`,
        signature: {
          algorithm: "ed25519",
          keyId: "default",
          value: "sig",
          signedAt: new Date("2026-12-19T09:05:00.000Z"),
        },
        ...(withStepUp && {
          stepUpAuthorization: {
            payload: {
              version: 1,
              nonce: `nonce-${recordId}`,
              pendingPolicyChangeId,
              action: "approve",
              authorizedAt: "2026-12-19T09:04:00.000Z",
              expiresAt: "2026-12-19T09:09:00.000Z",
            },
            signature: "c2ln",
            keyId: "checker-1",
            algorithm: "ed25519",
          } as unknown as PolicyChangeApprovalRecord["stepUpAuthorization"],
        }),
      };
    }

    it("stores the step-up authorization and reads it back unchanged", async () => {
      const name = `stepup-${randomUUID()}`;
      const pendingId = `ppc-${name}`;
      await insertPendingChange(pendingId, name);

      await repository.create(approval(`with-${name}`, pendingId, name, true));

      const found = await repository.findById(`with-${name}`);
      expect(found?.stepUpAuthorization).toEqual(
        approval(`with-${name}`, pendingId, name, true).stepUpAuthorization,
      );
    });

    it("reads a record written without a step-up authorization as having none", async () => {
      const name = `nostepup-${randomUUID()}`;
      const pendingId = `ppc-${name}`;
      await insertPendingChange(pendingId, name);

      await repository.create(
        approval(`without-${name}`, pendingId, name, false),
      );

      const found = await repository.findById(`without-${name}`);
      expect(found).not.toBeNull();
      expect(found).not.toHaveProperty("stepUpAuthorization");
    });
  },
);
