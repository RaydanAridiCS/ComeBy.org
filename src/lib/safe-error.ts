import { routePattern } from "./route-pattern";

/*
 * Errors carry more than they seem to. Drizzle puts every query parameter in the message, so
 * one failed insert would write a guest's name, email and note to the log. Fetch errors carry
 * the address they failed on. Everything that is logged or reported goes through here first.
 */

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/g;
const SECRET_PATTERN = /\b[A-Za-z0-9_-]{32,}\b/g;
const URL_PATTERN = /\bhttps?:\/\/[^\s"'<>)\]]+/gi;
const CREDENTIAL_PATH_PATTERN = /\/r\/[A-Za-z0-9._~-]{8,}/g;

const APP_ORIGIN = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL ?? "").origin;
  } catch {
    return null;
  }
})();

/**
 * Keeps where a URL points, without the parts that identify an invite, a guest or a query.
 * Of somebody else's address only the site is kept: a meeting link is private too.
 */
function safeUrl(raw: string): string {
  // A stack frame's URL ends in `:line:column`.
  const position = raw.match(/(?::\d+){1,2}$/)?.[0] ?? "";
  try {
    const url = new URL(raw.slice(0, raw.length - position.length));
    if (url.origin !== APP_ORIGIN)
      return `${url.origin}${url.pathname === "/" ? "" : "/…"}${position}`;
    return `${url.origin}${routePattern(url.pathname)}${position}`;
  } catch {
    return "[url]";
  }
}

/** Removes emails, phone numbers, invite links and long token-like strings from free text. */
export function scrubText(text: string): string {
  return text
    .replace(URL_PATTERN, safeUrl)
    .replace(CREDENTIAL_PATH_PATTERN, "/r/[credential]")
    .replace(EMAIL_PATTERN, "[email]")
    .replace(SECRET_PATTERN, "[token]")
    .replace(PHONE_PATTERN, "[phone]")
    .slice(0, 2000);
}

/** The part of an error message that is ours: Drizzle appends the query's parameters. */
function withoutParameters(message: string): string {
  const start = message.indexOf("\nparams: ");
  return start === -1 ? message : message.slice(0, start);
}

/** Details that are safe by nature: codes and names from the code or the database schema. */
const SAFE_DETAILS = ["code", "digest", "severity", "constraint_name", "table_name"] as const;

/**
 * The kind of error. Class names are shortened in a production build, so the two kinds that
 * matter most here, a failed query and what Postgres said about it, are recognised by shape.
 */
function typeOf(source: Record<string, unknown>, message: string): string {
  if (message.startsWith("Failed query:")) return "FailedQuery";
  if (typeof source.severity === "string" && typeof source.code === "string") {
    return "PostgresError";
  }
  return scrubText(typeof source.name === "string" && source.name ? source.name : "Error");
}

export type SafeError = {
  type: string;
  message: string;
  stack?: string;
  cause?: SafeError;
} & Partial<Record<(typeof SAFE_DETAILS)[number], string>>;

/** An error reduced to what may be written down. Also accepts browser errors sent as JSON. */
export function safeError(error: unknown, depth = 0): SafeError {
  if (typeof error !== "object" || error === null || !("message" in error)) {
    return {
      type: "NonError",
      message: typeof error === "string" ? scrubText(error) : "Non-error value thrown",
    };
  }
  const source = error as Record<string, unknown>;
  const raw = String(source.message ?? "");
  const message = scrubText(withoutParameters(raw));
  const safe: SafeError = {
    type: typeOf(source, message),
    message,
  };
  if (typeof source.stack === "string") {
    // A stack starts with the message. Keep only the frames, and scrub their addresses.
    const frames = source.stack
      .split("\n")
      .filter((line) => /^\s*at\s|@.*:\d+:\d+$/.test(line))
      .map((line) => line.replace(URL_PATTERN, safeUrl));
    safe.stack = [`${safe.type}: ${message}`, ...frames].join("\n");
  }
  for (const key of SAFE_DETAILS) {
    const detail = source[key];
    // Not scrubbed, or a digest (ten digits) would be taken for a phone number.
    if (typeof detail === "string" && /^[\w@.:-]{1,80}$/.test(detail)) safe[key] = detail;
  }
  if (source.cause && depth < 3) safe.cause = safeError(source.cause, depth + 1);
  return safe;
}
