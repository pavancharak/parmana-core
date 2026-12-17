import { afterEach, describe, expect, it, vi } from "vitest";

import {
  KillSwitchService,
  MemoryKillSwitchProbeLog,
  MemoryKillSwitchStore,
} from "../../src/killSwitch/KillSwitchService.js";

function service(onTripped?: (at: Date) => Promise<void>) {
  return new KillSwitchService(new MemoryKillSwitchStore(), {
    resetNeedsSecondOperator: false,
    probes: new MemoryKillSwitchProbeLog(),
    onTripped,
  });
}

describe("kill switch trip hook (ADR-0017)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("runs the hook with the trip time, after the switch is on", async () => {
    const at = new Date("2026-12-17T10:00:00.000Z");
    let activeWhenHookRan: boolean | undefined;
    let hookTime: Date | undefined;
    const svc = service(async (when) => {
      hookTime = when;
      activeWhenHookRan = (await svc.state()).active;
    });

    await svc.trip("operator-1", "incident 1", at);

    expect(hookTime).toEqual(at);
    expect(activeWhenHookRan).toBe(true);
  });

  it("still trips, and logs, when the hook fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const svc = service(() => Promise.reject(new Error("store down")));

    const state = await svc.trip("operator-1", "incident 2");

    expect(state.active).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("trips normally with no hook", async () => {
    const state = await service().trip("operator-1", "incident 3");

    expect(state.active).toBe(true);
  });
});
