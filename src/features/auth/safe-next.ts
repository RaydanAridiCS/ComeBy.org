const ORIGIN = "http://comeby.invalid";

/**
 * Only allow in-app paths after sign-in, never another site (open-redirect protection).
 * Browsers drop tabs and newlines from addresses and read a backslash as a slash, so
 * "/\t/evil.example" would become "//evil.example": refuse both, then make sure the path
 * still resolves on our own origin.
 */
export function safeNext(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || !value.startsWith("/") || value.includes("\\")) return fallback;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this refuses.
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    if (new URL(value, ORIGIN).origin !== ORIGIN) return fallback;
  } catch {
    return fallback;
  }
  return value;
}

/**
 * Where a brand-new account goes when nothing else was asked for. The route sends a host with
 * no events to the new-event form and everyone else to their events
 * (`src/app/dashboard/start/route.ts`).
 */
export const FIRST_RUN_PATH = "/dashboard/start";

/** Where to go after confirming a new account: the page that was asked for, or the first run. */
export function firstRunNext(value: string | null | undefined): string {
  return safeNext(value, FIRST_RUN_PATH);
}
