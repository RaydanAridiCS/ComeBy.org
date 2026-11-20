/*
 * Which requests the service worker touches. Pure, so it is unit-tested
 * (tests/unit/service-worker.test.ts) outside the worker.
 *
 * The rule (ADR 0019): the network answers everything. The worker only steps in when a
 * page navigation fails, and then shows the offline page. It never caches or serves a
 * stored copy of a page, an API response or anything personal.
 */

export type RequestLike = { method: string; mode: string; url: string };

/** Whether a failed `request` should get the offline page instead of the browser's error. */
export function isOfflineFallbackCandidate(request: RequestLike, origin: string): boolean {
  if (request.method !== "GET" || request.mode !== "navigate") return false;
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }
  if (url.origin !== origin) return false;
  // Route handlers (exports, the calendar file, the QR image) are downloads, not pages.
  if (url.pathname.startsWith("/api/")) return false;
  return true;
}

/**
 * The worker keeps no cache: the offline page is built into it. Any cache a past or future
 * version made under this prefix is deleted on activate, so nothing stored can outlive a deploy.
 */
export const CACHE_PREFIX = "comeby-";

export function isOwnCache(name: string): boolean {
  return name.startsWith(CACHE_PREFIX);
}
