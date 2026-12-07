import type {
  ApprovalIssuerRepository,
  CallerKeyRevocationRepository,
  ExternalConnectorRepository,
  BusinessSignalSourceRepository,
  AuthorityGrantRepository,
  BusinessTransactionRepository,
  ExecutionIntentRepository,
  TransactionStatusEventRepository,
  TransactionDeclarationStore,
  TransactionExecutionLock,
  ExecutionTrustRecordRepository,
  HandbookDownloadLeadRepository,
  PendingPolicyChangeRepository,
  PolicyChangeApprovalRecordRepository,
  RefusalRecordOutboxRepository,
  RefusalRecordRepository,
  InboundCheckRepository,
  InboundDecisionRepository,
  InboundOutcomeRepository,
  ExecutionAuditSink,
  CumulativeLedger,
} from "@parmana/shared";
import { InMemoryCumulativeLedger } from "@parmana/shared";

import type { StorageProvider } from "../StorageProvider.js";

import { MemoryBusinessTransactionRepository } from "./MemoryBusinessTransactionRepository.js";

import { MemoryExecutionAuditSink } from "./MemoryExecutionAuditSink.js";
import { MemoryExecutionTrustRecordRepository } from "./MemoryExecutionTrustRecordRepository.js";

import { MemoryExecutionIntentRepository } from "./MemoryExecutionIntentRepository.js";
import { MemoryApprovalNonceLedger } from "./MemoryApprovalNonceLedger.js";
import { MemoryTransactionStatusEventRepository } from "./MemoryTransactionStatusEventRepository.js";
import { MemoryTransactionDeclarationStore } from "./MemoryTransactionDeclarationStore.js";
import { MemoryTransactionExecutionLock } from "./MemoryTransactionExecutionLock.js";
import { MemoryRefusalRecordRepository } from "./MemoryRefusalRecordRepository.js";
import { MemoryRefusalRecordOutboxRepository } from "./MemoryRefusalRecordOutboxRepository.js";
import { MemoryInboundCheckRepository } from "./MemoryInboundCheckRepository.js";
import { MemoryInboundDecisionRepository } from "./MemoryInboundDecisionRepository.js";
import { MemoryInboundOutcomeRepository } from "./MemoryInboundOutcomeRepository.js";

import { MemoryPendingPolicyChangeRepository } from "./MemoryPendingPolicyChangeRepository.js";

import { MemoryPolicyChangeApprovalRecordRepository } from "./MemoryPolicyChangeApprovalRecordRepository.js";

import { MemoryHandbookDownloadLeadRepository } from "./MemoryHandbookDownloadLeadRepository.js";

import { MemoryApprovalIssuerRepository } from "./MemoryApprovalIssuerRepository.js";
import { MemoryCallerKeyRevocationRepository } from "./MemoryCallerKeyRevocationRepository.js";
import { MemoryExternalConnectorRepository } from "./MemoryExternalConnectorRepository.js";
import { MemoryBusinessSignalSourceRepository } from "./MemoryBusinessSignalSourceRepository.js";
import { MemoryAuthorityGrantRepository } from "./MemoryAuthorityGrantRepository.js";

/**
 * Memory Storage Provider.
 *
 * Provides in-memory repository implementations
 * for development, testing, and local execution.
 */
export class MemoryStorageProvider implements StorageProvider {
  readonly businessTransactions: BusinessTransactionRepository;

  readonly trustRecords: ExecutionTrustRecordRepository;

  readonly refusalRecords: RefusalRecordRepository;
  readonly refusalRecordOutbox: RefusalRecordOutboxRepository;
  readonly inboundDecisions: InboundDecisionRepository;
  readonly inboundChecks: InboundCheckRepository;
  readonly inboundOutcomes: InboundOutcomeRepository;

  readonly executionIntents: ExecutionIntentRepository;

  readonly approvalNonces: MemoryApprovalNonceLedger;
  readonly transactionStatusEvents: TransactionStatusEventRepository;
  readonly transactionDeclarations: TransactionDeclarationStore;
  readonly transactionExecutionLocks: TransactionExecutionLock;

  readonly pendingPolicyChanges: PendingPolicyChangeRepository;

  readonly policyChangeApprovalRecords: PolicyChangeApprovalRecordRepository;

  readonly handbookDownloadLeads: HandbookDownloadLeadRepository;

  readonly approvalIssuers: ApprovalIssuerRepository;
  readonly callerKeyRevocations: CallerKeyRevocationRepository;

  readonly externalConnectors: ExternalConnectorRepository;
  readonly businessSignalSources: BusinessSignalSourceRepository;
  readonly authorityGrants: AuthorityGrantRepository;
  readonly cumulativeGrantTotals: CumulativeLedger;
  readonly executionAuditSink: ExecutionAuditSink;

  constructor() {
    this.executionAuditSink = new MemoryExecutionAuditSink();

    this.businessTransactions = new MemoryBusinessTransactionRepository();

    this.trustRecords = new MemoryExecutionTrustRecordRepository();

    this.refusalRecords = new MemoryRefusalRecordRepository();
    this.refusalRecordOutbox = new MemoryRefusalRecordOutboxRepository();
    this.inboundDecisions = new MemoryInboundDecisionRepository();
    this.inboundChecks = new MemoryInboundCheckRepository();
    this.inboundOutcomes = new MemoryInboundOutcomeRepository();

    this.executionIntents = new MemoryExecutionIntentRepository();

    this.approvalNonces = new MemoryApprovalNonceLedger();

    this.transactionStatusEvents = new MemoryTransactionStatusEventRepository(
      async (id) => (await this.businessTransactions.findById(id)) !== null,
      this.approvalNonces,
    );

    this.transactionDeclarations = new MemoryTransactionDeclarationStore(
      this.businessTransactions,
      this.transactionStatusEvents,
    );

    this.transactionExecutionLocks = new MemoryTransactionExecutionLock();

    this.pendingPolicyChanges = new MemoryPendingPolicyChangeRepository();

    this.policyChangeApprovalRecords =
      new MemoryPolicyChangeApprovalRecordRepository();

    this.handbookDownloadLeads = new MemoryHandbookDownloadLeadRepository();

    this.approvalIssuers = new MemoryApprovalIssuerRepository();
    this.callerKeyRevocations = new MemoryCallerKeyRevocationRepository();

    this.externalConnectors = new MemoryExternalConnectorRepository();
    this.businessSignalSources = new MemoryBusinessSignalSourceRepository();
    this.authorityGrants = new MemoryAuthorityGrantRepository();
    this.cumulativeGrantTotals = new InMemoryCumulativeLedger();

    Object.freeze(this);
  }
}
