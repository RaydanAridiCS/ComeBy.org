# 0022: Comments wall: off by default, only with names shown, deleted with the guest data

**Status:** accepted · 2026-12-17

## Context
Guests ask the same questions in side chats: what to bring, where to park, who can give a ride. A wall on the invite answers them once. It is also the first thing on Comeby that strangers write for other strangers to read, so it brings moderation work and personal data that the rest of the app doesn't have. Guests have no accounts ([ADR 0004](0004-guests-without-accounts.md)).

## Decision
- **The host turns it on.** `events.comments_enabled` is false by default. It only takes effect while the guest list shows names: every comment shows who wrote it, and a host who hides the list has promised guests their names stay private. The service saves it as off when names aren't shown, and the invite checks both (`commentsOn` in `src/server/services/comment.service.ts`).
- **Who can write.** A guest who answered, proven by the same private credential that lets them edit their answer, whatever they answered. The host, from their event page. Nobody else; everyone with the link can read.
- **Plain text.** Up to 300 characters, trimmed, with at most one empty line in a row, drawn as text (React escapes it). No links, images, replies or reactions.
- **Limits.** 5 comments an hour per guest (and per host, per event), and 200 per event, counted under the event's row lock so two comments can't both take the last place.
- **Moderation.** The host can hide a comment (and show it again) or delete it. Anyone can report one; reports are counted once per network, and at 3 the comment is hidden until an operator shows it again or deletes it in `/admin`. The host can't show a comment hidden by reports, but can delete it.
- **Deletion.** A guest's comments are deleted with their response (a foreign key cascade), whether they or the host delete it. The 90-day purge deletes every comment on the event, so the wall is gone with the contact details. Guests can delete a single comment of their own. Comments are in the guest's data download and in the host's account export.

## Consequences
- The wall adds a second public text surface to watch. The report threshold is the same as for events, and operators see hidden comments next to hidden events.
- After the purge, the guests' credentials no longer work, so nobody can post on an old event's wall again.
- Not built: an alert to the host for new comments, and an email to operators when a comment is hidden. The event page shows the wall live, and `/admin` lists what is hidden.
