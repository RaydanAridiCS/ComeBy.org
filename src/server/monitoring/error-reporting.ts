import "server-only";

import { randomUUID } from "node:crypto";
import { env } from "@/env";
import { logger } from "@/lib/logger";
import { type SafeError, safeError, scrubText } from "@/lib/safe-error";

/*
 * Error reporting for any Sentry-compatible server: Sentry itself or self-hosted
 * GlitchTip. It posts one "envelope" over HTTP, so there is no SDK to install.
 * Reporting is off unless `ERROR_REPORTING_DSN` is set.
 *
 * Privacy: events carry only the scrubbed error (src/lib/safe-error.ts), the route pattern
 * and a few tags. Never request bodies, headers, cookies, query strings or user data.
 */

export type ErrorSource = "server" | "client" | "job" | "csp";

export type ErrorContext = {
  source: ErrorSource;
  /** Route pattern such as `/[slug]`, never a real URL (links like `/r/<secret>` are credentials). */
  route?: string;
  method?: string;
  /** Job name for failed background jobs. */
  job?: string;
  /** Server action name, such as `submitRsvp`. */
  action?: string;
  /** Next.js error digest, to match a client report with the server log. */
  digest?: string;
  /** The code shown to the person who hit the error (src/lib/reference.ts). */
  reference?: string;
  level?: "fatal" | "error" | "warning";
};

export type Dsn = { endpoint: string; publicKey: string };

/** Parses `https://<publicKey>@host/<projectId>` into the envelope endpoint and key. */
export function parseDsn(dsn: string): Dsn | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.split("/").filter(Boolean).pop();
    if (!url.username || !projectId) return null;
    const prefix = url.pathname.split("/").filter(Boolean).slice(0, -1).join("/");
    const base = `${url.protocol}//${url.host}${prefix ? `/${prefix}` : ""}`;
    return { endpoint: `${base}/api/${projectId}/envelope/`, publicKey: url.username };
  } catch {
    return null;
  }
}

type StackFrame = { filename: string; function: string; lineno?: number; colno?: number };

/**
 * Turns a stack trace into the frame list Sentry-style servers expect (oldest first).
 * Reads V8's format (Chrome, Node) and the `name@url:line:column` one of Safari and Firefox.
 */
export function parseStack(stack: string | undefined): StackFrame[] {
  if (!stack) return [];
  const frames: StackFrame[] = [];
  for (const line of stack.split("\n")) {
    const match =
      line.match(/^\s*at\s+(?:(.*?)\s+\()?(.*?):(\d+):(\d+)\)?$/) ??
      line.match(/^\s*([^@\s]*)@(.+?):(\d+):(\d+)$/);
    if (!match) continue;
    frames.push({
      function: match[1] || "<anonymous>",
      filename: scrubText(match[2] ?? ""),
      lineno: Number(match[3]),
      colno: Number(match[4]),
    });
  }
  return frames.reverse();
}

/**
 * What makes two reports the same bug: the kind of error, what it says with the varying
 * parts (numbers, quoted values) taken out, and where it happened. Built file names are left
 * out on purpose: they change with every deploy, which would reopen every known issue.
 */
function fingerprint(error: SafeError, context: ErrorContext): string[] {
  const template = error.message
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "…")
    .replace(/\d+/g, "N")
    .slice(0, 160);
  const cause = error.cause ? (error.cause.code ?? error.cause.type) : "";
  return [
    error.type,
    template,
    cause,
    context.action ?? context.job ?? context.route ?? context.source,
  ];
}

/** Builds the JSON event. Pure, so it can be unit-tested. */
export function buildEvent(
  error: unknown,
  context: ErrorContext,
  meta: { environment: string; now: Date; release?: string; eventId?: string },
) {
  const safe = safeError(error);
  const chain: SafeError[] = [];
  for (let link: SafeError | undefined = safe; link; link = link.cause) chain.push(link);
  const digest = context.digest ?? safe.digest;
  return {
    event_id: (meta.eventId ?? randomUUID()).replaceAll("-", ""),
    timestamp: meta.now.toISOString(),
    platform: context.source === "client" || context.source === "csp" ? "javascript" : "node",
    level: context.level ?? "error",
    logger: `comeby.${context.source}`,
    environment: meta.environment,
    ...(meta.release ? { release: meta.release } : {}),
    server_name: "comeby",
    transaction: context.route ?? context.action ?? context.job,
    exception: {
      // Causes come first; the last entry is the error that was thrown.
      values: chain.reverse().map((link) => ({
        type: link.type,
        value: link.code ? `${link.message} (${link.code})` : link.message,
        stacktrace: { frames: parseStack(link.stack) },
      })),
    },
    tags: {
      source: context.source,
      ...(context.method ? { method: context.method } : {}),
      ...(context.job ? { job: context.job } : {}),
      ...(context.action ? { action: context.action } : {}),
      ...(digest ? { digest } : {}),
      ...(context.reference ? { reference: context.reference } : {}),
    },
    fingerprint: fingerprint(safe, context),
  };
}

/** One event in the envelope format: three lines of JSON (envelope, item header, event). */
export function buildEnvelope(event: { event_id: string }, sentAt: Date): string {
  const payload = JSON.stringify(event);
  return [
    JSON.stringify({ event_id: event.event_id, sent_at: sentAt.toISOString() }),
    JSON.stringify({ type: "event", content_type: "application/json" }),
    payload,
    "",
  ].join("\n");
}

/** Allows at most `MAX_PER_MINUTE` outgoing reports so an error loop can't flood the server. */
const MAX_PER_MINUTE = 30;
let windowStart = 0;
let sentInWindow = 0;

function allowSend(nowMs: number): boolean {
  if (nowMs - windowStart > 60_000) {
    windowStart = nowMs;
    sentInWindow = 0;
  }
  sentInWindow += 1;
  return sentInWindow <= MAX_PER_MINUTE;
}

export function isErrorReportingEnabled(): boolean {
  return Boolean(env.ERROR_REPORTING_DSN && parseDsn(env.ERROR_REPORTING_DSN));
}

/** Sends one error to the configured server. Never throws and never blocks the caller. */
export async function reportError(error: unknown, context: ErrorContext): Promise<void> {
  if (!env.ERROR_REPORTING_DSN) return;
  const dsn = parseDsn(env.ERROR_REPORTING_DSN);
  if (!dsn) return;
  const now = new Date();
  if (!allowSend(now.getTime())) return;
  try {
    const event = buildEvent(error, context, {
      environment: env.NODE_ENV,
      release: env.SOURCE_COMMIT,
      now,
    });
    const response = await fetch(dsn.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_client=comeby/1.0, sentry_key=${dsn.publicKey}`,
      },
      body: buildEnvelope(event, now),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) logger.warn({ status: response.status }, "Error report was rejected");
  } catch (reportingError) {
    logger.warn({ err: reportingError }, "Could not send error report");
  }
}
