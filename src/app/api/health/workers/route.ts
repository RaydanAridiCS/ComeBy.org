import { connection, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { checkWorkerHealth } from "@/server/jobs/health";

/**
 * For the uptime monitor: are the background workers running, and did the 15-minute sweep finish
 * recently? Red (503) means emails, reminders and the nightly purge may not be going out.
 * Docker's HEALTHCHECK keeps using `/api/health`, so a slow sweep never restarts the container.
 */
export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    const health = await checkWorkerHealth(new Date());
    const { ok, ...details } = health;
    return NextResponse.json(
      { status: ok ? "ok" : "error", ...details },
      { status: ok ? 200 : 503, headers },
    );
  } catch (error) {
    logger.error({ err: error }, "Worker health check failed");
    return NextResponse.json(
      { status: "error", problem: "check_failed" },
      { status: 503, headers },
    );
  }
}
