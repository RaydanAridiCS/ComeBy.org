import "server-only";

import { env } from "@/env";
import { getBoss } from "./queue";
import type { JobName } from "./types";

/*
 * Are the background workers alive? The plain `/api/health` only checks the database, so a
 * worker that never started (or stopped polling) would mean no emails behind a green check.
 * `/api/health/workers` asks this module instead.
 */

export type WorkerState = "not_started" | "starting" | "running" | "failed" | "disabled";

/** The sweep whose last run tells us the scheduler and workers still turn over. Runs every 15 minutes. */
export const SWEEP_JOB: JobName = "guests.reminders-due";
/** Three missed runs in a row: something is wrong, not just a slow minute. */
export const SWEEP_STALE_AFTER_MS = 45 * 60 * 1000;

// Kept on globalThis: the instrumentation hook and route handlers can load separate module copies.
const globalForWorkers = globalThis as unknown as {
  comebyWorkers?: { state: WorkerState; since: Date };
};

/** Called by `startWorkers()` as it goes. */
export function setWorkerState(state: WorkerState): void {
  globalForWorkers.comebyWorkers = { state, since: new Date() };
}

export function getWorkerState(): { state: WorkerState; since: Date | null } {
  return globalForWorkers.comebyWorkers ?? { state: "not_started", since: null };
}

export type WorkerHealth = {
  ok: boolean;
  workers: WorkerState;
  /** When the sweep last finished, if pg-boss still remembers it (it keeps finished jobs 7 days). */
  lastSweepAt: string | null;
  /** Why the report is red, for a person reading the monitor's alert. */
  problem?: "workers_not_running" | "sweep_stale";
};

/** The decision, without any I/O, so it can be unit-tested. */
export function evaluateWorkerHealth(input: {
  state: WorkerState;
  since: Date | null;
  lastSweepAt: Date | null;
  now: Date;
}): WorkerHealth {
  const { state, since, lastSweepAt, now } = input;
  const base = { workers: state, lastSweepAt: lastSweepAt?.toISOString() ?? null };
  if (state !== "running") return { ...base, ok: false, problem: "workers_not_running" };

  // A (re)start gets the same grace period: the last sweep on record may be from before a
  // deploy or an outage, and the first one in this process hasn't come round yet.
  const reference = Math.max(lastSweepAt?.getTime() ?? 0, since?.getTime() ?? 0);
  const fresh = reference > 0 && now.getTime() - reference <= SWEEP_STALE_AFTER_MS;
  return fresh ? { ...base, ok: true } : { ...base, ok: false, problem: "sweep_stale" };
}

/** When the sweep last completed. One indexed lookup in pg-boss's job table. */
async function lastSweepCompletedAt(): Promise<Date | null> {
  const boss = await getBoss();
  const { rows } = await boss
    .getDb()
    .executeSql(
      "SELECT max(completed_on) AS at FROM pgboss.job WHERE name = $1 AND state = 'completed'",
      [SWEEP_JOB],
    );
  const at = rows[0]?.at;
  return at ? new Date(at) : null;
}

export async function checkWorkerHealth(now: Date): Promise<WorkerHealth> {
  const { state, since } = getWorkerState();
  // Without workers there is no pg-boss instance to ask, and nothing to learn from it.
  if (state !== "running" || !env.JOBS_ENABLED) {
    return evaluateWorkerHealth({ state, since, lastSweepAt: null, now });
  }
  return evaluateWorkerHealth({ state, since, lastSweepAt: await lastSweepCompletedAt(), now });
}
