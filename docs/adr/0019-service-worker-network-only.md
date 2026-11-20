# 0019: Service worker: network only, one offline page, hosts only

**Status:** accepted · 2026-11-20

## Context
Hosts can add Comeby to their home screen (on iPhone that is what makes push work). An installed app that shows the browser's "no internet" page feels broken, so the service worker should show something better when there is no connection. But the app is about people's guest lists: a cached page could show a host yesterday's responses, show one person's data to another on a shared device, or keep a deleted guest's details after the 90-day purge. And until now the worker was only registered when a host turned on push, and invites are opened by guests who should never get one.

## Decision
- **Registered for signed-in hosts only**, by `ServiceWorkerRegistrar` in the dashboard layout, with scope `/` (the same registration push uses). Nothing on an invite, the landing page or the sign-in pages registers it.
- **Network only.** The worker answers nothing itself except a failed page navigation: a same-origin `GET` with `mode: "navigate"`, not under `/api/` (`isOfflineFallbackCandidate` in `src/sw/fetch-rules.ts`). For those it uses the navigation preload or the network, and only if that throws does it return the offline page. Assets, data requests, non-GET requests, API routes and other sites never reach a handler.
- **No cache at all.** The offline page is a string built into `sw.js` (`src/sw/offline-page.ts`): inline styles, the mark as inline SVG, no scripts or fonts, its words taken from the `offline` namespace of the message catalogue at build time. It is returned with `Cache-Control: no-store`, status 503 and a strict Content-Security-Policy. On activate the worker deletes any cache whose name starts with `comeby-`, so if a future version ever adds one, it can't outlive a deploy unnoticed.
- **Updates take over at once** (`skipWaiting` and `clients.claim`). Because nothing is cached, an open tab can't run old and new files side by side: every page and asset still comes from the server, and a new worker only changes what the offline page says.

## Consequences
- With no connection a host sees the offline page instead of their events. Reading events offline would need a cache of personal data, which this decision rules out; it would need its own ADR.
- A host's own browser shows the offline page for their invites too (the scope is `/`); guests' browsers never do.
- Client-side navigations inside the app fetch data, not pages, so offline they fail the way any fetch does; the next full page load shows the offline page.
- The worker stays small (about 5 KB) and has nothing to invalidate.
