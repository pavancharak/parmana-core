import { afterEach, describe, expect, it, vi } from "vitest";

import { markReleaseRefusal } from "@parmana/shared";
import { type Execution, type ExecutionResult } from "@parmana/shared";

import { ExecutionComponent } from "../../src/components/ExecutionComponent.js";
import type { RuntimeContext } from "../../src/context/RuntimeContext.js";

/**
 * Item 3 of the enforcement-path guide: if recording a failed execution throws,
 * the caller must still get the refusal that failed the execution.
 *
 * D33 principle 4: only a refusal recorded before the connector ran marks the
 * execution failed. Any other error from the Execution System leaves it
 * EXECUTING, because the connector may already have acted.
 */

const EXECUTION = { executionId: "exec-1" } as unknown as Execution;

const CONTEXT = {
  transaction: { businessTransactionId: "txn-component-1" },
  decision: {},
  authorization: { payload: { authorizationId: "auth-1" } },
} as unknown as RuntimeContext;

function componentWith(options: {
  refusal: Error;
  refusedBeforeConnector?: boolean;
  failError?: Error;
  buildError?: Error;
}) {
  if (options.refusedBeforeConnector !== false) {
    markReleaseRefusal(options.refusal, false);
  }

  const executionService = {
    create: vi.fn(async () => EXECUTION),
    fail: vi.fn(async () => {
      if (options.failError !== undefined) {
        throw options.failError;
      }

      return EXECUTION;
    }),
  };
  const executionSystem = {
    execute: vi.fn(async (): Promise<ExecutionResult> => {
      throw options.refusal;
    }),
  };

  const component = new ExecutionComponent(
    executionService as never,
    {
      build: () => {
        if (options.buildError !== undefined) {
          throw options.buildError;
        }

        return {};
      },
    } as never,
    executionSystem as never,
    {} as never,
  );

  return { component, executionService };
}

describe("ExecutionComponent when the release is refused", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rethrows the original refusal and marks the execution failed", async () => {
    const refusal = new Error("Not released: connector not registered.");
    const { component, executionService } = componentWith({ refusal });

    await expect(component.execute(CONTEXT)).rejects.toBe(refusal);
    expect(executionService.fail).toHaveBeenCalledTimes(1);
  });

  it("does not mark failed an unrecorded error from the connector, since it may have acted", async () => {
    const error = new Error("connector timed out after dispatch");
    const { component, executionService } = componentWith({
      refusal: error,
      refusedBeforeConnector: false,
    });

    await expect(component.execute(CONTEXT)).rejects.toBe(error);
    expect(executionService.fail).not.toHaveBeenCalled();
  });

  it("marks failed when the request cannot be built, since the connector never ran", async () => {
    const buildError = new Error("invalid transaction content");
    const { component, executionService } = componentWith({
      refusal: new Error("unused"),
      refusedBeforeConnector: false,
      buildError,
    });

    await expect(component.execute(CONTEXT)).rejects.toBe(buildError);
    expect(executionService.fail).toHaveBeenCalledTimes(1);
  });

  it("still rethrows the original refusal when recording the failure also throws, and logs the recording error", async () => {
    const refusal = new Error("Not released: connector not registered.");
    const recordError = new Error("database unavailable");
    const logged: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((entry: unknown) => {
      logged.push(entry);
    });
    const { component } = componentWith({ refusal, failError: recordError });

    await expect(component.execute(CONTEXT)).rejects.toBe(refusal);
    expect(logged).toEqual([
      {
        event: "execution_failure_not_recorded",
        businessTransactionId: "txn-component-1",
        executionId: "exec-1",
        error: "database unavailable",
      },
    ]);
  });
});

describe("ExecutionComponent when the connector ran and a later step throws", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("leaves the execution EXECUTING and rethrows, because the connector already acted", async () => {
    const evidenceError = new Error("evidence build failed");
    const executionService = {
      create: vi.fn(async () => EXECUTION),
      fail: vi.fn(async () => EXECUTION),
      attachEvidence: vi.fn(async () => EXECUTION),
      complete: vi.fn(async () => EXECUTION),
    };
    const executionSystem = {
      execute: vi.fn(async (): Promise<ExecutionResult> => {
        return {} as ExecutionResult;
      }),
    };
    const evidenceBuilder = {
      build: vi.fn(() => {
        throw evidenceError;
      }),
    };

    const component = new ExecutionComponent(
      executionService as never,
      { build: () => ({}) } as never,
      executionSystem as never,
      evidenceBuilder as never,
    );

    await expect(component.execute(CONTEXT)).rejects.toBe(evidenceError);
    expect(executionSystem.execute).toHaveBeenCalledTimes(1);
    expect(executionService.fail).not.toHaveBeenCalled();
    expect(executionService.complete).not.toHaveBeenCalled();
  });
});

describe("ExecutionComponent when the connector may have acted (D45 step 4, option A)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("records unknown evidence, keeps the execution PROCESSING, and rethrows the original error", async () => {
    const error = new Error("connector timed out after dispatch");
    const executionService = {
      create: vi.fn(async () => EXECUTION),
      fail: vi.fn(async () => EXECUTION),
      complete: vi.fn(async () => EXECUTION),
      attachEvidence: vi.fn(async () => EXECUTION),
    };
    const executionSystem = {
      execute: vi.fn(async (): Promise<ExecutionResult> => {
        throw error;
      }),
    };
    const component = new ExecutionComponent(
      executionService as never,
      {
        build: () => ({
          action: "release-goods",
          target: "invoices/INV-1",
          parameters: { amount: 100 },
        }),
      } as never,
      executionSystem as never,
      {} as never,
    );

    await expect(component.execute(CONTEXT)).rejects.toBe(error);

    expect(executionService.attachEvidence).toHaveBeenCalledTimes(1);
    const [, evidence] = executionService.attachEvidence.mock
      .calls[0] as unknown as [
      unknown,
      { outcome: string; success: boolean; businessTransactionId: string },
    ];
    expect(evidence.outcome).toBe("unknown");
    expect(evidence.success).toBe(false);
    expect(evidence.businessTransactionId).toBe("txn-component-1");
    expect(executionService.fail).not.toHaveBeenCalled();
    expect(executionService.complete).not.toHaveBeenCalled();
  });
});
