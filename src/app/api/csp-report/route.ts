import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { parseCspReports } from "@/server/monitoring/csp-reports";
import { reportError } from "@/server/monitoring/error-reporting";
import { repositories } from "@/server/repositories";
import { readBodyCapped } from "@/server/security/request-body";
import { networkFingerprint } from "@/server/security/request-info";
import { HOUR_MS } from "@/server/services/deps";

const MAX_BODY_BYTES = 20_000;
const REPORTS_PER_NETWORK_PER_HOUR = 20;

/**
 * Receives what browsers blocked because of the Content-Security-Policy. It shows up our own
 * mistakes, such as an image bucket that was never added to the policy.
 */
export async function POST(request: Request) {
  const raw = await readBodyCapped(request, MAX_BODY_BYTES);
  if (raw === null) return new NextResponse(null, { status: 413 });

  const violations = parseCspReports(raw);
  if (violations.length === 0) return new NextResponse(null, { status: 204 });

  const hits = await repositories.rateLimits.hit(
    `csp-report:${await networkFingerprint()}`,
    HOUR_MS,
    new Date(),
  );
  if (hits > REPORTS_PER_NETWORK_PER_HOUR) return new NextResponse(null, { status: 429 });

  for (const { directive, blocked, route } of violations) {
    logger.warn({ directive, blocked, route }, "Blocked by the Content-Security-Policy");
    await reportError(
      { name: "CspViolation", message: `${directive} blocked ${blocked}` },
      { source: "csp", route, level: "warning" },
    );
  }
  return new NextResponse(null, { status: 204 });
}
