import type { BusinessSignalSourceRegistry } from "./business-validation/BusinessSignalSource.js";
import type { AuthorityGrantSource } from "./authority/AuthorityGrantEvaluator.js";
import type { CumulativeLedger } from "@parmana/shared";
import type { SigningReadiness } from "./SigningReadiness.js";
import type { RuntimeHook } from "./hooks/RuntimeHook.js";
import type {
  CurrentPolicyVersionSource,
  ExternalPolicyBindingSource,
  PolicyExecutionVerifier,
  PolicyGovernanceAnchorResolver,
  PolicyRepository,
  SignalStateVerifier,
} from "@parmana/policy";

import {
  BusinessTransactionRepository,
  ExecutionIntentRepository,
  ExecutionTrustRecordRepository,
  RefusalRecordRepository,
  TransactionStatusEventRepository,
  TransactionDeclarationStore,
  TransactionExecutionLock,
} from "@parmana/shared";
import type { RefusalRecordOutboxRepository } from "@parmana/shared";

import type { ExecutionSystem } from "@parmana/execution-system";

import { ExecutionIntentFinalizer } from "./ExecutionIntentFinalizer.js";
import { ExecutionIntentService } from "./ExecutionIntentService.js";
import { ExecutionTrustApplication } from "./ExecutionTrustApplication.js";
import { Runtime } from "./Runtime.js";
import { RuntimeBuilder } from "./RuntimeBuilder.js";

import {
  ExecutionComponent,
  TrustChainValidationComponent,
} from "./components/index.js";

import { ExecutionEvidenceBuilder } from "./ExecutionEvidenceBuilder.js";
import { ExecutionOutcomeSettler } from "./ExecutionOutcomeSettler.js";
import { ExecutionRequestBuilder } from "./ExecutionRequestBuilder.js";

import { BusinessTransactionService } from "./services/business-transaction-service.js";
import { ExecutionService } from "./services/execution-service.js";
import { ReceiptService } from "./services/receipt-service.js";
import { TransactionStatusRecorder } from "./services/TransactionStatusRecorder.js";
import { VerificationService } from "./services/verification-service.js";
import type { ApprovalNeededNotifier } from "./ApprovalNeededNotifier.js";

/**
 * Canonical Runtime Factory.
 *
 * Creates a fully configured
 * Execution Trust Application.
 */
export class RuntimeFactory {
  public static create(
    transactions: BusinessTransactionRepository,
    trustRecords: ExecutionTrustRecordRepository,
    policyRepository: PolicyRepository,
    executionSystem: ExecutionSystem,
    refusalRecords?: RefusalRecordRepository,
    signalStateVerifier?: SignalStateVerifier,
    policyExecutionVerifier?: PolicyExecutionVerifier,
    policyGovernanceAnchorResolver?: PolicyGovernanceAnchorResolver,
    signingReadiness?: SigningReadiness,
    executionIntents?: ExecutionIntentRepository,
    currentPolicyVersions?: CurrentPolicyVersionSource,
    approvalNeededNotifier?: ApprovalNeededNotifier,
    externalPolicyBindings?: ExternalPolicyBindingSource,
    businessSignalSources?: BusinessSignalSourceRegistry,
    authorityGrants?: AuthorityGrantSource,
    hooks?: RuntimeHook[],
    transactionStatusEvents?: TransactionStatusEventRepository,
    transactionDeclarations?: TransactionDeclarationStore,
    transactionExecutionLocks?: TransactionExecutionLock,
    refusalRecordOutbox?: RefusalRecordOutboxRepository,
    cumulativeLedger?: CumulativeLedger,
  ): ExecutionTrustApplication {
    //
    // Application Services
    //
    const transactionService = new BusinessTransactionService(
      transactions,
      policyRepository,
    );

    const executionService = new ExecutionService(transactions, trustRecords);

    const verificationService = new VerificationService(trustRecords);

    const receiptService = new ReceiptService(trustRecords);

    //
    // Execution subsystem
    //
    const requestBuilder = new ExecutionRequestBuilder();

    const evidenceBuilder = new ExecutionEvidenceBuilder();

    //
    // Runtime
    //
    const builder = new RuntimeBuilder().withPolicyRepository(policyRepository);

    if (approvalNeededNotifier) {
      builder.withApprovalNeededNotifier(approvalNeededNotifier);
    }

    if (signalStateVerifier) {
      builder.withSignalStateVerifier(signalStateVerifier);
    }

    if (policyExecutionVerifier) {
      builder.withPolicyExecutionVerifier(policyExecutionVerifier);
    }

    if (currentPolicyVersions) {
      builder.withCurrentPolicyVersions(currentPolicyVersions);
    }

    if (externalPolicyBindings) {
      builder.withExternalPolicyBindings(externalPolicyBindings);
    }

    if (policyGovernanceAnchorResolver) {
      builder.withPolicyGovernanceAnchorResolver(
        policyGovernanceAnchorResolver,
      );
    }

    if (signingReadiness) {
      builder.withSigningReadiness(signingReadiness);
    }

    if (refusalRecordOutbox) {
      builder.withRefusalRecordOutbox(refusalRecordOutbox);
    }

    if (businessSignalSources) {
      builder.withBusinessSignalSources(businessSignalSources);
    }

    if (authorityGrants) {
      builder.withAuthorityGrants(authorityGrants);
    }

    if (cumulativeLedger) {
      builder.withCumulativeLedger(cumulativeLedger);
    }

    for (const hook of hooks ?? []) {
      builder.addHook(hook);
    }

    //
    // Execution Intents (ADR-0012). One service is shared by the runtime (which
    // signs and stores the intent before release) and the application (which
    // reads, verifies and finalizes intents).
    //
    const executionIntentService = executionIntents
      ? new ExecutionIntentService(executionIntents)
      : undefined;

    const executionIntentFinalizer = executionIntentService
      ? new ExecutionIntentFinalizer(executionIntentService, trustRecords)
      : undefined;

    if (executionIntentService) {
      builder.withExecutionIntents(executionIntentService);
    }

    //
    // Transaction status (D23). One recorder is shared by the runtime (which
    // records each step of execute) and the application (declare, verify,
    // reconcile, reads).
    //
    const statusRecorder = transactionStatusEvents
      ? new TransactionStatusRecorder(transactionStatusEvents)
      : undefined;

    if (statusRecorder) {
      builder.withTransactionStatusRecorder(statusRecorder);
    }

    const runtime: Runtime = builder
      .addStage(new TrustChainValidationComponent())
      .addStage(
        new ExecutionComponent(
          executionService,
          requestBuilder,
          executionSystem,
          evidenceBuilder,
        ),
      )
      .build(trustRecords, refusalRecords);

    //
    // Application
    //
    return new ExecutionTrustApplication(
      transactionService,
      runtime,
      verificationService,
      receiptService,
      trustRecords,
      refusalRecords,
      executionIntentService,
      executionIntentFinalizer,
      statusRecorder,
      transactionDeclarations,
      transactionExecutionLocks,
      new ExecutionOutcomeSettler(
        trustRecords,
        executionService,
        evidenceBuilder,
      ),
    );
  }
}
