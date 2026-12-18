# Privacy and data

What Comeby stores about people, how long it keeps it, and how they get it back or deleted. This is the engineering view of the promises made on the public [privacy page](../src/i18n/messages/en.json) (`legal.privacySections`). **If the behaviour described here changes, the privacy page must change in the same pull request, and the other way round.**

Tables and columns are described in [data-model.md](data-model.md).

## What is stored

### About hosts

| Data | Where | Notes |
|---|---|---|
| Name, email, whether the email is verified | `user` | |
| Password | `account.password` | A hash made by Better Auth, never the password itself |
| Google account link, if used | `account` | Provider id and tokens issued by Google |
| Sessions | `session` | Token, expiry, IP address and user agent. Settings shows the browser and operating system so a host can recognise a device; the IP address is stored but not shown |
| Alert preferences | `user_settings` | |
| Push subscriptions | `push_subscriptions` | The browser's push endpoint and keys |
| Events they created | `events` and a cover image in file storage | |

Operators can see a list of hosts (name, email, sign-up date, number of events, whether the email is confirmed or the account suspended) and every event with its invite in the [admin pages](admin.md#the-admin-pages). From guests' responses they see only how many gave each answer.

### About guests

Guests have no account. A response holds:

| Data | Required? | Who can see it |
|---|---|---|
| Name | Always | The host. Other guests too, if the host chose to show names |
| Going / Maybe / Can't go, and number of +1s | Always | The host. Counts are public if the host shows the guest list |
| Whether they are on the waitlist, and since when | When the host set a guest limit and it was full | The host, who sees the order. The guest sees only that they are waiting |
| Phone number | If the host asks for it | The host only |
| Email | Optional | The host only |
| Message to the host | Optional | The host only |
| Answers to the host's questions | If the host asks, and only from guests who are going or might (someone who can't go is not asked, and nothing they send is kept) | The host only |
| Comments on the invite's wall, with their name | Optional, and only when the host turned the wall on and shows names | Everyone with the link. Deleted with the response, and with the 90-day purge. A report keeps a salted hash of the reporter's network until the comment is deleted |

Also stored per response: a SHA-256 hash of the secret that lets the guest edit it (never the secret), and when the reminder was sent.

### Other things that touch personal data

| Data | Where | Notes |
|---|---|---|
| Addresses a host pasted to be nudged | `event_invitees` | People who never used Comeby. Used for one email |
| Activity timeline | `event_activity` | Includes guest names, for example "Ahmad is going" |
| Do-not-email list | `email_suppressions` | Lower-cased address and the reason |
| Abuse reports | `reports` | The reason, optional free text, and a keyed hash of the reporter's network. No name or IP |
| Rate-limit counters | `rate_limits` | Keys built from keyed hashes of the network or device. No raw IP |
| Emails waiting to be sent, and recently sent | `pgboss` job tables | The full message and the recipient's address |
| Operator actions | `admin_audit_log` | The operator's email, the title and link of the event, and for a suspension or a deleted account the host's email |
| Suspension | `user.suspended_at`, `events.suspended_at` | When an operator suspended the host. Cleared when it is lifted |

Cookies: one session cookie for signed-in hosts, one cookie per invite holding the guest's edit credential, one random device id used only for rate limiting, and, for hosts, `comeby_first_event_tip`, which remembers that the tip on the first new-event form was closed (no personal data, one year). All are `httpOnly`. There are no advertising or tracking cookies.

In the browser, for anyone who uses the light and dark switch: local storage keeps that choice (`comeby:appearance`, the word `light`, `dark` or `device`).

On the landing page and the occasion pages, pressing "Make this invite" or "Use these words" keeps the event name, the look and the borrowed text in local storage (`comeby:event-draft`) so the new-event form can open with them after sign-up. Nothing typed there is sent to us before the event is created. It is removed when the host creates an event, and ignored and removed if it is older than 24 hours.

For hosts only: local storage remembers when the offer to add Comeby to the home screen was dismissed (`comeby:install-offer-dismissed`, a timestamp, 60 days), and a service worker is registered for push and the offline page. The worker keeps no cache and stores no data ([ADR 0019](adr/0019-service-worker-network-only.md)). Guests get neither.

IP addresses are never written to the application tables in the clear, with one exception: Better Auth records the IP address and user agent on each host session.

## How long it is kept

| Data | Kept until |
|---|---|
| Guest phone numbers and emails | 90 days after the event ends, then deleted automatically |
| Pasted invitee addresses | The same 90-day purge |
| Comments on the wall, and their reports | The same 90-day purge, or earlier when the guest's response is deleted, the comment is deleted, or the wall's event is deleted |
| Guest names, answers, messages, +1s | The host deletes the response, the event or their account, or the guest deletes their own response |
| Events | The host deletes them or their account |
| Host account data | The host deletes the account |
| Sent email jobs | 24 hours |
| Rate-limit counters | Their window ends (an hour or a day); cleaned hourly |
| Do-not-email list | Indefinitely. This is deliberate: forgetting an opt-out would mean emailing the person again |
| Operator audit log | Indefinitely, including the email of a host who was suspended or whose account an operator deleted, so that a repeat can be recognised |
| Database backups | 30 days at most. This is an operations setting, not code: see [operations.md](operations.md#backups) |

### The 90-day purge

The job `privacy.purge-guest-data` runs every day at 03:30 UTC. For every event that ended more than 90 days ago (`LIMITS.guestDataRetentionDays`), or was cancelled and not touched for 90 days, and has not been purged yet, it:

1. sets `phone` and `email` to null on every response,
2. overwrites each response's edit-token hash with the word `purged`,
3. deletes the event's pasted invitee addresses,
4. deletes every comment on the event's wall, and with them their reports,
5. stamps `events.guest_data_purged_at`.

Consequences worth knowing:

- Guests' edit links and cookies for that event stop working, so after the purge a guest can no longer change, download or delete their response themselves. The host still can delete it.
- Names, messages and answers are **not** purged. Only contact details and comments are.
- A purged event has no wall any more, even if the host left it switched on.
- An event with no end time is treated as ending 6 hours after it starts (`eventEndSql` in `src/server/repositories/drizzle/event.repository.ts`, and `isEventOver` in the event service).
- The nudge cannot be sent for a purged event.

## What guests can do themselves

On the invite page, from the device they responded on, or after opening the private link in their confirmation email:

- **Change** their response, while the event is still accepting responses.
- **Download** it: `GET /api/rsvp/export?event=<id>` returns a JSON file with the event title and time, everything stored about their own response, and their own comments. Nothing about other guests.
- **Delete** it. This works even after the event ended, was cancelled or was hidden. Deleting removes the response row and the guest's comments, and also strips the guest's name from the host's activity timeline; the entries stay, without a name. If they had left an email they get a short confirmation.

- **Delete a comment** of their own on the wall, one at a time, whatever state the event is in.

Download and delete together are limited to 10 requests per response per hour.

When a **host** removes a response, the guest's name stays in the timeline entry that records the removal.

## What hosts can do themselves

From settings:

- **Download everything**: `GET /api/account/export` builds a JSON file with their profile, settings, events, pasted invitee addresses and every response to their events. It is generated on request and never stored, because a stored file would be publicly reachable in the bucket ([ADR 0014](adr/0014-storage-adapter.md)). Limited to 5 a day. It does not include guests' edit secrets.
- **Delete the account**: removes the user, and by cascade their sessions, settings, push subscriptions, events, and each event's responses, invitees, activity and reports. Cover images are deleted from storage first.
- Change name, email and password, and sign out other devices.

From an event's dashboard: export responses as CSV, remove a response, delete the event.

## Who else processes data

- The **email provider** (Resend, or an SMTP provider) receives every outgoing email.
- **Cloudflare** proxies all traffic, stores cover images (R2) and, when enabled, runs Turnstile on forms.
- The **error-reporting server** (a hosted Sentry project for comeby.org), when configured, receives scrubbed error reports with no personal data.
- **UptimeRobot** requests the two health-check addresses every few minutes. It sees no user data.
- **Umami** analytics, when configured, is self-hosted and cookie-less. It records the page's path without its query string, because some links carry a secret there (a password reset, an unsubscribe link).
- **Google**, only for hosts who choose "Sign in with Google".

Nothing is shared with advertisers, and there is no code that could: no ad SDKs, no third-party trackers, and the Content-Security-Policy blocks third-party scripts.

## Requests the app can't handle by itself

The privacy page (section 8, "Your rights") gives **hello@comeby.org** for anything the screens don't cover. The address lives in `SITE.contactEmail` (`src/config/site.ts`), and the privacy page turns it into a mail link; change both places if it ever changes. It is on the privacy page and behind "Send feedback" in the dashboard (the avatar menu and the footer of every dashboard page), not in the public site footer.

If someone writes in asking for something the screens don't cover:

- A guest who lost their device and left no email cannot prove which response is theirs. Ask the host to remove it, or remove it by id in the database after confirming the details with the requester.
- To remove someone from pasted invitee addresses before the purge: `delete from event_invitees where email = '<lower-cased address>'`.
- A suspended host can't sign in, so they can't download or delete their data themselves. They still have the right to both: confirm it's them by email, then lift the suspension for as long as it takes, or delete the account from its page under `/admin/hosts`, which also removes the cover images. The audit entry stays.
- To stop all email to an address: add it to `email_suppressions` ([operations.md](operations.md#routine-tasks)).

## Known gaps

- There is no host-facing way to shorten or extend the 90-day period for one event.
- Guest names in old events are kept until the host deletes them.
