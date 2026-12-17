# 0021: Guest limit and waitlist: the oldest guest who fits moves up

**Status:** accepted · 2026-12-17

## Context
Hosts asked for "only 20 spots". Until now the only cap was the platform's 200 responses per event. A limit needs a waitlist, or the 21st guest just meets a closed door, and a waitlist needs rules for who moves up, what counts as a spot, and what happens when two people answer at the same moment. Guests have no accounts ([ADR 0004](0004-guests-without-accounts.md)) and many leave no email, so not everyone can be told.

## Decision
- **What a spot is.** `events.capacity` counts the people who are going and the people they bring. "Maybe" takes no spot. Null means no limit.
- **Waiting is a status.** A guest who says "going" while there's no room for them and their +1s is stored as `waitlisted`, with `waitlisted_at` as their place. On the form it is still "going"; the invite says they're waiting. An edit keeps their place; saying maybe or can't go takes them off, and coming back puts them at the end.
- **Who moves up.** When room appears, the guest who has waited longest and fits takes it, and the next who fits after them, and so on. A guest who brings more people than there is room for is skipped, not blocked on: one empty spot should not stay empty because the first in line is four people.
- **Nobody loses a spot.** Lowering the limit keeps everyone who is going. A going guest who asks to bring more people than fit gets an error on the +1s and keeps their answer.
- **What makes room.** A guest says maybe or can't go, brings fewer people, deletes their response, or is removed by the host; the host raises or removes the limit. Every one of these, and every new answer, runs `fillSpots` (`src/server/services/waitlist.ts`). A new answer runs it first, so a newcomer never takes a spot that a waiting guest fits.
- **One lock.** Every change that decides who has a spot holds the event's row lock (`events.lockById`, `SELECT … FOR UPDATE`) for its whole transaction, and reads the response again after taking it. That includes editing an answer, which took no lock before. The lock order is always the event row, then responses.
- **The host decides by hand too.** The waitlist is shown in order. "Let in" gives a guest a spot even over the limit; there is no reordering.
- **Telling people.** Each promoted guest with an email gets one `guest.promoted` job, queued after the transaction commits. The handler checks they still have the spot. A guest without an email sees it when they open the invite again, and the form tells them so before they join.
- **Only while it matters.** Nobody moves up once the event has ended, is cancelled, or is hidden. A spot freed meanwhile is filled by the next answer after it is visible again.

## Consequences
- Simultaneous answers can't go over the limit (`tests/integration/waitlist.test.ts`), at the price of answers to one event being written one at a time. An event takes at most 200 responses, so the queue is short.
- "Oldest who fits" means the order shown to the host is the order of asking, not always the order of getting in. The host's list says "the first person here who fits".
- The guest sees how many spots are left only when the host shows the guest count; with the list hidden they only learn whether it is full.
- A guest who moves up in the last 24 hours gets no separate reminder: the "you have a spot" email carries the same details.
