import { afterEach, describe, expect, it, vi } from "vitest";
import {
  evaluateWorkerHealth,
  getWorkerState,
  SWEEP_STALE_AFTER_MS,
  setWorkerState,
} from "@/server/jobs/health";

vi.mock("@/env", () => ({ env: { JOBS_ENABLED: true, LOG_LEVEL: "silent" } }));

const now = new Date("2026-11-20T12:00:00Z");
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

describe("evaluateWorkerHealth", () => {
  it("is green when the workers run and the sweep finished recently", () => {
    const health = evaluateWorkerHealth({
      state: "running",
      since: minutesAgo(600),
      lastSweepAt: minutesAgo(10),
      now,
    });
    expect(health).toEqual({
      ok: true,
      workers: "running",
      lastSweepAt: "2026-11-20T11:50:00.000Z",
    });
  });

  it("turns red when the sweep hasn't finished for three runs", () => {
    const health = evaluateWorkerHealth({
      state: "running",
      since: minutesAgo(600),
      lastSweepAt: minutesAgo(SWEEP_STALE_AFTER_MS / 60_000 + 1),
      now,
    });
    expect(health.ok).toBe(false);
    expect(health.problem).toBe("sweep_stale");
  });

  it("gives a fresh start time to run its first sweep", () => {
    const justStarted = { state: "running" as const, lastSweepAt: null, now };
    expect(evaluateWorkerHealth({ ...justStarted, since: minutesAgo(5) }).ok).toBe(true);
    expect(evaluateWorkerHealth({ ...justStarted, since: minutesAgo(60) }).problem).toBe(
      "sweep_stale",
    );
  });

  it("doesn't count an old sweep from before a restart against the new process", () => {
    const health = evaluateWorkerHealth({
      state: "running",
      since: minutesAgo(2),
      lastSweepAt: minutesAgo(400),
      now,
    });
    expect(health.ok).toBe(true);
    expect(health.lastSweepAt).toBe(minutesAgo(400).toISOString());
  });

  it.each([
    "not_started",
    "starting",
    "failed",
    "disabled",
  ] as const)("is red when the workers are %s, even with a recent sweep", (state) => {
    const health = evaluateWorkerHealth({
      state,
      since: minutesAgo(1),
      lastSweepAt: minutesAgo(1),
      now,
    });
    expect(health.ok).toBe(false);
    expect(health.problem).toBe("workers_not_running");
    expect(health.workers).toBe(state);
  });
});

describe("worker state", () => {
  afterEach(() => {
    (globalThis as { comebyWorkers?: unknown }).comebyWorkers = undefined;
  });

  it("starts as not started and remembers what the worker set", () => {
    expect(getWorkerState()).toEqual({ state: "not_started", since: null });
    setWorkerState("running");
    expect(getWorkerState().state).toBe("running");
    expect(getWorkerState().since).toBeInstanceOf(Date);
  });
});
