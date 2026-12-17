import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { routePattern } from "@/lib/route-pattern";
import { reportError } from "@/server/monitoring/error-reporting";
import { repositories } from "@/server/repositories";
import { networkFingerprint } from "@/server/security/request-info";
import { HOUR_MS } from "@/server/services/deps";

const MAX_BODY_BYTES = 10_000;
const REPORTS_PER_NETWORK_PER_HOUR = 20;

const bodySchema = z.object({
  name: z.string().max(100),
  message: z.string().max(1000),
  stack: z.string().max(6000).optional(),
  digest: z.string().max(100).optional(),
  reference: z
    .string()
    .regex(/^[A-Za-z0-9@_]{4,100}$/)
    .optional(),
  route: z.string().max(300).optional(),
});

/** Receives browser errors, logs them and forwards them to error reporting. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const hits = await repositories.rateLimits.hit(
    `client-error:${await networkFingerprint()}`,
    HOUR_MS,
    new Date(),
  );
  if (hits > REPORTS_PER_NETWORK_PER_HOUR) return new NextResponse(null, { status: 429 });

  const { name, message, stack, digest, reference, route } = parsed.data;
  // The address is only ever turned into a pattern here: `/lina-turns-30` becomes `/[slug]`.
  const pattern = route?.startsWith("/") ? routePattern(route) : undefined;
  const err = { name, message, stack };
  logger.warn({ err, route: pattern, digest, reference }, "Browser error");
  await reportError(err, { source: "client", route: pattern, digest, reference });
  return new NextResponse(null, { status: 204 });
}
