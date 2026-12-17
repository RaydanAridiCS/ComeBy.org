import { LIMITS } from "@/config/limits";
import { eventState } from "@/features/events/state";
import { AppError } from "../errors";
import type { JobQueue } from "../jobs/types";
import type { Repositories } from "../repositories/interfaces";
import type { EventRecord, RsvpRecord } from "../repositories/types";
import { HOUR_MS } from "./deps";
import { queueFollowUp } from "./follow-up";

/*
 * Capacity and the waitlist (ADR 0021). Everything here decides who has a spot, so it only
 * runs inside a transaction that holds the event's row lock (`events.lockById`): two people
 * can then never be given the same spot.
 */

/** How many spots one response takes: the guest and everyone they bring. */
export function spotsFor(response: Pick<RsvpRecord, "plusOnes">): number {
  return 1 + response.plusOnes;
}

/** Whether someone can still be given a spot: the event is on, and guests can see it. */
export function canFillSpots(event: EventRecord, now: Date): boolean {
  const state = eventState(event, now);
  return state === "live" || state === "closed";
}

async function freeSpots(tx: Repositories, event: EventRecord): Promise<number> {
  if (event.capacity === null) return Number.POSITIVE_INFINITY;
  const { guests } = await tx.rsvps.statsByEvent(event.id);
  return event.capacity - guests;
}

/**
 * Whether a guest who says "going" gets a spot or waits for one. `before` is their current
 * response, if they have one. A guest who is going never loses their spot here: when the extra
 * people they ask for don't fit, the change is refused and their answer stays as it was.
 */
export async function placeGuest(
  tx: Repositories,
  event: EventRecord,
  before: RsvpRecord | null,
  plusOnes: number,
): Promise<"going" | "waitlisted"> {
  // Still waiting: they keep their place, and `fillSpots` gives them a spot if one fits now.
  if (before?.status === "waitlisted" && event.capacity !== null) return "waitlisted";
  const held = before?.status === "going" ? spotsFor(before) : 0;
  const wanted = spotsFor({ plusOnes });
  if (wanted <= held) return "going";
  const free = await freeSpots(tx, event);
  if (wanted - held <= free) return "going";
  if (held === 0) return "waitlisted";
  throw new AppError("validation", {
    params: { count: Math.max(0, free) },
    fieldErrors: { plusOnes: "rsvp.notEnoughSpots" },
  });
}

async function giveSpot(tx: Repositories, event: EventRecord, guest: RsvpRecord, now: Date) {
  const startsSoon =
    event.startsAt.getTime() - now.getTime() <= LIMITS.reminderHoursBefore * HOUR_MS;
  const promoted = await tx.rsvps.update(guest.id, {
    status: "going",
    waitlistedAt: null,
    // The "you have a spot" email says when and where, so it stands in for a reminder due now.
    ...(startsSoon ? { reminderSentAt: now } : {}),
  });
  await tx.activity.add({
    eventId: event.id,
    rsvpId: guest.id,
    type: "rsvp_promoted",
    data: { guestName: guest.name },
  });
  return promoted;
}

/**
 * Gives free spots to waiting guests, the longest wait first, skipping anyone who brings more
 * people than there is room for. Returns the guests who moved up; tell them with
 * `tellPromoted` once the transaction has committed.
 */
export async function fillSpots(
  tx: Repositories,
  event: EventRecord,
  now: Date,
): Promise<RsvpRecord[]> {
  if (!canFillSpots(event, now)) return [];
  const waiting = await tx.rsvps.listWaitlisted(event.id);
  if (waiting.length === 0) return [];
  let free = await freeSpots(tx, event);
  const promoted: RsvpRecord[] = [];
  for (const guest of waiting) {
    if (spotsFor(guest) > free) continue;
    promoted.push(await giveSpot(tx, event, guest, now));
    free -= spotsFor(guest);
  }
  return promoted;
}

/** The host lets one waiting guest in, even when that goes over the limit: it's their party. */
export async function promoteByHand(
  tx: Repositories,
  event: EventRecord,
  rsvpId: string,
  now: Date,
): Promise<RsvpRecord | null> {
  const guest = await tx.rsvps.findById(rsvpId);
  if (!guest || guest.eventId !== event.id) throw new AppError("not_found");
  // Someone else's cancellation may have moved them up a moment ago: that's what was asked for.
  if (guest.status !== "waitlisted") return null;
  return giveSpot(tx, event, guest, now);
}

/** Emails each promoted guest who left an address, one job each, so a retry never repeats one. */
export async function tellPromoted(jobs: JobQueue, promoted: RsvpRecord[]): Promise<void> {
  for (const guest of promoted) {
    if (!guest.email) continue;
    await queueFollowUp(jobs, "guest.promoted", { eventId: guest.eventId, rsvpId: guest.id });
  }
}
