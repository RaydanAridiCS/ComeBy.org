import "server-only";

import pino from "pino";
import { env } from "@/env";
import { safeError } from "./safe-error";

/**
 * Structured server logger. Logs one JSON object per line in every environment
 * (easy to ship to any log tool). Never log guests' phone numbers or emails.
 */
export const logger = pino({
  // Builds and tests that skip env validation get no defaults, hence the fallback.
  level: env.LOG_LEVEL ?? "info",
  base: { app: "comeby" },
  // Query parameters, addresses and tokens hide inside error messages; see safe-error.ts.
  serializers: { err: safeError },
  redact: {
    paths: ["*.email", "*.phone", "*.password", "*.token", "email", "phone", "password", "token"],
    censor: "[redacted]",
  },
});
