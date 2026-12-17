import "server-only";

import { LIMITS } from "@/config/limits";
import { closedBy, type EventState, eventState, isHidden } from "@/features/events/state";
import { formatEventWhen } from "@/lib/dates";
import { eventDisplayUrl, eventUrl } from "@/lib/share";
import type {
  ActivityRecord,
  CommentView,
  EventRecord,
  RsvpRecord,
  RsvpStats,
} from "@/server/repositories/types";
import { commentsOn, commentsOpen } from "@/server/services/comment.service";
import { isEventOver } from "@/server/services/event.service";
import { rsvpBlockReason } from "@/server/services/rsvp.service";
import { canFillSpots } from "@/server/services/waitlist";

/*
 * Plain, JSON-safe data for the host dashboard. Used both for the first server
 * render and for the auto-refresh endpoint, so they can never drift apart.
 */

export type DashboardResponse = {
  id: string;
  status: RsvpRecord["status"];
  name: string;
  phone: string | null;
  email: string | null;
  message: string | null;
  plusOnes: number;
  answers: { label: string; value: string }[];
  /** Their place on the waitlist, from 1. Null for a guest who isn't waiting. */
  waitlistPlace: number | null;
  createdAt: string;
  updatedAt: string;
  changed: boolean;
};

export type DashboardActivity = {
  id: string;
  type: ActivityRecord["type"];
  data: ActivityRecord["data"];
  createdAt: string;
};

export type DashboardComment = {
  id: string;
  /** The guest's name, or the host's own. */
  name: string;
  byHost: boolean;
  body: string;
  createdAt: string;
  /** Who hid it, if anyone. One hidden by reports waits for an operator. */
  hiddenBy: CommentView["hiddenBy"];
};

export type DashboardData = {
  event: {
    id: string;
    slug: string;
    title: string;
    when: string;
    hostName: string;
    startsAt: string;
    timezone: string;
    url: string;
    displayUrl: string;
    status: EventRecord["status"];
    rsvpClosed: boolean;
    blocked: ReturnType<typeof rsvpBlockReason>;
    /** Where the event stands; every part of the page decides what to offer from this. */
    state: EventState;
    /** For a closed event: whether the host closed it or the deadline passed. */
    closedBy: ReturnType<typeof closedBy>;
    over: boolean;
    hidden: boolean;
    cancelMessage: string | null;
    lastNotableUpdateSummary: string | null;
    hasQuestions: boolean;
    phoneMode: EventRecord["phoneMode"];
    /** Whether the host already used the one-time nudge. */
    nudgeSent: boolean;
    /** The host's own limit on how many people can come, +1s included. Null without one. */
    guestLimit: number | null;
    /** Whether a waiting guest can still be given a spot (not once it's over or called off). */
    canFillSpots: boolean;
    /** Whether the invite shows a wall, and whether it takes new comments. */
    commentsOn: boolean;
    commentsOpen: boolean;
  };
  stats: RsvpStats;
  /** Responses against the platform's limit per event, which is not the host's own limit. */
  capacity: { used: number; max: number };
  responses: DashboardResponse[];
  activity: DashboardActivity[];
  /** The wall, newest first, hidden comments included. */
  comments: DashboardComment[];
  /** When this snapshot was taken (ISO). */
  at: string;
};

export function toDashboardData(
  input: {
    event: EventRecord;
    responses: RsvpRecord[];
    stats: RsvpStats;
    activity: ActivityRecord[];
    comments: CommentView[];
  },
  now: Date,
): DashboardData {
  const { event } = input;
  const questionLabels = new Map(event.customQuestions.map((q) => [q.id, q.label]));
  const waitlistPlaces = new Map(
    input.responses
      .filter((rsvp) => rsvp.status === "waitlisted")
      .sort(
        (a, b) =>
          (a.waitlistedAt?.getTime() ?? 0) - (b.waitlistedAt?.getTime() ?? 0) ||
          a.id.localeCompare(b.id),
      )
      .map((rsvp, index) => [rsvp.id, index + 1]),
  );
  return {
    event: {
      id: event.id,
      slug: event.slug,
      title: event.title,
      when: formatEventWhen(event.startsAt, event.endsAt, event.timezone),
      hostName: event.hostName,
      startsAt: event.startsAt.toISOString(),
      timezone: event.timezone,
      url: eventUrl(event.slug),
      displayUrl: eventDisplayUrl(event.slug),
      status: event.status,
      rsvpClosed: event.rsvpClosed,
      blocked: rsvpBlockReason(event, now),
      state: eventState(event, now),
      closedBy: closedBy(event, now),
      over: isEventOver(event, now),
      hidden: isHidden(event),
      cancelMessage: event.cancelMessage,
      lastNotableUpdateSummary: event.lastNotableUpdateSummary,
      hasQuestions: event.customQuestions.length > 0,
      phoneMode: event.phoneMode,
      nudgeSent: Boolean(event.nudgeSentAt),
      guestLimit: event.capacity,
      canFillSpots: canFillSpots(event, now),
      commentsOn: commentsOn(event),
      commentsOpen: commentsOpen(event),
    },
    stats: input.stats,
    capacity: { used: input.responses.length, max: LIMITS.responsesPerEvent },
    responses: input.responses.map((rsvp) => ({
      id: rsvp.id,
      status: rsvp.status,
      name: rsvp.name,
      phone: rsvp.phone,
      email: rsvp.email,
      message: rsvp.message,
      plusOnes: rsvp.plusOnes,
      answers: Object.entries(rsvp.answers)
        .filter(([id]) => questionLabels.has(id))
        .map(([id, value]) => ({ label: questionLabels.get(id) ?? id, value })),
      waitlistPlace: waitlistPlaces.get(rsvp.id) ?? null,
      createdAt: rsvp.createdAt.toISOString(),
      updatedAt: rsvp.updatedAt.toISOString(),
      changed: rsvp.updatedAt.getTime() - rsvp.createdAt.getTime() > 1000,
    })),
    activity: input.activity.map((item) => ({
      id: item.id,
      type: item.type,
      data: item.data,
      createdAt: item.createdAt.toISOString(),
    })),
    comments: input.comments.map((comment) => ({
      id: comment.id,
      name: comment.rsvpId ? (comment.authorName ?? "") : event.hostName,
      byHost: comment.rsvpId === null,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      hiddenBy: comment.hiddenBy,
    })),
    at: now.toISOString(),
  };
}
