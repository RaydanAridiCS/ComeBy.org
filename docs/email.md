# Email

Comeby sends email for three reasons: things a person asked for (confirm your address, your RSVP receipt), updates about an event a guest responded to, and alerts for hosts. It never sends marketing.

## How an email is sent

1. A service or server action builds a template from `src/emails/templates.tsx` and calls `queueEmail(jobs, to, email, options)` (`src/server/services/email.service.ts`).
2. `queueEmail` renders the template to HTML **and** plain text straight away, then queues an `email.send` job with the result.
3. The worker checks the suppression list. If the address may receive this category of email, it hands the message to the provider chosen by `EMAIL_PROVIDER`.
4. A failed send is retried up to three times with backoff. The finished job is deleted after 24 hours.

Because the email is rendered before it is queued, a retry sends exactly the same content.

## Providers

`EMAIL_PROVIDER` picks one (`src/server/adapters/email/index.ts`):

| Value | What it does | Use for |
|---|---|---|
| `console` (default) | Logs the subject and the first 500 characters of the text. Sends nothing | Quick local work |
| `smtp` | Any SMTP server, through nodemailer. Port 465 uses TLS from the start | Mailpit in development and tests; Amazon SES or similar in production |
| `resend` | The Resend API | Production |

Adding a provider means implementing `EmailSender` (one `send` method) and adding a case to `getEmailSender`. See [ADR 0013](adr/0013-email-adapter-and-suppression.md).

A message (`EmailMessage`) can carry `attachments`: a filename, the content as a string, and a content type. They travel in the `email.send` job, so they must be small text files; today the only one is the calendar file on an RSVP confirmation, which stays in the job for its 24 hours with the rest of the email. SMTP passes them to nodemailer as they are, Resend gets the bytes (it reads a string as base64), and the console provider logs the file names.

## Templates

All twelve live in `src/emails/templates.tsx` and share `src/emails/layout.tsx` (logo, accent bar, footer). Text comes from the `emails` namespace of the message catalogue.

**Looks.** Every email is a light email: mail apps handle dark backgrounds badly, and the layout tells them it's designed for light mode (`color-scheme` meta tags) so they don't invert it on their own. It also has a viewport tag, so phone mail apps show it at phone size. Buttons are pills at least 48 px tall; the unsubscribe link sits on a 44 px line.

**Themes.** The five guest emails about one event (`rsvpConfirmation`, `eventUpdated`, `eventCancelled`, `guestReminder`, `guestNudge`) take the event's theme: the accent bar, the button, the quote's edge and the "When / Where" tint come from `emailPalette(theme)` in `src/emails/palette.ts`. Light themes use their accent, darkened if white text wouldn't read on it; the two dark themes (Midnight, Cyber) use their night-sky colour for the bar and button, with the neon as the button label. Host and account emails keep Comeby's Cobalt (`COMEBY_PALETTE`). `pnpm run check:contrast` checks every theme's email colours too.

**Calendar file.** A Going or Maybe confirmation for an event that is still on carries the event as an `.ics` file (`eventCalendarFile` in `src/lib/calendar.ts`, the same file as the invite's "Add to calendar" download), and its text says so. A decline gets none.

**Footer.** Each email says why it was sent: "activity on comeby.org" in general, and for the nudge, that the host asked us to remind them (the host typed the address in).

| Template | Sent to | When | Category |
|---|---|---|---|
| `verifyEmail` | Host | Sign-up, and sign-in with an unverified address | transactional |
| `changeEmailConfirm` | Host (current address) | Asking to change email; the new address then gets a verification email | transactional |
| `resetPassword` | Host | Forgot password | transactional |
| `rsvpConfirmation` | Guest | Responding with an email, or changing the email on a response. Contains the private edit link | transactional |
| `rsvpDeleted` | Guest | Deleting their own response | transactional |
| `guestPromoted` | Guest | They moved up from the waitlist, by themselves or because the host let them in. Carries the calendar file | transactional |
| `eventHiddenAlert` | Operators | An event was hidden after reports | transactional |
| `hostRsvpAlert` | Host | A guest responded or changed their answer | host-alert |
| `hostDigest` | Host | Daily summary | host-alert |
| `eventUpdated` | Guests | Time, place or details changed | guest-update |
| `eventCancelled` | Guests | Event cancelled | guest-update |
| `guestReminder` | Guests | In the 24 hours before the event | guest-update |
| `guestNudge` | "Maybe" guests and pasted addresses | The host's one-time nudge | guest-update |

## Categories, unsubscribes and the suppression list

Every email has a category (`EmailCategory` in `src/server/services/suppression.service.ts`). The category decides who can stop it:

| Category | Carries an unsubscribe link | Stopped by an unsubscribe | Stopped by a bounce or complaint |
|---|---|---|---|
| `transactional` | No | No | Yes |
| `guest-update` | Yes | Yes | Yes |
| `host-alert` | Yes | Yes (see below) | Yes |

What an unsubscribe does depends on who clicks it:

- **A guest** is added to the `email_suppressions` table with reason `unsubscribed`. They still get emails they ask for directly, such as an RSVP receipt.
- **A host** is not added to the list. Their email alerts are switched to "off" in settings, and they can switch them back on.

Hard bounces and spam complaints add the address with reason `bounced` or `complained`. Those addresses never receive any email again, not even a password reset.

The list is keyed by lower-cased address and is kept after guest data is purged. Otherwise an opt-out would be forgotten.

### Unsubscribe links

Guest-update and host-alert emails carry two things:

- A link in the body to `/unsubscribe?t=<token>`, which shows a confirmation page.
- `List-Unsubscribe` and `List-Unsubscribe-Post` headers pointing at `/api/unsubscribe?t=<token>`, so mail apps can show their own "Unsubscribe" button (one-click, RFC 8058). A `POST` there unsubscribes immediately; a `GET` redirects to the confirmation page.

The token is `<scope>.<base64url email>.<HMAC>`, signed with `BETTER_AUTH_SECRET` (`src/server/security/unsubscribe-token.ts`). It is stateless, so nothing is stored when an email is sent, and nobody can unsubscribe an address they didn't receive mail for. Rotating the secret invalidates links in emails already sent.

### Bounce and complaint webhooks

`POST /api/email/webhook/<provider>` (`src/app/api/email/webhook/[provider]/route.ts`):

| Provider | Turned on by | Authentication | Acts on |
|---|---|---|---|
| `resend` | `RESEND_WEBHOOK_SECRET` | Svix signature headers, 5-minute tolerance | `email.complained`, and `email.bounced` unless the bounce type is `transient` |
| `generic` | `EMAIL_WEBHOOK_SECRET` | `Authorization: Bearer <secret>` | `{ "type": "bounced" \| "complained", "email": "..." }` |

A provider whose secret isn't set answers 404, as if the route didn't exist. Events the app doesn't act on (delivered, opened, transient bounces) are acknowledged with 200. Bodies over 100 KB are refused.

To set up Resend: create a webhook pointing at `https://comeby.org/api/email/webhook/resend`, subscribe it to `email.bounced` and `email.complained`, and put its signing secret in `RESEND_WEBHOOK_SECRET`.

Without a webhook, bounces are never recorded and the app keeps emailing dead addresses, which hurts sender reputation.

## Limits that involve email

From `src/config/limits.ts`:

- 5 update emails ("changed" or "cancelled") per event.
- 1 nudge per event, to "maybe" guests plus up to 100 pasted addresses.
- 1 reminder per guest, not sent to anyone who responded in the last 2 hours. A guest who moves up from the waitlist in the last 24 hours counts as reminded: their "you have a spot" email has the same details.
- 1 "you have a spot" email each time a guest moves up from the waitlist. One job per guest, so a retry can't repeat it for someone else.
- 50 instant alert emails per host per day; after that the daily digest covers the rest.

## Working on emails locally

- With `EMAIL_PROVIDER=smtp` and `docker compose up -d`, every email lands in Mailpit at http://localhost:8025. This is how the end-to-end tests read confirmation links.
- `pnpm exec tsx scripts/send-test-email.ts you@example.com` sends one plain test email through Resend, to check an API key and sender domain. It only tests Resend, and it reads `.env.local` then `.env`.
- Unit tests for unsubscribe links, headers and categories are in `tests/unit/email-compliance.test.tsx`; the theme palettes, the calendar attachment and the nudge's footer in `tests/unit/themed-emails.test.tsx`.

## Things emails don't do yet

- The update and reminder emails have no calendar file (a changed time means the guest updates their calendar by hand).
- Fonts are the mail app's own sans-serif; the invite's display fonts aren't loaded.
- There is no welcome email for new hosts.
- The language is fixed to English (`lang="en"`), like the rest of the app.
