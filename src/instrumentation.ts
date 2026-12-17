import type { Instrumentation } from "next";

/**
 * Runs work outside the request it was called from. Next.js watches pages while it prerenders
 * them and complains when one reads the clock, which is the first thing a log line does.
 */
let outsideRequest: (<T>(work: () => T) => T) | undefined;

/**
 * Runs once when the Next.js server starts. Applies database migrations and
 * starts background workers (emails, notifications, daily clean-up).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.SKIP_STARTUP_TASKS === "1") return;

  const { AsyncLocalStorage } = await import("node:async_hooks");
  outsideRequest = AsyncLocalStorage.snapshot();
  const { logger } = await import("@/lib/logger");
  if (process.env.NODE_ENV === "production") {
    const { guardConsole } = await import("@/server/monitoring/safe-console");
    guardConsole();
  }
  try {
    const { runMigrations } = await import("@/db/migrate");
    await runMigrations();
    const { startWorkers } = await import("@/server/jobs/worker");
    await startWorkers();
  } catch (error) {
    logger.fatal({ err: error }, "Startup failed");
    // Waited for: the process is about to exit, and this is the report that matters most.
    const { reportError } = await import("@/server/monitoring/error-reporting");
    await reportError(error, { source: "server", route: "startup", level: "fatal" });
    throw error;
  }
}

/**
 * Logs every server error with its route and forwards it to error reporting when configured.
 * Only the route pattern (`/r/[credential]`) is ever written down, never the real path: a
 * guest's link is a credential, and an invite's address is the invitation.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logger } = await import("@/lib/logger");
  const { reportError } = await import("@/server/monitoring/error-reporting");
  const record = () => {
    const { routePath: route } = context;
    const { method } = request;
    logger.error({ err: error, method, route }, "Request error");
    return reportError(error, { source: "server", route, method });
  };
  await (outsideRequest ? outsideRequest(record) : record());
};
