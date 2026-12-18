# Testing

There are three suites. Each one answers a different question, so a change usually needs tests in only one or two of them.

| Suite | Folder | Runs against | Answers |
|---|---|---|---|
| Unit | `tests/unit` | In-memory fakes, no database | Are the business rules and limits right? |
| Integration | `tests/integration` | A real, throwaway PostgreSQL database | Do the real queries do what the fakes pretend they do? |
| End-to-end | `tests/e2e` | The running app, PostgreSQL and Mailpit, in a real browser | Does the whole flow work for a host and a guest? |

`pnpm run check` runs lint, typecheck, the theme contrast check and the unit tests. CI also runs the other two suites.

## Unit tests

```bash
pnpm test                 # once
pnpm run test:watch       # while working
pnpm run test:coverage    # with a coverage report
```

- Services are built with `create…Service(deps)`, and tests pass in the in-memory repositories, fake job queue and fixed clock from `tests/unit/support/fakes.ts`. No database, no network.
- Coverage is measured on `src/server`, `src/lib`, `src/config` and the feature schemas: the code where a regression costs the most. Drizzle repositories and adapters are excluded because the integration tests cover them.
- `server-only` is aliased to an empty module so server code can be imported in Node.

When you add a repository method, add it to the fake as well, and keep the fake's behaviour the same as the real query. A fake that is more forgiving than the database hides bugs; when the two could differ (date arithmetic, locking, `ON CONFLICT`), write an integration test.

## Integration tests

```bash
docker compose up -d
pnpm run test:integration
```

- Before the run, `tests/integration/global-setup.ts` drops and creates a database called `comeby_integration`, applies every migration from `drizzle/`, and drops it again afterwards. Your development database is not touched.
- Test files run one at a time because they share that database.
- To use a different PostgreSQL server, set `TEST_DATABASE_ADMIN_URL` to a connection that may create and drop databases.

Use this suite for anything whose correctness depends on SQL: the reminder and purge queries, atomic claims, row locks, cascades, and `LISTEN`/`NOTIFY` (`realtime.test.ts`: a response notifies its event, a rolled-back one doesn't).

The default admin URL is the docker compose Postgres on port 5432. On a machine where that port belongs to something else, set `TEST_DATABASE_ADMIN_URL`.

## End-to-end tests

```bash
docker compose up -d
pnpm run test:e2e
```

Playwright drives Chromium through real flows: signing up (reading the confirmation link from Mailpit), creating an event, a guest responding, the host seeing it, edits, cancellation, account settings, guest privacy controls, reminders and the nudge, security headers, and accessibility.

- Two projects run every spec: **desktop** (Desktop Chrome) and **mobile** (Pixel 7). The admin spec runs on desktop only, because its tests share one account.
- Two workers at a time, no parallelism inside a file. Each test sends real emails and jobs.
- If `E2E_BASE_URL` is not set, Playwright starts `pnpm run dev` on port 3000, **or reuses whatever is already answering on port 3000**.
- `signUpHost` checks that the confirmation link lands the new host in the new-event form (the first run), so a test that wants the event list must go there itself.
- The helpers in `tests/e2e/support.ts` (`signUpHost`, `createInvite`, `respondAsGuest`, `withDatabase`) cover the common steps. `createInvite` takes a theme: `createInvite(page, "Game night", { theme: "Midnight" })`.
- Tests mostly move with `page.goto`, which loads a fresh page. A host moves with links, and a page reached by a link can be one that was kept alive from before. When the behaviour depends on that (a form reopened after a save), click the link in the test. `withDatabase` writes straight to the database named by `DATABASE_URL`, so that variable must point at the same database the app under test is using.
- The admin tests are skipped unless `E2E_ADMIN_EMAIL` is set and the app was started with `ADMIN_EMAILS` set to the same address.

### Safari's engine (WebKit)

The projects are Chromium only. Run WebKit by hand before a release with a one-off config that adds `{ name: "webkit", use: devices["iPhone 15"] }` (skip `admin.spec.ts`). Three things to know:

- **On plain-http localhost, a production build breaks in WebKit.** The policy's `upgrade-insecure-requests` makes WebKit fetch every script and stylesheet from `https://localhost`, which fails. Chromium exempts localhost. Playwright's `bypassCSP` doesn't help. Run the app on another port behind a small local proxy that drops that one directive from the `Content-Security-Policy` header, or use HTTPS.
- **WebKit catches hydration mismatches Chromium can't.** Node and Chromium share ICU data, but Safari's engine names some things differently: its list of time zones has `Asia/Kolkata` where Node has `Asia/Calcutta`. When the server's HTML and the browser's first render differ, React throws the server's HTML away and draws it again, wiping anything typed in the meantime. Lists that come from `Intl` belong on the server, passed down as props (see `src/lib/time-zones.ts`).
- Expected differences: Tab doesn't move to links in WebKit (Safari's default), so the skip-link test fails there; and WebKit can't grant `clipboard-read`.

### Accessibility

`tests/e2e/accessibility.spec.ts` runs axe (`@axe-core/playwright`) against WCAG 2.0 A/AA and 2.2 AA rules, and fails on serious or critical violations. It covers the public pages, the not-found pages, the event list, the event page with responses, the new-event and edit forms, settings, the invite page in five themes (two of them dark), and both forms in their error state. `tests/e2e/invite-guest-flow.spec.ts` covers the guest's path: the RSVP bar on a phone, a form that fits the answer (custom questions, +1s, an unfinished phone number), the guest list cap, focus after answering, and changing or keeping an answer. A new screen or a new state of a screen (a dialog, an error state) should be added there.

`tests/e2e/forms.spec.ts` checks what axe cannot: that a failed submit marks the field, ties it to its message, and moves focus to it (also inside a collapsed section, and for an error that comes back from the server); that leaving the event form with unsaved changes asks first; and that "New event" opens blank after an event was created.

`tests/e2e/confirmations.spec.ts` holds a server action back or drops it (`page.route` on POSTs with a `next-action` header) to check that a confirm stays open and busy while it works, keeps a failure inside, closes on success and returns focus; that it is a bottom sheet on the mobile project and a centred dialog on desktop; and that removing a response is immediate and undone on failure.

`tests/e2e/event-states.spec.ts` closes RSVPs, moves an event into the past and cancels one, and checks that the host's page offers only what still works (no share buttons, reminders or "Cancel event" where they can't apply) and that the invite says so once, at the top. The hidden state is covered in `admin.spec.ts`, because it takes three reports. The order between the states is unit-tested in `tests/unit/event-state.test.ts`.

`tests/e2e/event-page.spec.ts` checks the host's event page: "Copy link" and WhatsApp on the first screen (on a phone too), the QR code from the "More" menu, a response that shows in the list but not again in Activity while a changed answer does, the meters hidden far from a limit but always in Settings, and the event list's "1 going".

`tests/e2e/installable.spec.ts` checks the installable app: the service worker registers on the dashboard and controls it, an offline page load shows the offline page and "Try again" works once back online, no cache exists afterwards, a guest opening an invite gets no worker, the install offer waits for the first event and stays dismissed (headless Chromium never decides a site is installable, so the test fires a stand-in `beforeinstallprompt`), and the manifest's icons and screenshots exist. The rule for which requests the worker handles is unit-tested in `tests/unit/service-worker.test.ts`.

`tests/e2e/realtime.spec.ts` checks the live event page: a guest's response appears in well under the 15-second poll; with the stream blocked it polls and says "Updates every 15 s"; offline it says it can't reach the server and recovers when the connection returns; and a session that ends shows "You're signed out" instead of new data. The subscriber registry and which changes send a signal are unit-tested in `tests/unit/realtime.test.ts`.

`tests/e2e/landing.spec.ts` types an event name on the landing page, picks a look and signs up, and finds both in the new-event form (and nothing typed in any request before that); it also tries a look from the wall and answers in the live demo.

`tests/e2e/first-run.spec.ts` follows a new host from the confirmation link to the share panel (the tip, closing it for good, nothing in between), a confirmation link that carries a `next` page, the "Nothing coming up" state for a host with only past events, and the public header for a signed-in host.

`tests/e2e/account-screens.spec.ts` walks the forgot-password flow to a new password and back to sign-in, the broken reset link, going back from "Check your email" to fix an address, and sign-in's field messages and focus.

`tests/e2e/ergonomics.spec.ts` checks that the first Tab on a page shows "Skip to content" and that it moves focus into `<main>` (public pages, a not-found page, the event list, an invite), and, on the mobile project only, that every control on the main screens is at least 44 × 44 px, counting the invisible hit areas drawn with `::before`/`::after`. Text links inside a sentence are exempt, as WCAG allows.

Every accessibility check runs in light and in dark. The colour contrast of the app in both modes and of every invite theme is checked separately by `pnpm run check:contrast`, and `tests/unit/design-rules.test.ts` keeps banned effects out of the app ([design.md](design.md)).

### Running e2e safely

The defaults assume a clean machine. Three things can go wrong on a real one:

1. **Something else is on port 3000.** Playwright will silently test that instead, and every test fails at sign-up. Run the app on another port and set `E2E_BASE_URL`.
2. **Your `.env.local` sends real email.** With `EMAIL_PROVIDER=resend`, the tests would email real addresses and then fail, because they read from Mailpit. Override the provider for the test run.
3. **The tests fill your development database.** Use a throwaway one.

A run that avoids all three:

```bash
# 1. A throwaway database
docker compose exec postgres psql -U comeby -d postgres -c "CREATE DATABASE comeby_e2e"

# 2. Build and serve on another port, with Mailpit as the mail server
export DATABASE_URL=postgres://comeby:comeby@localhost:5432/comeby_e2e
export NEXT_PUBLIC_APP_URL=http://localhost:3100
export EMAIL_PROVIDER=smtp SMTP_HOST=localhost SMTP_PORT=1025
pnpm run build
PORT=3100 pnpm start &

# 3. Run the tests against it (same DATABASE_URL, so the helpers see the same data)
E2E_BASE_URL=http://localhost:3100 pnpm run test:e2e

# 4. Stop the server, then drop the database
docker compose exec postgres psql -U comeby -d postgres -c "DROP DATABASE comeby_e2e"
```

`NEXT_PUBLIC_APP_URL` must be set before `pnpm run build`, because it is baked into the browser code.

### Rate limits in tests

The app limits sign-ups to 20 per network per day and responses to 5 per device per hour, and those counters live in the database, so they survive between runs.

- The `test` fixture in `tests/e2e/support.ts` gives every test its own fake client address through an `x-forwarded-for` header. Import `test` from there, not from `@playwright/test`, in every new spec.
- Emails from an earlier run stay in Mailpit. When a test uses an address more than once, take `emailIds(address)` first and pass it to `waitForEmail` as `ignore`, or it can pick up an old link.
- On Windows, use `127.0.0.1` in `DATABASE_URL`, `SMTP_HOST` and `MAILPIT_URL`. `localhost` can resolve to IPv6, where Docker resets the connection.
- If counters still get in the way while developing, clear them: `docker compose exec postgres psql -U comeby -c "delete from rate_limits"`.

## Testing things a browser can't reach

Scheduled jobs (reminders, the daily digest, the data purge) have no button. They are covered by unit tests on the handler and integration tests on the queries. To watch one run for real, start the server against a throwaway database and send the job by hand with pg-boss:

```ts
import { PgBoss } from "pg-boss";
const boss = new PgBoss({ connectionString: process.env.DATABASE_URL, schema: "pgboss" });
await boss.start();
await boss.send("guests.reminders-due", {});
await boss.stop();
```

The running server's worker picks it up, and the emails appear in Mailpit.

## What isn't tested yet

No end-to-end test covers: the calendar file and calendar links, the QR code, the CSV export, the RSVP deadline, cover image upload, Google sign-in, Turnstile with real keys, or push notifications. The accessibility spec does not yet cover the host's event dashboard, the edit form, or invites in themes other than the default.

## What CI runs

`.github/workflows/ci.yml`, on every pull request and push to `main`:

1. **check**: install, lint, `pnpm audit` (high severity, production dependencies), a migration drift check (`drizzle-kit check`, then `generate`, and fail if anything changed), typecheck, theme contrast, unit tests with coverage, build.
2. **integration**: the integration suite against a PostgreSQL 18 service.
3. **e2e**: PostgreSQL and Mailpit services, a production build, `pnpm start`, then the Playwright suite including the admin tests. `test-results` is uploaded when it fails. Then, on the same build, the **performance budget** (below); its measurements are uploaded as `perf-budget` every time.
4. **docker**: builds the image to prove the Dockerfile still works. Nothing is pushed.

### Performance budget

`tests/perf/budget.spec.ts` (its own config, `playwright.perf.config.ts`) loads two pages, three times each, in a fresh phone-sized browser throttled like Lighthouse's mobile preset (150 ms round trip, 1.6 Mbit/s, 4x slower CPU): the landing page, and an invite with a cover photo that it creates through the real form. It compares the medians with `tests/perf/budgets.json`:

| Measure | What it counts | Why |
|---|---|---|
| `maxTransferKb`, `maxScriptKb` | Bytes on the wire, and the JavaScript part, for requests sent **before the load event** | After load, Next prefetches the pages behind visible links when the browser is idle. That helps visitors, and whether a run catches it is down to timing |
| `maxFontFiles` | Font files loaded before the load event | The landing page used to download every theme font for the hero and the gallery |
| `maxCls` | Layout shift, to the end of the run | |
| `maxLcpMs` | The largest paint, which must also exist | A page whose main content fades in from transparent has no largest paint at all (Lighthouse: `NO_LCP`); see `animate-settle` in `globals.css`. The ceiling is generous because timing is noisy on shared CI machines; bytes, fonts and layout shift are the strict limits |

Run it locally against a production build, with Mailpit, the same way as the e2e suite:

```bash
pnpm run build && PORT=3100 pnpm start &
E2E_BASE_URL=http://localhost:3100 pnpm run test:perf
```

It prints each page's medians and writes them to `test-results/perf-budget.json`. To raise a budget on purpose, change `budgets.json` in the same commit as the change that needs it, and say in the commit message what grew and why. Keep some headroom (the budgets were set about 15% above the measured medians), so the job fails on a real regression and not on noise.

A full Lighthouse run is not part of CI. To get scores, run Lighthouse's mobile preset against the production build (`pnpm dlx lighthouse@12 <url> --only-categories=performance`). On a local server it answers so fast that all JavaScript runs before the first frame, and the simulated throttling then counts that JavaScript against the largest paint, so local scores read lower than a real phone would see.
