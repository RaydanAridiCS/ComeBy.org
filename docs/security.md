# Security model

How Comeby protects hosts, guests and their data, and where the protection stops. To report a vulnerability, see [SECURITY.md](../SECURITY.md).

## What we are protecting

1. **Guests' contact details**: phone numbers, emails and messages. Only the event's host may ever see them.
2. **Host accounts**: nobody else may read or change a host's events.
3. **Guests' own responses**: only the guest who made a response may change or delete it, without them having an account.
4. **The service staying free**: one person or bot must not be able to run up email, storage or compute costs.

## Who can do what

| Actor | Proves who they are with | Can |
|---|---|---|
| Visitor with an invite link | The link itself | See the invite, respond, report it. See other guests only as far as the host allows |
| Guest who responded | An edit credential (cookie or emailed link) | Change, download or delete their own response |
| Host | A session | Everything on their own events and account |
| Operator | A session, plus a verified email listed in `ADMIN_EMAILS` | See site-wide counts, hosts, events and their invites; hide, restore or delete events; suspend hosts or delete their accounts |

There are no roles in the database and no API keys.

## Host accounts and sessions

Handled by Better Auth (`src/server/auth/auth.ts`, [ADR 0012](adr/0012-better-auth.md)).

- Email and password, 8 to 128 characters, stored only as a hash. The email must be verified before the account can be used. Optional Google sign-in, linked to an existing account with the same address only when Google says that address is verified.
- Sessions last 30 days and are stored in the database. There is **no signed-cookie cache**, so every request looks the session up. Signing a device out or changing the password takes effect on the very next request, and a password reset signs every device out.
- Changing email takes two steps: the current address approves, then the new address is verified. A stolen session alone cannot move the account.
- Cookies are `Secure` whenever the app URL is `https://`.
- Sign-up and password-reset requests pass through Cloudflare Turnstile when it is configured.

## Authorisation

Every server action and every route handler checks the session and then checks ownership in the service layer. Nothing relies on the UI hiding a button.

- Services compare `event.hostId` with the signed-in user and throw `forbidden` otherwise (for example `rsvpService.dashboardData`, used by the dashboard, the live route and the CSV export).
- Ids in URLs are validated as UUIDs before any query.
- Every page under `/admin` and every admin action calls `requireAdmin()` itself, before it reads anything; `tests/unit/admin-guard.test.ts` fails when one doesn't. Anyone else gets the ordinary not-found page, so the route looks as if it doesn't exist ([ADR 0010](adr/0010-operators-by-email-allowlist.md)).
- The admin pages carry hosts' names and emails and every invite, and can delete accounts, so an operator's session is the most valuable one there is. What limits the damage: guests appear as counts only, an operator's account can't be suspended or deleted from there, and every action is written to the audit log with who did it.

## Guest credentials

Guests never sign up ([ADR 0004](adr/0004-guests-without-accounts.md)).

- On a first response the server makes a random 24-byte secret, stores only its SHA-256 hash on the response, and sets an `httpOnly`, `SameSite=Lax` cookie holding `<responseId>.<secret>` for that event.
- If the guest left an email, the confirmation contains `/r/<responseId>.<secret>`. Opening it checks the secret and sets the same cookie on that device.
- Checks compare hashes in constant time.
- Treat `/r/...` links as passwords. They are never logged, error reports carry the route pattern rather than the real path, and the browser error endpoint scrubs token-like strings from the route it is sent.
- After the 90-day purge the stored hash is overwritten, so old links stop working.
- A link that doesn't check out always lands on the same page (`/r/invalid`), whether it is malformed, names an unknown response or carries the wrong secret. It never opens the invite, so a response id alone can't be used to find out which event it belongs to.

Events themselves are protected only by their link being unguessable-ish and unlisted: invites are `noindex`, excluded from the sitemap, and there is no way to browse or search them. Anyone who has the link can see the invite. Hosts choose their own link, so a short, guessable one is their choice.

## Personal data in transit and at rest

- Guest phone numbers, emails and messages are returned only by host-only code paths. The public guest list returns names at most, and only when the host turned that on.
- IP addresses are stored only as an HMAC keyed with `BETTER_AUTH_SECRET` (the one exception is Better Auth's own session table).
- Logs redact `email`, `phone`, `password` and `token` fields. A failed request is logged with its route pattern (`/r/[credential]`), never its address.
- **Errors are cleaned before they are written anywhere** (`src/lib/safe-error.ts`). Drizzle puts a query's parameters in its error message, so one failed insert would otherwise log a guest's name, email and note. The same cleaning covers our logs, error reports, and what Next.js and Better Auth print themselves (`src/server/monitoring/safe-console.ts`).
- Error reports contain the error type, a message with query parameters, emails, phone numbers, invite addresses and long tokens removed, and the route pattern. No bodies, headers, cookies or query strings ([ADR 0008](adr/0008-error-reporting-without-sdk.md)).
- Sent email jobs are deleted after 24 hours.
- The database is not encrypted by the application. Disk encryption and backup protection are operational concerns ([operations.md](operations.md#backups)).

## Client IP and rate limits

Rate limits are fixed-window counters in the `rate_limits` table ([ADR 0015](adr/0015-rate-limits-and-client-ip.md)). The key is a hash, so the table holds no addresses.

| Limit | Value | Keyed by |
|---|---|---|
| New accounts | 20 a day | Network |
| Responses to one event | 5 an hour | Device cookie + network |
| Responses to one event | 100 an hour | Network, whatever the device cookie says |
| RSVP confirmation emails | 3 a day per response, 400 a day per event | Response, event |
| Event creations | 5 an hour, 20 a month, 10 upcoming at once | Host |
| Cover image uploads | 20 an hour | Host |
| Reports | 10 a day, and one per event | Network |
| Comment reports | 20 a day, and one per comment | Network |
| Comments | 5 an hour per invite, 200 per invite | Response (the host: their event) |
| Guest download or delete requests | 10 an hour | Response |
| Account downloads | 5 a day | Host |
| Browser error reports | 20 an hour | Network |
| Auth endpoints | Per-minute limits from Better Auth (for example 10 sign-in attempts) | Network, in memory |

**The client address is taken from the `cf-connecting-ip` header first, then the first entry of `x-forwarded-for`, then `x-real-ip`** (`src/server/security/request-info.ts`). Better Auth's limiter is given the same headers (`advanced.ipAddress` in `src/server/auth/auth.ts`); left to its default it would put every visitor behind Cloudflare in one shared bucket. For IPv6, "network" means the /64, because one home or phone can use any address in it. These headers are trusted as they arrive. That is correct only when every request passes through Cloudflare, which overwrites `cf-connecting-ip`. If the server can be reached directly, a client can set the header to anything and get a fresh allowance on every request. The server must therefore accept web traffic only from Cloudflare ([deployment.md](deployment.md#3-cloudflare-settings)).

Better Auth's limiter keeps counters in memory, so they reset when the app restarts and would not be shared between instances.

## Bots and abuse

- Cloudflare Turnstile on sign-up, password reset and every RSVP submission, when keys are set. For RSVPs, if Cloudflare cannot be reached the submission is rejected rather than allowed (`src/server/security/turnstile.ts`).
- Hard limits on everything that costs money: responses per event (200), update emails per event (5), one nudge per event to at most 100 pasted addresses, cover image size (5 MB). A cover must really be a JPG, PNG or WebP by its content, not only by the type the browser claims, and is re-encoded as WebP.
- An invite's link-preview image is drawn per request only for a real, visible invite, and shared caches may keep it for a minute. A hidden or unknown address gets the plain card, drawn once per theme, so made-up addresses cost no drawing.
- Every invite has a report button. Three reports from different networks hide the event and email the operators.
- The comments wall is off unless the host turns it on. Only guests holding a response credential can post, in plain text, and every comment has a report button: three networks hide it until an operator looks ([ADR 0022](adr/0022-comments-wall.md)).
- An operator can suspend a host from a reported event. It ends their sessions, refuses every new one (password, Google or an emailed link) where Better Auth creates it, puts all their invites under review, and stops emails, pushes and reminders for them. Operators can't be suspended. See [admin.md](admin.md#suspending-a-host).
- The suppression list stops email to addresses that bounced, complained or unsubscribed.

## Browser protections

Set for every response in `next.config.ts`:

- **Content-Security-Policy** (`src/config/csp.ts`). Scripts and connections are limited to the app itself, Cloudflare Turnstile and the configured Umami host; images to the app and the uploads bucket. `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`. Scripts and styles allow `'unsafe-inline'`, because nonces would force every page to render dynamically ([ADR 0009](adr/0009-csp-without-nonces.md)).
- `Strict-Transport-Security` (two years, including subdomains, preload).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that turns off the camera, microphone, location, payment and device APIs.
- `Cross-Origin-Opener-Policy: same-origin`, so another site can't keep a handle on a Comeby window. `Cross-Origin-Resource-Policy: same-origin` on `/api`, `/dashboard`, `/admin` and `/r`. Pages and images don't get the second one, because mail apps and link previews load them from elsewhere.
- `www.` redirects permanently to the main address, so there is one origin for cookies and one copy for search engines.

`tests/e2e/security.spec.ts` checks the headers, and `tests/unit/csp.test.ts` checks the policy builder.

## Input handling

- All input is validated with Zod in the server action or route handler before it reaches a service.
- Database access goes through Drizzle with bound parameters.
- React escapes output. The one `dangerouslySetInnerHTML` in `src` is the JSON-LD of the public pages (`src/features/marketing/components/json-ld.tsx`): it is built from our own texts and serialised by `serializeJsonLd` (`src/features/marketing/structured-data.ts`), which escapes `<`, `>`, `&` and the line separators so nothing can close the script tag. Don't add another without the same care.
- **Uploads**: cover images must be JPEG, PNG or WebP, at most 5 MB and 40 megapixels. sharp re-encodes them to WebP within 1600 × 1600 px, which strips metadata (including GPS location) and rejects anything that isn't a real image. Storage keys must match a strict pattern (`covers/<id>.webp`), which rules out path traversal.
- **CSV export**: cells starting with `=`, `+`, `-`, `@`, tab or carriage return are prefixed with an apostrophe so spreadsheets don't run them as formulas.
- **Redirects** after sign-in only go to paths inside the app (`src/features/auth/safe-next.ts`).

## Webhooks and signed links

- Resend webhooks are verified with their Svix signature and a 5-minute timestamp tolerance. The generic webhook requires a bearer secret, compared in constant time. An unconfigured webhook answers 404.
- Unsubscribe links are HMAC-signed with `BETTER_AUTH_SECRET`, so a link can only be made by the server, for the address it emailed.
- Push endpoints are accepted only on the browsers' own push services (Google, Mozilla, Apple and Microsoft), over HTTPS on the standard port, so nobody can make the server send requests into a private network. Each send times out after 10 seconds (`src/lib/push-endpoint.ts`).

## Secrets

- `BETTER_AUTH_SECRET` signs sessions, unsubscribe links and network hashes. It must be at least 32 characters, and the app refuses to start without it. What rotating it breaks is in [configuration.md](configuration.md#rotating-the-secret).
- Server-only variables cannot reach browser code: `src/env.ts` separates them, and server modules import `server-only`.
- `.env*` files are git-ignored except `.env.example`.

## Dependencies

CI runs `pnpm audit --prod --audit-level=high` on every push and fails on a high-severity advisory in a production dependency. When the vulnerable package is somebody else's dependency and their range allows the fix, run `pnpm update --depth 100 <package>`. When it doesn't, add an override to `pnpm-workspace.yaml` with a comment saying why, and remove it once the audit is clean without it.

## Audits

Audit reports, the security baseline and a read-only script that checks the live site are in [security/](security/README.md). Run `bash docs/security/live-check.sh` after each deploy.

## Known limits

Stated plainly so nobody assumes more than is there:

- The Content-Security-Policy allows inline scripts and styles.
- An unauthorised visit to `/admin` shows the not-found page with HTTP status 200, because the check runs inside a streamed page. The page is `noindex`. `robots.txt` does not mention it: that file is public, and a page it blocks can't show its `noindex`.
- Client addresses are only trustworthy behind Cloudflare.
- Auth rate limits are per process and in memory.
- A suspended person can sign up again with another address. The limits on new accounts and events slow that down; nothing stops it.
- There is no two-factor authentication.
- The origin is only safe once the firewall in [deployment.md](deployment.md#locking-the-origin-to-cloudflare) is in place and the forged-request check there has passed.

### Live checks

Each of these has been tested with stand-ins (Turnstile's test keys, a signed fake webhook, a fake error server), not against the live service. Each is done once on comeby.org before the beta, and the result is written here.

| Check | How | Status |
|---|---|---|
| Turnstile on sign-up | Sign up with production keys. The widget shows and the account is created. A request with the token removed is refused | Open: not yet run |
| Turnstile on password reset | Ask for a reset link with production keys | Open: not yet run |
| Turnstile on an RSVP | Answer an invite as a guest, in a private window on a phone | Open: not yet run |
| Resend bounce webhook | On comeby.org, answer one of your own invites as a guest with the email `bounced@resend.dev` (Resend's test address that always bounces). Within a minute a row for it with reason `bounced` appears in `email_suppressions` | Open: not yet run |
| Server error report | On a local production build with the real `ERROR_REPORTING_DSN`, pointed at a throwaway database: open the dashboard, stop the database container, reload. The error arrives in Sentry with the route pattern, and no email, phone, cookie or query string in it | Open: Sentry not set up yet |
| Failed job report | The same local build, with `EMAIL_PROVIDER=smtp` and `SMTP_PORT` set to a port nothing listens on: answer an invite. The `email.send` job fails, and arrives as `source: job` with the job name and no address | Open: Sentry not set up yet |
| Push notification | Turn on push in Settings on a real phone, then answer one of your own invites from another device | Open: not yet run |
