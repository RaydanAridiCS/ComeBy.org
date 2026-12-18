import { isValidPhoneNumber } from "libphonenumber-js/min";
import { LIMITS } from "@/config/limits";
import { type EventState, eventState, isHidden } from "@/features/events/state";
import type { RsvpFormValues } from "@/features/rsvp/schema";
import { AppError, LimitReachedError } from "../errors";
import type { Repositories } from "../repositories/interfaces";
import type { EventRecord, RsvpRecord } from "../repositories/types";
import { randomToken, safeEqualHex, sha256 } from "../security/crypto";
import { signalDashboards } from "./dashboard-signal";
import { DAY_MS, HOUR_MS, type ServiceDeps } from "./deps";
import { queueFollowUp } from "./follow-up";
import { canFillSpots, fillSpots, placeGuest, promoteByHand, tellPromoted } from "./waitlist";

/** Why an event isn't accepting responses right now, or null when it is. */
export function rsvpBlockReason(
  event: Pick<
    EventRecord,
    "status" | "rsvpClosed" | "rsvpDeadline" | "startsAt" | "endsAt" | "hiddenAt" | "suspendedAt"
  >,
  now: Date,
): Exclude<EventState, "live"> | null {
  const state = eventState(event, now);
  return state === "live" ? null : state;
}

/**
 * Applies the event's own rules to a response: phone required/hidden, messages
 * allowed, +1 limits, required and valid custom answers. Returns clean values.
 */
export function applyEventRules(event: EventRecord, values: RsvpFormValues): RsvpFormValues {
  const fieldErrors: Record<string, string> = {};

  let phone = event.phoneMode === "hidden" ? "" : values.phone;
  if (event.phoneMode === "required" && !phone) fieldErrors.phone = "rsvp.phoneRequired";
  if (phone && !isValidPhoneNumber(phone)) fieldErrors.phone = "rsvp.phoneInvalid";
  if (fieldErrors.phone) phone = "";

  // Someone who can't come is asked for a name, the phone (as the host set it) and a
  // message, never the custom questions: nothing is required of them, and nothing is kept.
  const declining = values.status === "not_going";
  const answers: Record<string, string> = {};
  for (const question of declining ? [] : event.customQuestions) {
    const answer = (
      Object.hasOwn(values.answers, question.id) ? (values.answers[question.id] ?? "") : ""
    ).trim();
    if (!answer) {
      if (question.required) fieldErrors[`answers.${question.id}`] = "rsvp.answerRequired";
      continue;
    }
    if (question.type === "choice" && !question.choices?.includes(answer)) {
      fieldErrors[`answers.${question.id}`] = "rsvp.answerRequired";
      continue;
    }
    answers[question.id] = answer;
  }

  if (Object.keys(fieldErrors).length > 0) throw new AppError("validation", { fieldErrors });

  const going = values.status === "going";
  return {
    ...values,
    phone,
    message: event.allowMessage ? values.message : "",
    plusOnes: going && event.allowPlusOnes ? Math.min(values.plusOnes, event.maxPlusOnes) : 0,
    answers,
  };
}

/** The guest's private edit credential: "<rsvpId>.<secret>". */
export type RsvpCredential = { rsvpId: string; token: string };

export function formatCredential(credential: RsvpCredential): string {
  return `${credential.rsvpId}.${credential.token}`;
}

export function parseCredential(value: string | undefined | null): RsvpCredential | null {
  if (!value) return null;
  const [rsvpId, token] = value.split(".");
  if (!rsvpId || !token) return null;
  return { rsvpId, token };
}

/** The guest's own response, when the credential is theirs and for this event. */
export async function guestByCredential(
  repos: Repositories,
  eventId: string,
  credential: RsvpCredential | null,
): Promise<RsvpRecord | null> {
  if (!credential) return null;
  const rsvp = await repos.rsvps.findById(credential.rsvpId).catch(() => null);
  if (!rsvp || rsvp.eventId !== eventId) return null;
  if (!safeEqualHex(rsvp.editTokenHash, sha256(credential.token))) return null;
  return rsvp;
}

export function createRsvpService(deps: ServiceDeps) {
  const { repos, transaction, jobs, now } = deps;

  const findByCredential = (eventId: string, credential: RsvpCredential | null) =>
    guestByCredential(repos, eventId, credential);

  /** The event, when it takes answers right now; otherwise the error that says why not. */
  function assertOpen(event: EventRecord | null): EventRecord {
    if (!event || isHidden(event)) throw new AppError("not_found");
    const blocked = rsvpBlockReason(event, now());
    if (blocked === "cancelled") throw new AppError("event_cancelled");
    if (blocked) throw new AppError("rsvp_closed");
    return event;
  }

  async function limitGuestRequests(rsvpId: string): Promise<void> {
    const hits = await repos.rateLimits.hit(`guest-data:${rsvpId}`, HOUR_MS, now());
    if (hits > LIMITS.guestDataRequestsPerHour) throw new AppError("rate_limited");
  }

  /**
   * The one place a response is deleted. When the guest does it themselves, their name is
   * also wiped from the host's timeline (the entries survive, nameless). A spot that comes
   * free goes to the waitlist.
   */
  async function removeResponse(rsvp: RsvpRecord, options: { bySelf: boolean }): Promise<void> {
    const promoted = await transaction(async (tx) => {
      const event = await tx.events.lockById(rsvp.eventId);
      // Deleted a moment ago by another request: that one filled the spot.
      if (!event || !(await tx.rsvps.findById(rsvp.id))) return [];
      if (options.bySelf) await tx.activity.scrubGuestName(rsvp.id);
      await tx.activity.add({
        eventId: rsvp.eventId,
        type: "rsvp_removed",
        data: options.bySelf ? { bySelf: true } : { guestName: rsvp.name },
      });
      await tx.rsvps.delete(rsvp.id);
      return fillSpots(tx, event, now());
    });
    await signalDashboards(repos, rsvp.eventId);
    await tellPromoted(jobs, promoted);
  }

  return {
    findByCredential,

    /**
     * Whether one more confirmation email may go out for this response. Each one goes to the
     * address the guest typed, so without a cap, changing the address again and again would
     * turn the form into a way to send mail to anyone.
     */
    async mayEmailConfirmation(eventId: string, rsvpId: string): Promise<boolean> {
      const forResponse = await repos.rateLimits.hit(`rsvp-email:${rsvpId}`, DAY_MS, now());
      if (forResponse > LIMITS.confirmationEmailsPerResponsePerDay) return false;
      const forEvent = await repos.rateLimits.hit(`rsvp-email-event:${eventId}`, DAY_MS, now());
      return forEvent <= LIMITS.confirmationEmailsPerEventPerDay;
    },

    /**
     * Creates a response, or updates the guest's existing one when they hold a valid
     * edit credential. `deviceKey` identifies the device for rate limiting, and `networkKey`
     * the network, which a browser can't change by dropping its cookie.
     */
    async submit(input: {
      eventId: string;
      values: RsvpFormValues;
      credential: RsvpCredential | null;
      deviceKey: string;
      networkKey?: string;
    }): Promise<{ rsvp: RsvpRecord; credential: RsvpCredential; created: boolean }> {
      const event = assertOpen(await repos.events.findById(input.eventId));
      const values = applyEventRules(event, input.values);

      const hits = await repos.rateLimits.hit(
        `rsvp:${event.id}:${input.deviceKey}`,
        HOUR_MS,
        now(),
      );
      if (hits > LIMITS.responsesPerDevicePerEventPerHour) {
        throw new LimitReachedError(
          "responsesPerDevicePerEventPerHour",
          LIMITS.responsesPerDevicePerEventPerHour,
        );
      }
      if (input.networkKey) {
        const fromNetwork = await repos.rateLimits.hit(
          `rsvp:${event.id}:net:${input.networkKey}`,
          HOUR_MS,
          now(),
        );
        if (fromNetwork > LIMITS.responsesPerNetworkPerEventPerHour) {
          throw new LimitReachedError(
            "responsesPerNetworkPerEventPerHour",
            LIMITS.responsesPerNetworkPerEventPerHour,
          );
        }
      }

      const held = await findByCredential(event.id, input.credential);
      const token = randomToken();
      const { rsvp, before, promoted } = await transaction(async (tx) => {
        // Everyone who answers takes the event's row lock, so two guests can't both take the
        // last spot. What was read before the lock may be out of date: read it again.
        const locked = assertOpen(await tx.events.lockById(event.id));
        // Waiting guests come first, also for a spot that came free while nobody could take it.
        const promoted = await fillSpots(tx, locked, now());
        const before = held ? await tx.rsvps.findById(held.id) : null;

        const status =
          values.status === "going"
            ? await placeGuest(tx, locked, before, values.plusOnes)
            : values.status;
        const fields = {
          status,
          name: values.name,
          phone: values.phone || null,
          email: values.email || null,
          message: values.message || null,
          plusOnes: values.plusOnes,
          answers: values.answers,
          waitlistedAt: status === "waitlisted" ? (before?.waitlistedAt ?? now()) : null,
        };

        if (before) {
          const updated = await tx.rsvps.update(before.id, fields);
          await tx.activity.add({
            eventId: event.id,
            rsvpId: before.id,
            type: "rsvp_updated",
            data: { guestName: updated.name, from: before.status, to: updated.status },
          });
          // Their change may have made room: for others, or for themselves if they bring fewer.
          const movedUp = await fillSpots(tx, locked, now());
          const current = movedUp.find((guest) => guest.id === updated.id) ?? updated;
          return { rsvp: current, before, promoted: [...promoted, ...movedUp] };
        }

        const count = await tx.rsvps.countByEvent(event.id);
        if (count >= LIMITS.responsesPerEvent) {
          throw new LimitReachedError("responsesPerEvent", LIMITS.responsesPerEvent);
        }
        const created = await tx.rsvps.create({
          ...fields,
          eventId: event.id,
          editTokenHash: sha256(token),
        });
        await tx.activity.add({
          eventId: event.id,
          rsvpId: created.id,
          type: "rsvp_created",
          data: { guestName: created.name, to: created.status },
        });
        return { rsvp: created, before, promoted };
      });

      await signalDashboards(repos, event.id);
      await tellPromoted(jobs, promoted);
      if (!before) {
        await queueFollowUp(jobs, "host.rsvp-alert", {
          eventId: event.id,
          rsvpId: rsvp.id,
          kind: "created",
        });
      } else if (before.status !== rsvp.status) {
        await queueFollowUp(jobs, "host.rsvp-alert", {
          eventId: event.id,
          rsvpId: rsvp.id,
          kind: "updated",
          from: before.status,
        });
      }
      const credential = before && input.credential ? input.credential : { rsvpId: rsvp.id, token };
      return { rsvp, credential, created: !before };
    },

    /** Host removes a response (spam or mistakes). */
    async removeByHost(hostId: string, eventId: string, rsvpId: string): Promise<void> {
      const event = await repos.events.findById(eventId);
      if (!event) throw new AppError("not_found");
      if (event.hostId !== hostId) throw new AppError("forbidden");
      const rsvp = await repos.rsvps.findById(rsvpId);
      if (!rsvp || rsvp.eventId !== eventId) throw new AppError("not_found");
      await removeResponse(rsvp, { bySelf: false });
    },

    /** Host gives one waiting guest a spot, full or not. They get an email if they left one. */
    async promoteByHost(hostId: string, eventId: string, rsvpId: string): Promise<void> {
      const promoted = await transaction(async (tx) => {
        const event = await tx.events.lockById(eventId);
        if (!event) throw new AppError("not_found");
        if (event.hostId !== hostId) throw new AppError("forbidden");
        if (event.status === "cancelled") throw new AppError("event_cancelled");
        if (!canFillSpots(event, now())) throw new AppError("rsvp_closed");
        return promoteByHand(tx, event, rsvpId, now());
      });
      if (!promoted) return;
      await signalDashboards(repos, eventId);
      await tellPromoted(jobs, [promoted]);
    },

    /**
     * A guest deletes their own response with their private credential. Works even after
     * the event has ended, is cancelled or hidden. Returns the address the response left
     * (if any) so the caller can send the confirmation.
     */
    async deleteByGuest(input: {
      eventId: string;
      credential: RsvpCredential | null;
    }): Promise<{ email: string | null }> {
      const rsvp = await findByCredential(input.eventId, input.credential);
      if (!rsvp) throw new AppError("not_found");
      await limitGuestRequests(rsvp.id);
      await removeResponse(rsvp, { bySelf: true });
      return { email: rsvp.email };
    },

    /** Everything stored about one guest's own response, and nothing about anyone else. */
    async exportForGuest(input: { eventId: string; credential: RsvpCredential | null }) {
      const rsvp = await findByCredential(input.eventId, input.credential);
      if (!rsvp) throw new AppError("not_found");
      await limitGuestRequests(rsvp.id);
      const event = await repos.events.findById(input.eventId);
      if (!event) throw new AppError("not_found");
      return {
        event: {
          title: event.title,
          startsAt: event.startsAt.toISOString(),
          timezone: event.timezone,
        },
        response: {
          status: rsvp.status,
          name: rsvp.name,
          phone: rsvp.phone,
          email: rsvp.email,
          message: rsvp.message,
          plusOnes: rsvp.plusOnes,
          answers: event.customQuestions
            .filter((question) => rsvp.answers[question.id])
            .map((question) => ({ question: question.label, answer: rsvp.answers[question.id] })),
          waitingSince: rsvp.waitlistedAt?.toISOString() ?? null,
          submittedAt: rsvp.createdAt.toISOString(),
          updatedAt: rsvp.updatedAt.toISOString(),
        },
        comments: (await repos.comments.listByRsvp(rsvp.id)).map((comment) => ({
          text: comment.body,
          postedAt: comment.createdAt.toISOString(),
          hidden: Boolean(comment.hiddenAt),
        })),
      };
    },

    /** How many people are coming and how many wait, for the host's edit form. */
    async headcount(hostId: string, eventId: string): Promise<{ coming: number; waiting: number }> {
      const event = await repos.events.findById(eventId);
      if (!event) throw new AppError("not_found");
      if (event.hostId !== hostId) throw new AppError("forbidden");
      const stats = await repos.rsvps.statsByEvent(eventId);
      return { coming: stats.guests, waiting: stats.waitlisted };
    },

    /** Everything the host dashboard shows for one event. */
    async dashboardData(hostId: string, eventId: string) {
      const event = await repos.events.findById(eventId);
      if (!event) throw new AppError("not_found");
      if (event.hostId !== hostId) throw new AppError("forbidden");
      const [responses, stats, activity, comments] = await Promise.all([
        repos.rsvps.listByEvent(eventId),
        repos.rsvps.statsByEvent(eventId),
        repos.activity.listByEvent(eventId, 50),
        repos.comments.listByEvent(eventId, { includeHidden: true }),
      ]);
      return { event, responses, stats, activity, comments };
    },

    /**
     * How many spots are left, for the invite; null when the event has no limit. When the host
     * hides the numbers, guests only learn whether it is full: `"some"` or 0.
     */
    async publicSpotsLeft(event: EventRecord): Promise<number | "some" | null> {
      if (event.capacity === null) return null;
      const { guests } = await repos.rsvps.statsByEvent(event.id);
      const left = Math.max(0, event.capacity - guests);
      return left > 0 && event.guestListVisibility === "hidden" ? "some" : left;
    },

    /** Public guest list, following the host's visibility setting. */
    async publicGuestList(event: EventRecord) {
      if (event.guestListVisibility === "hidden") return null;
      const stats = await repos.rsvps.statsByEvent(event.id);
      const names =
        event.guestListVisibility === "names" ? await repos.rsvps.listGoingNames(event.id, 60) : [];
      // `going` counts +1s; `people` is the number of guests who said yes, one per name.
      return {
        going: stats.guests,
        people: stats.going,
        names,
        more: Math.max(0, stats.going - names.length),
      };
    },
  };
}

export type RsvpService = ReturnType<typeof createRsvpService>;
