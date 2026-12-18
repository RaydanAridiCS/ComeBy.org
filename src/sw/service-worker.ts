/// <reference lib="webworker" />

/*
 * Comeby service worker, registered only for signed-in hosts (from the dashboard layout).
 * It shows push notifications for new responses and opens the right page when one is
 * tapped, and it shows the offline page when a page can't load. It caches nothing: see
 * `fetch-rules.ts` and ADR 0019. Built to /public/sw.js by `pnpm run build:sw`.
 */

import { isOfflineFallbackCandidate, isOwnCache } from "./fetch-rules";
import { offlinePageHtml } from "./offline-page";

declare const self: ServiceWorkerGlobalScope;

type PushPayload = { title: string; body: string; url: string; tag?: string };

function isPushPayload(value: unknown): value is PushPayload {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.title === "string" &&
    typeof candidate.body === "string" &&
    typeof candidate.url === "string"
  );
}

// A new version takes over at once. It holds no cached pages or assets, so an open tab
// can't end up mixing an old version's files with a new deploy's.
self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter(isOwnCache).map((name) => caches.delete(name)));
      // Lets the page request start while the worker wakes up, so pages load no slower.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

/** The offline page as a response. Never stored anywhere. */
function offlineResponse(url: string): Response {
  return new Response(offlinePageHtml(url), {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    },
  });
}

// Network first, and network only: the worker answers a page navigation itself only when
// the network can't, and then only with the offline page.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!isOfflineFallbackCandidate(request, self.location.origin)) return;
  event.respondWith(
    (async () => {
      try {
        const preloaded = (await event.preloadResponse) as Response | undefined;
        return preloaded ?? (await fetch(request));
      } catch {
        return offlineResponse(request.url);
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  let payload: unknown;
  try {
    payload = event.data?.json();
  } catch {
    return;
  }
  if (!isPushPayload(payload)) return;
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.png",
      badge: "/badge-72.png",
      tag: payload.tag,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data as { url?: unknown } | undefined;
  const path = typeof data?.url === "string" && data.url.startsWith("/") ? data.url : "/dashboard";
  // "//elsewhere.example" also starts with "/": only ever open a page of this site.
  const resolved = new URL(path, self.location.origin);
  const target =
    resolved.origin === self.location.origin
      ? resolved.href
      : new URL("/dashboard", self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.navigate(target);
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
