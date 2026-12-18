# Coverage ledger, 2026-12-18

Every item from the inventory, what was checked and the result. Three reviewers covered one area each; the lead reviewer re-read every fix and re-ran the inventory. Rows about an issue that is still open say only that: the details are in the private report.

## Lead reviewer: re-reading the fixes (pass D) and the completeness check (pass E)

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| Inventory: pages and layouts | count | `src/app/**/page.tsx`, `layout.tsx` | `find`: 22 pages, 4 layouts; all in the auth ledger | OK |
| Inventory: route handlers | count | `src/app/**/route.ts(x)` | `find`: 19; all in the auth and input ledgers | OK |
| Inventory: server actions | count | `src/features/*/actions.ts` | `grep "^export async function"`: 33 in 6 files; all in the auth ledger | OK |
| Inventory: middleware or proxy | count | `src/proxy.ts`, `src/middleware.ts` | none exist; every check is in the page, action or handler | N/A: no middleware |
| Inventory: raw HTML sinks | count | `dangerouslySetInnerHTML` | 2 (colour-mode script, JSON-LD); no `innerHTML`, `eval`, `new Function`, `child_process` | OK |
| Inventory: environment reads | count | `process.env` | `src/env.ts`, `src/instrumentation.ts`, `src/lib/safe-error.ts`, the email adapter, `next.config.ts`; client values only `NEXT_PUBLIC_*` (6) | OK |
| Inventory: outbound calls | count | `fetch(` and SDKs | Turnstile, error reporting, web push, email providers; the rest are same-origin | OK |
| Capped body reader | re-read | `src/server/security/request-body.ts` | declared length, streamed length, byte count, cancel on overflow, UTF-8 decode identical to `request.text()` | OK |
| Webhook after the change | re-read | `src/app/api/email/webhook/[provider]/route.ts` | signature still checked on the exact body text; 413 before secret check | OK |
| RSVP network limit and email cap | re-read | `src/server/services/rsvp.service.ts`, `src/features/rsvp/actions.ts` | counters only touched when an email would be sent; device limit unchanged | OK |
| Auth config | re-read | `src/server/auth/auth.ts` | reset revokes sessions; linking without trusted providers; name/image hook runs before the sign-up limit | OK |
| Route handlers on `getCurrentUser` | re-read | 5 handlers | 401 or `/login` when null; no other behaviour change | OK |
| Push endpoint rule | re-read | `src/lib/push-endpoint.ts` | suffix match on dot boundary, https, default port, no credentials | OK |
| Cover image check | re-read | `src/server/services/image.service.ts` | format read from bytes before decoding; limit counted before processing | OK |
| Preview image cache | re-read | `src/app/[slug]/preview.png/route.tsx` | plain card keyed by theme only; failed render not cached | OK |
| Secret check at start-up | re-read | `src/env.ts` | production run only; build and development unaffected | OK |
| Compose and CI | re-read | `docker-compose*.yml`, `.github/workflows/ci.yml` | loopback ports; read-only token; no credential persisted; curl wait | OK |
| Secrets in the change | scan | working tree | gitleaks over `src`, `tests`, `docs`, `public`, `.github`; grep of the diff for key patterns | OK |


## Authentication and authorization

Paths are relative to the repo root. "Origin check" = Next.js server-action Origin/Host check (no `serverActions.allowedOrigins` set in next.config.ts).

### Server actions (33)

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| restoreEventAction | server action | src/features/admin/actions.ts:27 | requireAdmin (session + verified email in ADMIN_EMAILS, notFound otherwise; runAction rethrows via unstable_rethrow); z.uuid; adminService.restore audits | OK |
| deleteEventAsAdminAction | server action | src/features/admin/actions.ts:37 | requireAdmin; z.uuid; adminService.remove audits then deletes; cover key comes from DB | OK |
| suspendHostAction | server action | src/features/admin/actions.ts:52 | requireAdmin; z.uuid; service refuses self and any ADMIN_EMAILS host; repo sets suspendedAt and deletes sessions | OK |
| liftSuspensionAction | server action | src/features/admin/actions.ts:61 | requireAdmin; z.string 1..64; service looks up host | OK |
| restoreCommentAction | server action | src/features/admin/actions.ts:70 | requireAdmin; z.uuid; audit | OK |
| deleteCommentAsAdminAction | server action | src/features/admin/actions.ts:80 | requireAdmin; z.uuid; audit | OK |
| postCommentAction | server action | src/features/comments/actions.ts:14 | postCommentSchema (uuid, trimmed body, max); per-event cookie credential; guestByCredential (eventId match + sha256 + timingSafeEqual); wall open check; rate limit | OK |
| deleteMyCommentAction | server action | src/features/comments/actions.ts:25 | commentTargetSchema; credential verified; comment.rsvpId === me.id | OK |
| reportCommentAction | server action | src/features/comments/actions.ts:36 | public by design; z.uuid; per-network rate limit; one report per network | OK |
| postHostCommentAction | server action | src/features/comments/actions.ts:47 | requireUser; schema; hostEvent() hostId === user.id | OK |
| setCommentHiddenAction | server action | src/features/comments/actions.ts:58 | requireUser; hideCommentSchema (z.boolean); hostEvent ownership; comment.eventId === event.id; can't un-hide report-hidden | OK |
| deleteCommentAction | server action | src/features/comments/actions.ts:69 | requireUser; schema; hostEvent ownership; commentOf event match | OK |
| createEventAction | server action | src/features/events/actions.ts:26 | requireUser; eventFormSchema; quotas; assertNotSuspended in tx; hostId from session | OK |
| updateEventAction | server action | src/features/events/actions.ts:36 | requireUser; updateEventSchema (uuid); getOwned before and inside service | OK |
| cancelEventAction | server action | src/features/events/actions.ts:54 | requireUser; cancelEventSchema; getOwned | OK |
| setRsvpClosedAction | server action | src/features/events/actions.ts:64 | requireUser; z.uuid on id; getOwned; `closed` not validated | Fixed: SEC-019 |
| nudgeGuestsAction | server action | src/features/events/actions.ts:73 | requireUser; nudgeSchema; getOwned; one-nudge claim | OK |
| dismissFirstEventTipAction | server action | src/features/events/actions.ts:86 | requireUser; sets httpOnly/Lax/Secure cookie path /dashboard | OK |
| duplicateEventAction | server action | src/features/events/actions.ts:100 | requireUser; z.uuid; getOwned; quotas; assertNotSuspended | OK |
| deleteEventAction | server action | src/features/events/actions.ts:109 | requireUser; z.uuid; getOwned (twice) | OK |
| uploadCoverAction | server action | src/features/events/actions.ts:124 | requireUser; z.uuid; File check; getOwned before processing; sharp re-encode; server-made key | OK |
| removeCoverAction | server action | src/features/events/actions.ts:145 | requireUser; z.uuid; getOwned | OK |
| removeRsvpAction | server action | src/features/events/actions.ts:160 | requireUser; z.uuid x2; removeByHost hostId check + rsvp.eventId match | OK |
| promoteGuestAction | server action | src/features/events/actions.ts:171 | requireUser; z.uuid x2; hostId check under row lock; promoteByHand checks guest.eventId | OK |
| submitRsvpAction | server action | src/features/rsvp/actions.ts:25 | public by design; submitRsvpSchema; Turnstile; credential verified before update; new 24-byte token, only sha256 stored | OK |
| deleteMyResponseAction | server action | src/features/rsvp/actions.ts:73 | z.uuid; credential verified for this event; per-response rate limit | OK |
| reportEventAction | server action | src/features/rsvp/actions.ts:90 | public by design; reportSchema; per-network limit | OK |
| updateSettingsAction | server action | src/features/settings/actions.ts:23 | requireUser; settingsSchema; keyed by user.id | OK |
| savePushSubscriptionAction | server action | src/features/settings/actions.ts:32 | requireUser; schema; upsert on endpoint reassigns any existing row to caller | Fixed: SEC-006 |
| removePushSubscriptionAction | server action | src/features/settings/actions.ts:47 | requireUser; z.url; delete by endpoint with no userId filter | Fixed: SEC-006 |
| revokeSessionAction | server action | src/features/settings/actions.ts:59 | requireUser; id from caller's own listSessions; Better Auth revoke-session also checks userId | OK |
| revokeOtherSessionsAction | server action | src/features/settings/actions.ts:73 | requireUser; Better Auth sensitive session | OK |
| unsubscribeAction | server action | src/features/unsubscribe/actions.ts:12 | z.string max 600; HMAC token verified (hex check + timingSafeEqual) | OK |

### Route handlers (19)

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| GET /[slug]/calendar.ics | route handler | src/app/[slug]/calendar.ics/route.ts:8 | public by design; hidden/suspended -> 404; no guest data | OK |
| GET /[slug]/preview.png | route handler | src/app/[slug]/preview.png/route.tsx:32 | public by design; hidden -> generic card; title/host name/place only | OK |
| GET /[slug]/qr | route handler | src/app/[slug]/qr/route.ts:8 | public by design; hidden -> 404 | OK |
| GET /api/account/export | route handler | src/app/api/account/export/route.ts:8 | session (auth.api.getSession, no suspendedAt check); data keyed by session user; 5/day; no-store | Fixed: SEC-020 |
| GET,POST /api/auth/[...all] | route handler | src/app/api/auth/[...all]/route.ts:4 | Better Auth: origin/CSRF middleware on POST, callbackURL validation, rate limits, input:false on suspendedAt | OK (flows below) |
| POST /api/client-error | route handler | src/app/api/client-error/route.ts:26 | unauthenticated by design; size cap; Zod; per-network limit; no cookie state | N/A: no auth, no user data |
| POST /api/csp-report | route handler | src/app/api/csp-report/route.ts:16 | unauthenticated by design; size cap; per-network limit | N/A: no auth, no user data |
| POST /api/email/webhook/[provider] | route handler | src/app/api/email/webhook/[provider]/route.ts:22 | Svix HMAC + 5 min tolerance + timingSafeEqual; generic: bearer timingSafeEqual; 404 when unset; size cap | OK |
| GET /api/events/[id]/export | route handler | src/app/api/events/[id]/export/route.ts:18 | session; z.uuid; dashboardData hostId check; CSV formula guard; slugified filename | OK (suspension note in F8) |
| GET /api/events/[id]/live | route handler | src/app/api/events/[id]/live/route.ts:10 | session; z.uuid; dashboardData hostId check; no-store | OK (suspension note in F8) |
| GET /api/events/[id]/stream | route handler | src/app/api/events/[id]/stream/route.ts:28 | session; z.uuid; getOwned; per-user stream cap; 4 min lifetime re-auth | OK (suspension note in F8) |
| GET /api/health | route handler | src/app/api/health/route.ts:6 | public; returns ok/unreachable only | N/A: no auth needed |
| GET /api/health/workers | route handler | src/app/api/health/workers/route.ts:10 | public; worker state + last sweep time only | N/A: no auth needed |
| GET /api/rsvp/export | route handler | src/app/api/rsvp/export/route.ts:12 | z.uuid; per-event credential cookie verified; own response only; rate limit | OK |
| GET,POST /api/unsubscribe | route handler | src/app/api/unsubscribe/route.ts:9 | POST: HMAC token; GET: redirects to confirm page (same origin) | OK |
| GET /dashboard/start | route handler | src/app/dashboard/start/route.ts:10 | session; fixed relative Locations; no `next` param | OK |
| GET /previews/[name] | route handler | src/app/previews/[name]/route.ts:12 | public; allowlisted names | N/A: static marketing images |
| GET /r/[credential] | route handler | src/app/r/[credential]/route.ts:18 | Reviewed; details in the private report | Open: see the private report |
| GET /uploads/[...key] | route handler | src/app/uploads/[...key]/route.ts:8 | local storage only; SAFE_KEY regex; public covers by design | OK |

### Pages and layouts (22 pages, 4 layouts)

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| Root layout | layout | src/app/layout.tsx | no session read | N/A: public shell |
| (auth) layout | layout | src/app/(auth)/layout.tsx:11 | no session read | N/A: public shell |
| dashboard layout | layout | src/app/dashboard/layout.tsx:18 | no gate in layout; every page and UserMenu call requireUser themselves | OK |
| admin layout | layout | src/app/admin/layout.tsx:12 | noindex; no gate; page gates | OK |
| /login | page | src/app/(auth)/login/page.tsx:14 | RedirectIfSignedIn -> safeNext(next) -> redirect | Fixed: SEC-004 |
| /signup | page | src/app/(auth)/signup/page.tsx:15 | RedirectIfSignedIn -> safeNext(next) -> redirect | Fixed: SEC-004 |
| /forgot-password | page | src/app/(auth)/forgot-password/page.tsx:12 | Turnstile header; generic answer from Better Auth | OK |
| /reset-password | page | src/app/(auth)/reset-password/page.tsx:13 | token from query to Better Auth; Referrer-Policy strict-origin-when-cross-origin | OK (session revocation: F1) |
| /[slug] | page | src/app/[slug]/page.tsx:250 | public invite; hidden -> status page; own response only via verified credential | OK |
| /admin | page | src/app/admin/page.tsx:36 | requireAdmin inside Suspense; generateMetadata hides title; 200 + not-found body documented | OK |
| /compare/[app] | page | src/app/compare/[app]/page.tsx | public marketing | N/A: no auth or user data |
| /compare | page | src/app/compare/page.tsx | public marketing | N/A: no auth or user data |
| /dashboard/events/[id]/edit | page | src/app/dashboard/events/[id]/edit/page.tsx:25 | requireUser; z.uuid; getOwned -> notFound; headcount re-checks host | OK |
| /dashboard/events/[id] | page | src/app/dashboard/events/[id]/page.tsx:39 | requireUser; z.uuid; dashboardData hostId check -> notFound; metadata uses getOwned | OK |
| /dashboard/events/new | page | src/app/dashboard/events/new/page.tsx:35 | requireUser | OK |
| /dashboard | page | src/app/dashboard/page.tsx:12 | EventList requireUser; listForHost(user.id) | OK |
| /dashboard/settings | page | src/app/dashboard/settings/page.tsx:76 | requireUser; Better Auth list calls scoped to cookie; tokens not sent to client | OK |
| /faq | page | src/app/faq/page.tsx | public | N/A: no auth or user data |
| /how-it-works | page | src/app/how-it-works/page.tsx | public | N/A: no auth or user data |
| /invites/[occasion] | page | src/app/invites/[occasion]/page.tsx | public | N/A: no auth or user data |
| /invites | page | src/app/invites/page.tsx | public | N/A: no auth or user data |
| / | page | src/app/page.tsx | public; header corner reads session in Suspense | N/A: no user data |
| /privacy | page | src/app/privacy/page.tsx | public | N/A: no auth or user data |
| /r/invalid | page | src/app/r/invalid/page.tsx | static message, same for every failure | OK |
| /terms | page | src/app/terms/page.tsx | public | N/A: no auth or user data |
| /unsubscribe | page | src/app/unsubscribe/page.tsx:18 | verifies token before showing address; action re-verifies | OK |

### Auth flows

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| Password sign-up | flow | src/server/auth/auth.ts:36,135 | Better Auth scrypt hash; 8..128; emailVerified forced false; generic duplicate response (no enumeration); Turnstile; 5/min + 20/day/network | OK |
| Password sign-in | flow | src/server/auth/auth.ts:38,108 | requireEmailVerification; INVALID_EMAIL_OR_PASSWORD generic; EMAIL_NOT_VERIFIED / suspended only after correct password; 10/min/IP; Fetch-Metadata login CSRF guard | OK |
| Password reset | flow | src/server/auth/auth.ts:36-44 | generic answer; 24-char token, 1 h, single use; Turnstile; 3/min; existing sessions NOT revoked | Fixed: SEC-003 |
| Verify email | flow | src/server/auth/auth.ts:45-53 | signed JWT 24 h bound to userId+email; auto sign-in only on first verification; callbackURL validated | OK |
| Google OAuth | flow | src/server/auth/auth.ts:54-65 | Better Auth state + PKCE; fixed redirect URI; requireLocalEmailVerified default true (no pre-hijack); trustedProviders skips Google email_verified | Fixed: SEC-005 |
| Sign-out | flow | src/features/dashboard/components/user-menu-client.tsx:127 | POST /sign-out deletes DB session; origin check | OK |
| Session revoke | flow | src/features/settings/actions.ts:59,73 | own sessions only; DB lookup on every request (no cookie cache) | OK |
| Change password | flow | src/features/settings/components/password-settings.tsx:43 | currentPassword required; revokeOtherSessions default on | OK |
| Change email | flow | src/server/auth/auth.ts:74-79 | current address approves, new address verifies; input:false on suspendedAt; update-user refuses email | OK |
| Delete account | flow | src/features/settings/components/delete-account.tsx:33 | Reviewed; details in the private report | Open: see the private report |
| Session cookie flags | flow | src/server/auth/auth.ts:152 | httpOnly, SameSite=Lax, Secure + __Secure- prefix when APP_URL is https | OK |
| Suspension enforcement | flow | src/server/auth/auth.ts:117-133; src/server/auth/session.ts:22 | sessions deleted; session.create hook refuses; getCurrentUser refuses; route handlers do not check suspendedAt | Fixed: SEC-020 |
| Admin gate | flow | src/server/auth/admin-policy.ts:15-20; src/server/auth/admin.ts:8 | env allowlist, lower-cased, emailVerified required; checked in page and each action; no DB roles; no first-user admin | OK |
| Rate limits / client IP | flow | src/server/security/request-info.ts:12-24; auth.ts:156 | cf-connecting-ip first; spoofable without origin firewall (documented known limit in docs/security.md); Google sign-up skips per-network sign-up cap | OK (documented limit) |
| Post-login redirect (safeNext) | flow | src/features/auth/safe-next.ts:2-7 | rejects //, /\ at start only; control characters pass | Fixed: SEC-004 |
| Guest credential | flow | src/server/services/rsvp.service.ts:70-92; src/features/rsvp/cookies.ts:20-40 | 24 random bytes base64url; sha256 stored; timingSafeEqual; cookie per event httpOnly/Lax/Secure; purge writes "purged" so hash compare fails | OK (fixation: F7) |
| Unsubscribe token | flow | src/server/security/unsubscribe-token.ts:16-31 | HMAC-SHA256 with domain prefix; hex check; timingSafeEqual; no expiry by design | OK |
| Email webhook | flow | src/server/security/webhook-signature.ts:12-46 | Svix v1 HMAC, 5 min window, constant-time; bearer constant-time (length leak only) | OK |
| CSRF: server actions | flow | next.config.ts:66-70 | Next Origin vs Host check; no extra allowedOrigins | OK |
| CSRF: state-changing route handlers | flow | src/app/api/unsubscribe/route.ts:9; src/app/r/[credential]/route.ts:18 | POST handlers use token/signature, not cookies; GET /r sets cookie cross-site | OK (F7 covers /r) |


## Input handling, injection and data exposure

Scope: src/** at HEAD 96db06c. Read-only review; nothing was run. Finding ids: M = Medium, L = Low, I = Info.

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| POST /api/client-error body | route input | src/app/api/client-error/route.ts:27-28 | size cap, read order, Zod, rate-limit order | Fixed: SEC-001 |
| client-error Zod schema | schema | src/app/api/client-error/route.ts:13-23 | string caps, regex on reference, unknown keys | OK |
| client-error rate limit | abuse | src/app/api/client-error/route.ts:39-44 | Reviewed; details in the private report | Open: see the private report |
| client-error log + reportError | logger hotspot | src/app/api/client-error/route.ts:48-51 | route turned into pattern, err through safeError | OK |
| POST /api/csp-report body | route input | src/app/api/csp-report/route.ts:17-18 | size cap, read order | Fixed: SEC-001 |
| CSP report parsing | schema | src/server/monitoring/csp-reports.ts:7-92 | Zod both formats, origin-only blocked URL, directive regex, 5 per request | OK |
| csp-report rate limit | abuse | src/app/api/csp-report/route.ts:23-28 | Reviewed; details in the private report | Open: see the private report |
| POST /api/email/webhook/[provider] body | route input | src/app/api/email/webhook/[provider]/route.ts:27-28 | read before provider/secret check | Fixed: SEC-001 |
| Resend Svix signature | webhook auth | src/server/security/webhook-signature.ts:9-33 | HMAC, constant time, 5 min tolerance | OK (no replay store; replays are idempotent) |
| generic webhook bearer | webhook auth | src/server/security/webhook-signature.ts:36-41 | constant time, length check | OK |
| webhook payload schemas | schema | src/server/adapters/email/webhooks.ts:10-48 | Zod, transient bounce ignored | OK |
| GET /api/unsubscribe redirect | route input | src/app/api/unsubscribe/route.ts:16-19 | redirect base | Fixed: SEC-029 |
| POST /api/unsubscribe | route input | src/app/api/unsubscribe/route.ts:9-14 | HMAC token, 600 char cap | OK |
| unsubscribe token | crypto input | src/server/security/unsubscribe-token.ts:22-32 | length cap, hex regex, constant-time compare | OK |
| unsubscribeAction | action input | src/features/unsubscribe/actions.ts:9-18 | Zod max 600, HMAC | OK |
| /unsubscribe page searchParams | page input | src/app/unsubscribe/page.tsx:20-24 | array handling, verify before render | OK |
| GET /api/events/[id]/live | route input | src/app/api/events/[id]/live/route.ts:10-30 | session, UUID, owner, DTO, no-store | OK |
| GET /api/events/[id]/stream | route input | src/app/api/events/[id]/stream/route.ts:28-116 | session, UUID, owner, per-user cap, lifetime, payload has no data | OK (cap is per process; increment after one microtask) |
| GET /api/events/[id]/export | route input | src/app/api/events/[id]/export/route.ts:18-72 | session, UUID, owner | OK |
| CSV cell encoding | export format | src/app/api/events/[id]/export/route.ts:11-15 | = + - @ TAB CR prefix, quote doubling, BOM | OK |
| CSV header (question labels) | export format | src/app/api/events/[id]/export/route.ts:38 | host text through csvCell | OK |
| GET /api/rsvp/export | route input | src/app/api/rsvp/export/route.ts:12-36 | UUID query, credential cookie, rate limit, own data only | OK |
| GET /api/account/export | route input | src/app/api/account/export/route.ts:8-30 | session, 5/day, no token hashes | OK |
| GET /api/health | route input | src/app/api/health/route.ts:6-13 | no input, error body generic | OK |
| GET /api/health/workers | route input | src/app/api/health/workers/route.ts:10-27 | public output: state + last sweep time only | OK |
| /api/auth/[...all] (Better Auth) | route input | src/app/api/auth/[...all]/route.ts:4; better-auth sign-up.mjs:16-19 | body schema of name/image | Fixed: SEC-010 |
| GET /r/[credential] | route input | src/app/r/[credential]/route.ts:18-40 | decode, parse, findById errors swallowed, hash compare, one invalid answer | OK |
| GET /dashboard/start | route input | src/app/dashboard/start/route.ts:10-21 | fixed relative Locations | OK |
| GET /uploads/[...key] | file route | src/app/uploads/[...key]/route.ts:8-29; src/server/adapters/storage/index.ts:17-21 | SAFE_KEY regex (no dots/traversal), type by extension, nosniff via next.config:25 | OK |
| GET /[slug]/calendar.ics | route input | src/app/[slug]/calendar.ics/route.ts:8-20 | hidden check, filename slugified | OK |
| ICS text escaping | export format | node_modules ics@3.12.1 dist/utils/format-text.js; src/lib/calendar.ts:27-46 | \\ ; , and \r?\n escaped | Fixed: SEC-027 |
| GET /[slug]/qr | route input | src/app/[slug]/qr/route.ts:8-26 | hidden check, slug from DB in filename | OK |
| GET /[slug]/preview.png | route input | src/app/[slug]/preview.png/route.tsx:32-53 | cost per request, caching, auth | Fixed: SEC-009 |
| GET /previews/[name] | route input | src/app/previews/[name]/route.ts:12-20 | static allowlist | OK |
| og-fonts fs reads | file sink | src/themes/og-fonts.ts:6-14 | literal paths only | OK |
| /[slug] invite page params + cookies | page input | src/app/[slug]/page.tsx:250-385 | lower-cased slug to bound query, hidden check, props narrowed | OK |
| getPublicEvent cache for unknown slugs | abuse | src/features/events/queries.ts:14-21 | cache keyed by any slug | N/A: LRU-bounded cache churn only; noted, not a finding |
| /login, /signup ?next | page input | src/features/auth/safe-next.ts:2-7; redirect-if-signed-in.tsx:19-20 | //, /\ rejected; control chars | Fixed: SEC-004 |
| login-form router.replace(next) | redirect sink | src/features/auth/components/login-form.tsx:40,65-67 | Better Auth callbackURL check runs first | OK (Better Auth isSafeRelativeURL rejects control chars, sign-in fails instead) |
| /dashboard/events/[id] params | page input | src/app/dashboard/events/[id]/page.tsx:36-45 | UUID before query, owner | OK |
| /dashboard/events/[id]/edit params | page input | src/app/dashboard/events/[id]/edit/page.tsx:23-29 | UUID, owner | OK |
| /dashboard/events/new ?theme | page input | src/features/events/components/event-form.tsx:191-195 | isThemeId allowlist | OK |
| /compare/[app], /invites/[occasion] | page input | src/app/compare/[app]/page.tsx:48-50; src/app/invites/[occasion]/page.tsx:48-50 | allowlist + notFound | OK |
| createEventAction / updateEventAction | action input | src/features/events/actions.ts:26-52 | session, Zod, explicit column mapping (event.service.ts:26-63) | OK (no mass assignment) |
| cancelEventAction / setRsvpClosed / duplicate / delete / removeRsvp / promote | action input | src/features/events/actions.ts:54-179 | UUIDs, owner checks in services | OK |
| nudgeGuestsAction | action input | src/features/events/actions.ts:73-83; schema.ts:159-175 | 20k cap, per-token regex | Fixed: SEC-011 |
| uploadCoverAction | action input | src/features/events/actions.ts:124-143 | session, owner, File check | Fixed: SEC-008 |
| processCoverImage | file sink | src/server/services/image.service.ts:16-34 | MIME from client, size, pixels, re-encode, random UUID key | Fixed: SEC-008 |
| storage put/delete keys | file sink | src/server/adapters/storage/index.ts:26-29,65-80 | assertSafeKey on every path | OK |
| S3 content type / public URL | file sink | src/server/adapters/storage/index.ts:65-83 | image/webp fixed, random key | OK |
| events schema | schema | src/features/events/schema.ts:37-139 | caps, enums, URL protocol, slug rules | Fixed: SEC-010, SEC-028 |
| customQuestion id used as object key | proto pollution | src/server/services/rsvp.service.ts:43; export/route.ts:49 | __proto__, constructor | Fixed: SEC-028 |
| submitRsvpAction | action input | src/features/rsvp/actions.ts:25-70 | Zod, Turnstile, credential, rate limit, email trigger | Fixed: SEC-002 |
| rsvp schema | schema | src/features/rsvp/schema.ts:13-40 | caps on name/phone/message/answers | Fixed: SEC-010 |
| applyEventRules answers filter | mass assignment | src/server/services/rsvp.service.ts:41-64 | only known question ids kept, choice allowlist, phone validated | OK |
| rsvp DB write | mass assignment | src/server/services/rsvp.service.ts:179-212 | explicit fields | OK |
| deleteMyResponseAction | action input | src/features/rsvp/actions.ts:73-88 | UUID, credential, 10/h limit | OK |
| reportEventAction | action input | src/features/rsvp/actions.ts:90-103; report.service.ts:18-46 | Reviewed; details in the private report | Open: see the private report |
| comments actions | action input | src/features/comments/actions.ts:14-77 | Zod UUIDs, 300 cap, credential, host session | OK |
| comment post limits | abuse | src/server/services/comment.service.ts:81-92 | 5/h per author, 200 per event under row lock | OK |
| comment report | abuse | src/server/services/comment.service.ts:205-226 | Reviewed; details in the private report | Open: see the private report |
| settings actions | action input | src/features/settings/actions.ts:13-53 | Zod, explicit keys | OK |
| push subscription endpoint | outbound / SSRF | src/features/settings/actions.ts:18-21; src/server/adapters/push/index.ts:42-58 | scheme, host allowlist, timeout | Fixed: SEC-007 |
| admin actions | action input | src/features/admin/actions.ts:13-85 | UUID / bounded host id | OK |
| cb_rsvp_<event> cookie | cookie input | src/features/rsvp/cookies.ts:23-26; rsvp.service.ts:74-92 | parse, findById errors swallowed, constant-time hash | OK |
| cb_device cookie | cookie input | src/features/rsvp/cookies.ts:48-60; actions.ts:33 | client-chosen value accepted | Fixed: SEC-002 |
| client IP headers | header input | src/server/security/request-info.ts:12-49 | Reviewed; details in the private report | Open: see the private report |
| Turnstile verify | outbound | src/server/security/turnstile.ts:14-30 | fixed host, 5 s timeout, secret in body, fail closed | OK (hostname/action not checked: minor) |
| drizzle sql`` in repositories | SQL | activity.repository.ts:19; admin.repository.ts:14,30,35,36,101; comment.repository.ts:72; event.repository.ts:24,56-66,96,129,136,150,170,174,202; misc.repository.ts:96,143; rsvp.repository.ts:32-41 | interpolations are columns or bound values; no sql.raw | OK |
| migrate.ts raw UPDATE | SQL | src/db/migrate.ts:33 | constant string | OK |
| pg-boss executeSql | SQL | src/server/jobs/health.ts:64-69 | $1 parameter, constant value | OK |
| LISTEN/NOTIFY | SQL | src/db/event-changes.ts:15; event.repository.ts:202 | constant channel, bound id | OK |
| COLOR_MODE_SCRIPT | XSS sink | src/app/layout.tsx:51-54; src/lib/color-mode.ts:22 | constant, no input | OK |
| JsonLd serializeJsonLd | XSS sink | src/features/marketing/components/json-ld.tsx:9; structured-data.ts:87-92 | < > & U+2028/9 escaped; data from static config only | OK |
| invite onlineHref | URL sink | src/features/rsvp/components/invite-card.tsx:123-125; schema.ts:81-86 | http(s) only, noopener | OK |
| invite mapsHref | URL sink | src/app/[slug]/page.tsx:319-325 | raw only when it starts with https://, else encoded maps URL | OK (host-chosen link, no javascript:) |
| cover image src | URL sink | src/app/[slug]/page.tsx:308; invite-card.tsx:176 | server-built key URL | OK |
| user avatar src | URL sink | src/features/dashboard/components/user-menu-client.tsx:61 | own account only, CSP img-src | OK (length covered by L5) |
| tel: and wa.me guest links | URL sink | src/features/dashboard/components/response-row.tsx:35-60 | phone validated by libphonenumber, digits only for wa.me | OK |
| share / calendar / mailto links | URL sink | src/lib/share.ts:14-16; src/lib/calendar.ts:56-86; src/lib/feedback.ts:4-6 | encodeURIComponent / URLSearchParams | OK |
| absoluteUrl inputs | URL sink | src/lib/share.ts:19-21 | only server paths and validated slugs | OK |
| SW offline page | XSS sink | src/sw/offline-page.ts:12-24 | URL HTML-escaped, own CSP | OK |
| SW notificationclick | URL sink | src/sw/service-worker.ts:94-98 | payload encrypted to server keys | OK |
| description / comment / message rendering | XSS sink | invite-card.tsx:220-222; comment-item.tsx | React text, no linkify | OK |
| email subjects with user text | header injection | src/emails/templates.tsx:98,153,190,274,305,338,365 | nodemailer strips CR/LF (mime-node index.js:1379-1386); Resend is JSON | OK |
| email HTML bodies | XSS sink | src/emails/layout.tsx; templates.tsx | React Email escapes | OK |
| List-Unsubscribe headers | header injection | src/server/services/email.service.ts:60-67 | server-built URL | OK |
| Content-Disposition filenames | header injection | export/route.ts:55; rsvp/export/route.ts:19; calendar.ts:124; qr/route.ts:22 | slugify [a-z0-9-] or DB slug | OK |
| JSON exports | export format | rsvp.service.ts:284-316; account.service.ts:15-87 | own data only, no hashes | OK |
| dashboard DTO | data exposure | src/features/dashboard/dto.ts:103-187 | no editTokenHash, answers filtered to labels, host only | OK |
| invite page props | data exposure | src/features/rsvp/components/guest-section.tsx:26-129 | names only; own response only via credential | OK |
| public guest list | data exposure | src/server/services/rsvp.service.ts:353-365 | follows visibility, 60 names | OK |
| comment wall | data exposure | src/server/services/comment.service.ts:102-132 | no rsvpId to client, hidden excluded | OK |
| admin page | data exposure | src/app/admin/page.tsx:86-105; admin.repository.ts:18-66 | operators only (authz out of scope), text rendering | OK |
| error responses | data exposure | src/server/actions/run-action.ts:45-79; src/app/error.tsx | reference code only, no stack | OK |
| Umami script | data exposure | src/app/layout.tsx:68-70 | query strings sent to analytics | Fixed: SEC-012 |
| logger redact / serializer | logger hotspot | src/lib/logger.ts:11-21 | redact paths, err serializer | OK |
| safeError / scrubText | logger hotspot | src/lib/safe-error.ts:9-109 | params stripped, URL/email/phone/token scrub | OK |
| guardConsole | logger hotspot | src/server/monitoring/safe-console.ts:11-25 | Error args scrubbed in prod | OK |
| onRequestError | logger hotspot | src/instrumentation.ts:43-54 | route pattern only | OK |
| console email sender | logger hotspot | src/server/adapters/email/index.ts:25-39; src/env.ts:28 | default provider, logged body | Fixed: SEC-026 |
| other logger calls (37) | logger hotspot | grep logger.* in src (see list in review) | ids, counts, err only | OK |
| error-reporting fetch | outbound | src/server/monitoring/error-reporting.ts:164-189 | env DSN, 5 s timeout, public key only, 30/min | OK (budget drain in L8) |
| report-client-error fetch | outbound | src/lib/report-client-error.ts:76-89 | same origin, 5 per page, pathname only | OK |
| service worker fetch | outbound | src/sw/service-worker.ts:60-73; fetch-rules.ts:13-25 | same-origin navigations only, no cache | OK |
| Resend adapter | outbound | src/server/adapters/email/index.ts:58-82 | fixed host, error text scrubbed later | OK (no explicit timeout; pg-boss expiry bounds it) |
| SMTP adapter | outbound | src/server/adapters/email/index.ts:42-55 | env host | OK |
| S3 client | outbound | src/server/adapters/storage/index.ts:49-85 | env endpoint | OK |
| RSVP confirmation email | abuse | src/features/rsvp/actions.ts:41-64; suppression.service.ts:22-26 | who chooses recipient, limits, unsubscribe | Fixed: SEC-002 |
| RSVP rate limit | abuse | src/server/services/rsvp.service.ts:153-163 | key composition | Fixed: SEC-002 |
| signup per-network limit | abuse | src/server/auth/auth.ts:135-149 | Reviewed; details in the private report | Open: see the private report |
| server action body limit | abuse | next.config.ts:66-71 | 6 MB applies to every action incl. public ones | N/A: bounded; Zod rejects after parse; noted |
| ReDoS: inviteeList trim regex | ReDoS | src/features/events/schema.ts:166 | [>)"']+$ unanchored | Fixed: SEC-011 |
| ReDoS: safe-error patterns | ReDoS | src/lib/safe-error.ts:9-13 | inputs capped (1000/6000 chars) | OK |
| ReDoS: parseStack / frame filter | ReDoS | error-reporting.ts:61-63; safe-error.ts:98 | at most O(n^2) on 6000-char line, rate-limited | OK |
| ReDoS: routePattern / slug / reference | ReDoS | route-pattern.ts:3-29; slug.ts:5; client-error/route.ts:20 | linear | OK |
| Zod email regex | ReDoS | zod v4 core/regexes.js:34 | anchored, linear | OK |
| answers record keys | proto pollution | src/features/rsvp/schema.ts:28-30 | __proto__ assignment of string is ignored; keys filtered later | OK |
| JSON.parse of request bodies | deserialization | client-error:32; csp-reports.ts:50; webhook:63 | plain JSON then Zod | OK |
| SSE stream limits | abuse | src/app/api/events/[id]/stream/route.ts:22,47-49 | 6 per user per process, 4 min life | OK |
| live polling | abuse | src/features/dashboard/components/event-dashboard.tsx:35 | owner only, bounded lists (200/200/50) | OK |
| cover upload rate | abuse | src/features/events/actions.ts:124-143 | none | Fixed: SEC-008 |


## Infrastructure, configuration, supply chain and browser bundle

| item | type | file:line | checks applied | result |
|---|---|---|---|---|
| Base image | Dockerfile | Dockerfile:10-15 | Reviewed; details in the private report | Open: see the private report |
| BuildKit frontend | Dockerfile | Dockerfile:1 | pinned syntax | OK (minor tag 1.7) |
| deps stage | Dockerfile | Dockerfile:18-20 | frozen lockfile, .npmrc content (no tokens), cache mount | OK |
| builder COPY . . | Dockerfile | Dockerfile:23-25 | what enters context (.dockerignore) | Fixed: SEC-021 |
| builder ARG/ENV | Dockerfile | Dockerfile:27-47 | secrets in ARG/ENV (only public NEXT_PUBLIC_*, S3_PUBLIC_URL, flags) | OK |
| SKIP_ENV_VALIDATION / SKIP_STARTUP_TASKS | Dockerfile | Dockerfile:46-47 | scoped to builder only, not runner | OK |
| build step | Dockerfile | Dockerfile:51 | network at build (Google fonts), retries | OK |
| runner stage, user | Dockerfile | Dockerfile:54-69 | multi-stage, non-root uid 1001, only standalone/static/public/drizzle copied | OK (files owned by app user: INF-18) |
| HEALTHCHECK | Dockerfile | Dockerfile:72-73 | present, localhost, no secrets | OK |
| privileged / docker.sock | Dockerfile + compose | all | privileged, cap_add, docker.sock mounts | OK (none) |
| .dockerignore | config | .dockerignore:1-21 | .env*, .git, node_modules, .next, keys, local dirs | Fixed: SEC-021 |
| dev postgres service | compose | docker-compose.yml:7-22 | image tag, port bind interface, password | Fixed: SEC-016 |
| dev mailpit service | compose | docker-compose.yml:24-29 | image tag, port bind interface | Fixed: SEC-016 |
| prod app service | compose | docker-compose.prod.yml:7-30 | port bind, env_file, build args | Fixed: SEC-015 |
| prod postgres service | compose | docker-compose.prod.yml:32-45 | published ports (none), required password | OK |
| prod runtime hardening | compose | docker-compose.prod.yml:7-45 | Reviewed; details in the private report | Open: see the private report |
| Coolify / other deploy config | config | (none in repo) | searched for coolify/nixpacks/deploy files | N/A: configured in Coolify UI (docs/deployment.md), Unverified |
| CI triggers | workflow | .github/workflows/ci.yml:3-6 | pull_request_target, untrusted checkout | OK (pull_request only) |
| CI token permissions | workflow | .github/workflows/ci.yml:1-16 | top-level/job `permissions` | Fixed: SEC-013 |
| CI checkout credentials | workflow | .github/workflows/ci.yml:17,58,94,130 | persist-credentials | Fixed: SEC-013 |
| CI action pinning | workflow | .github/workflows/ci.yml:17-19,59-60,95-96,107,118,131-132 | Reviewed; details in the private report | Open: see the private report |
| CI install | workflow | .github/workflows/ci.yml:23,64,100 | --frozen-lockfile | OK |
| CI audit step | workflow | .github/workflows/ci.yml:25-26 | Reviewed; details in the private report | Open: see the private report |
| CI migrations check | workflow | .github/workflows/ci.yml:27-32 | secrets, injection via expressions | OK |
| CI build env | workflow | .github/workflows/ci.yml:38-41 | secrets | OK (flags only) |
| CI service containers | workflow | .github/workflows/ci.yml:47-56,71-83 | passwords (comeby, ephemeral runner) | OK |
| CI e2e env | workflow | .github/workflows/ci.yml:84-92 | real secrets vs dummies | OK (dummy CI secret, localhost, example.com) |
| CI wait-on | workflow | .github/workflows/ci.yml:105 | unpinned runtime download | Fixed: SEC-014 |
| CI artifacts | workflow | .github/workflows/ci.yml:107-123 | what is uploaded (test-results only) | OK |
| CI docker job | workflow | .github/workflows/ci.yml:125-137 | push:false, gha cache | OK |
| Secrets echoed in CI | workflow | .github/workflows/ci.yml (all) | `secrets.*` use, echo | OK (no secrets used) |
| Dependabot/Renovate | config | .github/ (only ci.yml) | Reviewed; details in the private report | Open: see the private report |
| CSP header name / report-only switch | header | next.config.ts:11-14,23 | enforce vs report-only | OK (opt-in build arg) |
| CSP script-src | header | src/config/csp.ts:38-44 | Reviewed; details in the private report | Open: see the private report |
| CSP style-src | header | src/config/csp.ts:45 | unsafe-inline | OK (accepted, ADR 0009) |
| CSP img-src / font-src / media-src / manifest-src | header | src/config/csp.ts:46-47,52-53 | breadth | OK |
| CSP connect-src | header | src/config/csp.ts:49 | self, umami, turnstile; ws only in dev | OK |
| CSP frame-src / frame-ancestors | header | src/config/csp.ts:50,57 | turnstile only; none | OK |
| CSP worker-src | header | src/config/csp.ts:51 | self | OK |
| CSP object-src / base-uri / form-action | header | src/config/csp.ts:54-56 | none/self/self | OK |
| CSP report-uri / report-to / Reporting-Endpoints | header | src/config/csp.ts:63; next.config.ts:24 | endpoint present, prod only | OK |
| upgrade-insecure-requests | header | src/config/csp.ts:65 | prod only | OK |
| X-Content-Type-Options | header | next.config.ts:25 | nosniff, all paths | OK |
| Referrer-Policy | header | next.config.ts:26 | strict-origin-when-cross-origin | OK |
| X-Frame-Options | header | next.config.ts:27 | DENY | OK |
| Permissions-Policy | header | next.config.ts:28-32 | device APIs off | OK |
| Cross-Origin-Opener-Policy | header | next.config.ts:34 | same-origin | OK |
| Strict-Transport-Security | header | next.config.ts:35 | 2y, includeSubDomains, preload | OK (preload is hard to undo) |
| Cross-Origin-Resource-Policy | header | next.config.ts:40,103-106 | /api, /dashboard, /admin, /r (admin has no subroutes) | OK |
| X-Robots-Tag | header | next.config.ts:44-48,107-110 | private and invite files | OK |
| /sw.js headers | header | next.config.ts:111-117 | no-store, Service-Worker-Allowed | OK |
| X-Powered-By | config | next.config.ts:55 | poweredByHeader false | OK |
| productionBrowserSourceMaps | config | next.config.ts (unset) | default false; .next/static has 0 .map and 0 sourceMappingURL | OK |
| serverActions.bodySizeLimit | config | next.config.ts:66-71 | size | OK |
| images.remotePatterns | config | next.config.ts:77-84 | breadth (single S3 host) | OK |
| images.localPatterns / optimizer | config | next.config.ts:85; .next/images-manifest.json | `/**`, optimizer unused | Fixed: SEC-017 |
| redirects (www) | config | next.config.ts:89-99 | open redirect, host match | OK |
| rewrites / proxy / middleware | config | .next/routes-manifest.json; src/ | presence | N/A: none |
| env.ts server/client split | env | src/env.ts:15-79 | separation, validation, runtimeEnv only public | OK |
| Server schema names in client bundle | env | .next/static/chunks/05bauuca2laoa.js (+4) | values vs names | OK (names only, e.g. `BETTER_AUTH_SECRET:u.z.string().min(32)`) |
| NODE_ENV | env var | src/env.ts:17 | readers | OK |
| LOG_LEVEL | env var | src/env.ts:18 | readers server-only | OK |
| DATABASE_URL | env var | src/env.ts:20 | readers db/client, migrate, queue (server-only) | OK |
| BETTER_AUTH_SECRET | env var | src/env.ts:22; .env.example:15 | readers server-only, placeholder accepted | Fixed: SEC-018 |
| ADMIN_EMAILS | env var | src/env.ts:24; src/server/auth/admin-policy.ts:1-5 | reader lacks server-only | Fixed: SEC-022 |
| GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET | env var | src/env.ts:25-26 | reader auth.ts (server-only) | OK |
| EMAIL_PROVIDER / EMAIL_FROM | env var | src/env.ts:28-29 | reader email adapter (server-only) | OK |
| RESEND_WEBHOOK_SECRET / EMAIL_WEBHOOK_SECRET | env var | src/env.ts:31-33 | reader route handler only | OK |
| RESEND_API_KEY | env var | src/env.ts:34 | reader email adapter (server-only); script prints set/MISSING only | OK |
| SMTP_HOST / PORT / USER / PASSWORD | env var | src/env.ts:35-38 | reader email adapter (server-only) | OK |
| STORAGE_PROVIDER / STORAGE_LOCAL_DIR | env var | src/env.ts:40-41 | reader storage adapter (server-only) | OK |
| S3_ENDPOINT / REGION / BUCKET / ACCESS_KEY_ID / SECRET_ACCESS_KEY | env var | src/env.ts:42-46 | reader storage adapter (server-only) | OK |
| S3_PUBLIC_URL | env var | src/env.ts:47; next.config.ts:7,19 | public value, build + runtime | OK |
| VAPID_PRIVATE_KEY / VAPID_SUBJECT | env var | src/env.ts:49-50 | reader push adapter (server-only) | OK |
| TURNSTILE_SECRET_KEY | env var | src/env.ts:52 | readers auth.ts, turnstile.ts (server-only) | OK |
| ERROR_REPORTING_DSN / SOURCE_COMMIT | env var | src/env.ts:55-57 | reader error-reporting (server-only) | OK |
| JOBS_ENABLED | env var | src/env.ts:59 | readers jobs (server-only) | OK |
| NEXT_PUBLIC_APP_URL | env var | src/env.ts:62 | public by design | OK |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY | env var | src/env.ts:63 | public key only (bundle value [redacted]) | OK |
| NEXT_PUBLIC_TURNSTILE_SITE_KEY | env var | src/env.ts:64 | public site key | OK |
| NEXT_PUBLIC_GOOGLE_AUTH_ENABLED | env var | src/env.ts:65 | boolean | OK |
| NEXT_PUBLIC_UMAMI_SCRIPT_URL / WEBSITE_ID | env var | src/env.ts:66-67; src/app/layout.tsx:41-42 | public; script added to CSP | OK |
| SKIP_ENV_VALIDATION / SKIP_STARTUP_TASKS / NEXT_RUNTIME | env var | src/env.ts:77; src/instrumentation.ts:14-15 | builder only, not runtime | OK |
| CSP_REPORT_ONLY | env var | next.config.ts:12 | build arg default empty | OK |
| POSTGRES_PASSWORD | env var | docker-compose.prod.yml:22,37 | required, no default | OK |
| process.env in safe-error | env | src/lib/safe-error.ts:17 | public var only | OK |
| Client components importing @/env | env | src/features/auth/components/google-button.tsx:44; src/features/settings/components/push-settings.tsx:35 | only NEXT_PUBLIC_* read | OK |
| Secret-reading modules import server-only | env | db/client, db/migrate, jobs/*, adapters/*, auth.ts, crypto.ts, turnstile.ts, error-reporting.ts | grep | OK (except INF-12) |
| .env.example | env | .env.example:1-68 | placeholders only; local docker DB URL | OK (placeholder secret: INF-11) |
| .gitignore env coverage | config | .gitignore:34,42 | `.env*` ignored, `!.env.example` | OK |
| .env files in git history | git | git log --all --name-only | only .env.example ever added | OK |
| Next standalone copies root .env | build | .next/standalone/.env (name only, not read) | reaches Docker image? | OK (excluded by .dockerignore:6-7; local artefact only) |
| public/ icons (5 png) | public | public/*.png | sensitive content | OK |
| public/screenshots (2 png) | public | public/screenshots/*.png | viewed: seeded demo data (Lina, Cafe Nour), no real PII | OK |
| public/sw.js (generated) | public | public/sw.js; src/sw/service-worker.ts | caching of personal data, URLs, secrets | OK (no cache; notificationclick: INF-16) |
| Service worker offline page | sw | src/sw/offline-page.ts:12-77 | HTML escaping, CSP on response | OK |
| Service worker notificationclick | sw | src/sw/service-worker.ts:94-112 | off-origin navigation | Fixed: SEC-025 |
| Manifest | route | src/app/manifest.ts:10-59 | leaks | OK |
| robots.txt | route | src/app/robots.ts; src/config/seo.ts:38 | private paths listed | OK (/admin intentionally absent) |
| sitemap.xml | route | src/app/sitemap.ts | private URLs | OK (public pages only) |
| /.well-known/security.txt | public | (absent) | presence | Fixed: SEC-024 |
| Bundle grep: secret prefixes | bundle | .next/static/** (102 files) | service_role, sk_live/test, PRIVATE KEY, postgres://, re_, whsec_, Bearer, eyJ, AKIA, ghp_, xox | OK (0 hits) |
| Bundle grep: env var names | bundle | .next/static/chunks (5 files) | values vs names | OK (names only) |
| Bundle grep: localhost / private IPs | bundle | .next/static/chunks/05bauuca2laoa.js etc. | hosts | OK (`http://localhost:3000` zod default; `http://localhost:3100` = local build's NEXT_PUBLIC_APP_URL) |
| Bundle grep: emails | bundle | .next/static/** | real addresses | OK (hello@comeby.org, *@example.com placeholders) |
| Bundle grep: internal hostnames | bundle | .next/static/**, public/sw.js | coolify, .internal, sslip, hetzner | OK (0 real hits) |
| Bundle: .map files | bundle | .next/static | source maps | OK (0) |
| Prerendered HTML/RSC | bundle | .next/server/app (259 files) | secret prefixes, emails | OK |
| Server source maps in image | build | .next/standalone/.next/server (49 .map) | served to browser? | OK (not served) |
| Tracked files: key/URL secrets | repo | git ls-files (502) | private keys, API prefixes, user:pass URLs | OK (only `comeby:comeby@localhost` dev/CI URLs) |
| Tracked files: password/token assignments | repo | tests/*, vitest*.mts | hardcoded creds | OK (test fixtures, cannot reach prod) |
| Docs credentials | repo | docs/operations.md:128; docs/testing.md:100 | creds | OK (throwaway local containers) |
| scripts/send-test-email.ts | repo | scripts/send-test-email.ts:24-28 | prints key? | OK (prints set/MISSING) |
| Local-only dirs (git-ignored, never committed) | repo | grep, excl. node_modules and .e* | secrets | OK (only local docker URLs, and one search pattern that names a key prefix) |
| package.json deps vs devDeps | supply chain | package.json:26-89 | placement, git/URL deps | OK (react-email in deps pulls preview server tree: noted under INF-10) |
| Version ranges | supply chain | package.json:27-63 | next/react pinned, rest caret + frozen lockfile | OK |
| Typosquat check | supply chain | package.json | repository fields of uncommon names (@tailwindcss/turbopack, radix-ui, motion, ics, tw-animate-css, @t3-oss/env-nextjs) | OK |
| pnpm-lock.yaml | supply chain | pnpm-lock.yaml:1-10 | present, v9, no tarball/git resolutions, integrity | OK |
| packageManager pin | supply chain | package.json:95 | pnpm@11.5.0 (no hash) | OK |
| project lifecycle scripts | supply chain | package.json:5-25 | pre/postinstall, prepare | OK (none) |
| pnpm-workspace allowBuilds | supply chain | pnpm-workspace.yaml:1-4 | allowlist | OK |
| pnpm-workspace overrides | supply chain | pnpm-workspace.yaml:8-10 | justified | OK (ws via react-email preview) |
| pnpm minimumReleaseAge | supply chain | pnpm-workspace.yaml | Reviewed; details in the private report | Open: see the private report |
| .npmrc | supply chain | .npmrc:1-4 | tokens, registry | OK |
| esbuild@0.28.2 install script | install script | node_modules/.pnpm/esbuild@0.28.2 | postinstall `node install.js`; allowed | OK |
| esbuild@0.25.12 install script | install script | via drizzle-kit | postinstall; allowed | OK (dev only) |
| esbuild@0.18.20 install script | install script | via @esbuild-kit/core-utils <- drizzle-kit | postinstall; allowed; old line | OK (dev only) |
| @swc/core@1.16.18 install script | install script | via next-intl | postinstall `node postinstall.js`; allowed | OK |
| @parcel/watcher@2.6.0 install script | install script | via next-intl | install `build-from-source.js`; blocked (false) | OK |
| instrumentation.ts | monitoring | src/instrumentation.ts:13-54 | route pattern only, guardConsole in prod | OK |
| safe-error.ts | monitoring | src/lib/safe-error.ts:9-109 | email/phone/token/URL/credential scrub, Drizzle params cut | OK |
| route-pattern.ts | monitoring | src/lib/route-pattern.ts:3-29 | /r/, /api/auth, slugs; query stripped | OK |
| error-reporting.ts | monitoring | src/server/monitoring/error-reporting.ts:95-189 | outbound payload (no user/IP/headers), rate cap, timeout | OK |
| safe-console.ts | monitoring | src/server/monitoring/safe-console.ts:11-25 | console.error/warn scrub | OK |
| logger.ts | monitoring | src/lib/logger.ts:11-21 | redact paths, err serializer | OK |
| report-client-error.ts | monitoring | src/lib/report-client-error.ts:59-94 | pathname only, caps | OK |
| /api/client-error | monitoring | src/app/api/client-error/route.ts:17,27-28,50-51 | body cap order, validation, rate limit | Fixed: SEC-001 |
| /api/csp-report | monitoring | src/app/api/csp-report/route.ts:17-18 | body cap order, origin-only | Fixed: SEC-001 |
| csp-reports.ts | monitoring | src/server/monitoring/csp-reports.ts:33-93 | origin only, route pattern | OK |
| /api/health, /api/health/workers | route | src/app/api/health/route.ts; src/app/api/health/workers/route.ts | info disclosed | OK (status, worker state, last sweep time) |
| /uploads route | route | src/app/uploads/[...key]/route.ts | content type, key check | OK (local storage only) |
