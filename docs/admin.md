# Operator guide

Operators are the people who run comeby.org: they see how it is doing and review what gets reported. This page explains how someone becomes one and what the admin pages do.

## Becoming an operator

1. Create an ordinary host account and confirm its email.
2. Add that email to the `ADMIN_EMAILS` environment variable (comma-separated, case doesn't matter) and restart the app.
3. Open `/admin`.

Both conditions must hold: the address is on the list **and** the account's email is verified. Signing up with a listed address doesn't help until the confirmation link in that inbox has been clicked.

Everyone else, signed in or not, sees the ordinary "not found" page at `/admin` and every page under it. Operators also get an "Admin" link in the menu behind their picture; nobody else does.

The list lives only in the server's environment, so the public code doesn't say who the operators are. Whoever gets into an operator's account gets these pages too: give that account a password used nowhere else, or sign in with a Google account that has two-step verification.

To remove an operator, take their address out of `ADMIN_EMAILS` and restart. The reasoning behind this design is in [ADR 0010](adr/0010-operators-by-email-allowlist.md).

## The admin pages

| Page | What it shows |
|---|---|
| `/admin` | How many hosts, events and responses there are, how many are from the last 7 days, and how much is waiting for review |
| `/admin/hosts` | Everyone with an account, newest first, 50 to a page: name, email, sign-up date, number of events, and whether the email is unconfirmed or the host suspended |
| `/admin/hosts/<id>` | One host and their events, with **Suspend host** (or **Lift suspension**) and **Delete account** |
| `/admin/events` | Every event, newest first, 50 to a page: its invite in small, title, host, dates, how many are going, maybe or can't go, and whether it is hidden or cancelled |
| `/admin/events/<id>` | One event: the invite as guests see it, the counts, the host, with **View invite**, **Hide** (or **Show again**) and **Delete** |
| `/admin/moderation` | What was reported or hidden, and the actions ([below](#the-moderation-page)) |

Guests appear as counts only. Their phone numbers, emails and messages are promised to the host alone (the privacy page says so), so no admin page shows them.

**Delete account** removes the host for good: sessions, settings, events, every response and comment, and the cover images. Nobody is told, and it can't be undone, so suspend first when you are not sure. An operator's account, your own included, can't be suspended or deleted here.

## How an event gets reported

Every invite page has a report button. A report has a reason (spam, scam, inappropriate, other) and optional details.

- One network can report a given event once, and can file at most 10 reports a day.
- The **third** report on an event hides it automatically. Guests who open the link then see an "under review" page, nobody can respond, and the nudge and reminders stop.
- When an event is hidden, every address in `ADMIN_EMAILS` gets an email with the event title, the number of reports and a link to `/admin/moderation`.

The host is not told who reported them, and reports store only a keyed hash of the reporter's network.

## The moderation page

`/admin/moderation` has four parts.

**The queue** lists up to 100 events that have at least one report or are hidden. Hidden events come first, then the most-reported. Each row shows:

- the event title and its link,
- the host's name and email,
- how many reports, broken down by reason,
- the three most recent pieces of free text reporters wrote,
- whether the event is currently hidden.

For each event there are three actions:

| Action | What it does | When to use it |
|---|---|---|
| **Restore** | Deletes the event's reports, sets the count back to zero and shows the event again | The reports were a mistake, or were themselves abuse |
| **Delete** | Deletes the event for good, with its responses, timeline and cover image | The event really is spam, a scam or otherwise breaks the terms |
| **Suspend host** | Stops the person, not only this event (see below) | They keep doing it, or the event is bad enough that you don't want to wait for the next one |

Delete cannot be undone, and the host is not notified by the app.

**Hidden comments** lists up to 100 comments that three different networks reported, newest first: who wrote it, on which event, when it was hidden, and the text itself. **Show again** deletes its reports and puts it back on the invite; **Delete** removes it for good. The host can delete such a comment too, but can't show it again. No email goes out when a comment is hidden, so look at this list when you look at the queue.

**Suspended hosts** lists everyone who is suspended now, since when, and a button to lift it.

**Recent actions** shows the last 30 operator actions: who did what to which event, and when (UTC).

## Suspending a host

Suspending takes effect at once and can be undone:

- They are signed out on every device and can't sign in again. The sign-in page tells them the account is suspended and to write to hello@comeby.org. The app sends them no email about it, so write to them yourself if they should know why.
- All their invites, also the ones nobody reported, show "under review". Nobody can respond to them.
- No alerts, summaries, updates or reminders go out, to the host or to their guests.

**Lift suspension** brings all of it back. An event that was hidden for its own reports stays hidden until you restore it, and restoring one while its host is suspended doesn't show it yet.

Suspending deletes nothing. Delete the reported event as well if it should be gone. You can't suspend yourself or another operator: their events don't offer the button.

The button is on events in the queue and on the host's own page (`/admin/hosts/<id>`).

## The audit log

Every event you hide, restore or delete, every suspension, lifted suspension and deleted account, and every comment you show again or delete is written to the `admin_audit_log` table in the same transaction as the action: the operator's id and email, the action, and a copy of the event's id, title and link. A suspension and a deleted account also keep the host's email. The copies are there because a deleted event or account no longer exists to look up. Entries are kept indefinitely, and survive the operator's own account being deleted.

## What operators cannot do

- **Keep someone out for good.** A suspended person can make a new account with another address.
- **See or edit guests' responses.** The admin pages show how many there are, not what they say.
- **Edit someone's event.** Hide or delete it, or write to the host.

Act through these pages and not in the database: the public event is cached, and a change made straight in the database does not clear that cache, so an invite could stay visible until the cached copy expires.

## Suggested routine

- Act on "event hidden" emails the same day. A hidden event is offline for a real host until someone looks.
- Glance at the queue weekly for events with one or two reports that never reached three, and at hidden comments.
- When deleting for a scam, suspend the host first: the suspension records their email, while deleting alone doesn't say who created the event.
