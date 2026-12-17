import { createReference } from "./reference";

/** Enough to see a pattern, few enough that a broken page can't flood anything. */
const MAX_REPORTS_PER_PAGE_LOAD = 5;

const EXTENSION_URL = /\b(chrome|moz|safari|safari-web|ms-browser)-extension:\/\//;
/** Not bugs: lost connections, requests dropped by leaving a page, and browser housekeeping. */
const NOISE =
  /^(Script error\.?|ResizeObserver loop.*|Failed to fetch|Load failed|NetworkError.*|network error|The network connection was lost\.?|cancelled|The operation was aborted.*|signal is aborted.*)$/i;

/** The request never reached the server, or its answer never came back. */
export function isConnectionError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const { name, message } = describe(error);
  return name === "TypeError" && NOISE.test(message);
}

let sent = 0;
const references = new Map<string, string>();

type Details = { name: string; message: string; stack?: string; digest?: string };

function describe(error: unknown): Details {
  if (typeof error === "object" && error !== null && "message" in error) {
    const { name, message, stack, digest } = error as Record<string, unknown>;
    return {
      name: typeof name === "string" && name ? name : "Error",
      message: String(message ?? ""),
      ...(typeof stack === "string" ? { stack } : {}),
      ...(typeof digest === "string" ? { digest } : {}),
    };
  }
  return {
    name: "NonError",
    message: typeof error === "string" ? error : "Non-error value thrown",
  };
}

/** A script the open page needs is gone, because a newer version was deployed meanwhile. */
export function isStaleVersionError(error: unknown): boolean {
  const { name, message } = describe(error);
  return (
    name === "ChunkLoadError" ||
    /Failed to load chunk|Loading chunk .* failed|error loading dynamically imported module|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
      message,
    )
  );
}

/**
 * Sends a browser-side error to our own `/api/client-error` route, which scrubs it, logs it and
 * forwards it to the error-reporting server (if any). It never throws, sends each error once,
 * and sends only the error text, its digest and the page it happened on; the server turns that
 * page into a route pattern before writing anything down.
 *
 * Returns the code to show the person: the digest of an error that happened on the server
 * (it is in the server's log), otherwise a new one.
 */
export function reportClientError(error: unknown): string {
  const details = describe(error);
  const key = `${details.name}:${details.message}:${details.digest ?? ""}`;
  const known = references.get(key);
  if (known) return known;
  const reference = details.digest ?? createReference();
  references.set(key, reference);

  const ignored =
    // A digest means the server has already logged and reported it.
    Boolean(details.digest) ||
    NOISE.test(details.message) ||
    details.name === "AbortError" ||
    EXTENSION_URL.test(details.stack ?? "");
  if (ignored || sent >= MAX_REPORTS_PER_PAGE_LOAD) return reference;
  sent += 1;

  try {
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: details.name.slice(0, 100),
        message: details.message.slice(0, 1000),
        stack: details.stack?.slice(0, 6000),
        digest: details.digest?.slice(0, 100),
        reference,
        route: window.location.pathname.slice(0, 300),
      }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Reporting must never cause a second error.
  }
  return reference;
}
