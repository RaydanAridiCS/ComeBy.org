import { FIELD_LIMITS, LIMITS } from "@/config/limits";
import { isHidden } from "@/features/events/state";
import { logger } from "@/lib/logger";
import { AppError, LimitReachedError } from "../errors";
import type { CommentRecord, CommentView, EventRecord } from "../repositories/types";
import { signalDashboards } from "./dashboard-signal";
import { DAY_MS, HOUR_MS, type ServiceDeps } from "./deps";
import { guestByCredential, type RsvpCredential } from "./rsvp.service";

/** Reports of comments one network can send per day. */
const COMMENT_REPORTS_PER_NETWORK_PER_DAY = 20;

/**
 * Whether the event has a wall: the host turned it on, the guest list shows names (every
 * comment shows who wrote it), and the guests' data hasn't been deleted yet.
 */
export function commentsOn(event: EventRecord): boolean {
  return event.commentsEnabled && event.guestListVisibility === "names" && !event.guestDataPurgedAt;
}

/** Whether new comments can go up: the wall is on and the event is neither off nor hidden. */
export function commentsOpen(event: EventRecord): boolean {
  return commentsOn(event) && event.status !== "cancelled" && !isHidden(event);
}

/** Plain text, trimmed, with at most one empty line in a row. */
export function cleanCommentBody(body: string): string {
  return body
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A comment as the invite shows it. */
export type WallComment = {
  id: string;
  name: string;
  byHost: boolean;
  body: string;
  createdAt: Date;
  /** Written by the guest looking at the page. */
  mine: boolean;
};

export function createCommentService(deps: ServiceDeps) {
  const { repos, transaction, now } = deps;

  /** The event, when its wall takes comments; otherwise the error that says why not. */
  async function openEvent(eventId: string): Promise<EventRecord> {
    const event = await repos.events.findById(eventId);
    if (!event || isHidden(event) || !commentsOn(event)) throw new AppError("not_found");
    if (event.status === "cancelled") throw new AppError("event_cancelled");
    return event;
  }

  async function hostEvent(hostId: string, eventId: string): Promise<EventRecord> {
    const event = await repos.events.findById(eventId);
    if (!event) throw new AppError("not_found");
    if (event.hostId !== hostId) throw new AppError("forbidden");
    return event;
  }

  async function commentOf(event: EventRecord, commentId: string): Promise<CommentRecord> {
    const comment = await repos.comments.findById(commentId).catch(() => null);
    if (!comment || comment.eventId !== event.id) throw new AppError("not_found");
    return comment;
  }

  async function post(
    event: EventRecord,
    author: { rsvpId: string | null; key: string },
    body: string,
  ): Promise<CommentRecord> {
    const text = cleanCommentBody(body);
    if (text.length === 0 || text.length > FIELD_LIMITS.commentMaxLength) {
      throw new AppError("validation", {
        params: { max: FIELD_LIMITS.commentMaxLength },
        fieldErrors: { body: text.length === 0 ? "comments.errorEmpty" : "comments.errorTooLong" },
      });
    }
    const hits = await repos.rateLimits.hit(`comment:${author.key}`, HOUR_MS, now());
    if (hits > LIMITS.commentsPerAuthorPerHour) {
      throw new LimitReachedError("commentsPerAuthorPerHour", LIMITS.commentsPerAuthorPerHour);
    }
    // The event row lock keeps two comments from both taking the wall's last place.
    const comment = await transaction(async (tx) => {
      await tx.events.lockById(event.id);
      if ((await tx.comments.countByEvent(event.id)) >= LIMITS.commentsPerEvent) {
        throw new LimitReachedError("commentsPerEvent", LIMITS.commentsPerEvent);
      }
      return tx.comments.create({ eventId: event.id, rsvpId: author.rsvpId, body: text });
    });
    await signalDashboards(repos, event.id);
    return comment;
  }

  return {
    /**
     * The wall as one visitor sees it: visible comments, newest first, and whether they can
     * post. Null when the event has no wall to show.
     */
    async wall(
      event: EventRecord,
      credential: RsvpCredential | null,
    ): Promise<{
      comments: WallComment[];
      /** Whether the wall takes new comments at all. */
      open: boolean;
      /** Whether this visitor can post: it's open and they answered. */
      canPost: boolean;
    } | null> {
      if (!commentsOn(event) || isHidden(event)) return null;
      const [list, me] = await Promise.all([
        repos.comments.listByEvent(event.id, { includeHidden: false }),
        guestByCredential(repos, event.id, credential),
      ]);
      const open = commentsOpen(event);
      // A called-off event keeps what was said, but an empty wall has nothing to show.
      if (!open && list.length === 0) return null;
      return {
        comments: list.map((comment) => ({
          id: comment.id,
          name: comment.rsvpId ? (comment.authorName ?? "") : event.hostName,
          byHost: comment.rsvpId === null,
          body: comment.body,
          createdAt: comment.createdAt,
          mine: me !== null && comment.rsvpId === me.id,
        })),
        open,
        canPost: open && me !== null,
      };
    },

    /** Every comment for the host's event page, hidden ones included. */
    listForHost(eventId: string): Promise<CommentView[]> {
      return repos.comments.listByEvent(eventId, { includeHidden: true });
    },

    /** A guest who answered posts with their private credential. Nobody else can. */
    async postAsGuest(input: {
      eventId: string;
      credential: RsvpCredential | null;
      body: string;
    }): Promise<CommentRecord> {
      const event = await openEvent(input.eventId);
      const me = await guestByCredential(repos, event.id, input.credential);
      if (!me) throw new AppError("forbidden");
      return post(event, { rsvpId: me.id, key: me.id }, input.body);
    },

    async postAsHost(input: { hostId: string; eventId: string; body: string }) {
      const event = await hostEvent(input.hostId, input.eventId);
      await openEvent(event.id);
      return post(event, { rsvpId: null, key: `host:${event.id}` }, input.body);
    },

    /** A guest deletes one of their own comments. Works whatever state the event is in. */
    async deleteOwn(input: {
      eventId: string;
      credential: RsvpCredential | null;
      commentId: string;
    }): Promise<void> {
      const me = await guestByCredential(repos, input.eventId, input.credential);
      if (!me) throw new AppError("not_found");
      const comment = await repos.comments.findById(input.commentId).catch(() => null);
      if (!comment || comment.rsvpId !== me.id) throw new AppError("not_found");
      await repos.comments.delete(comment.id);
      await signalDashboards(repos, input.eventId);
    },

    /**
     * Hides a comment from the invite, or shows it again. A comment hidden after reports
     * stays hidden until an operator looks at it; the host can still delete it.
     */
    async setHiddenByHost(
      hostId: string,
      eventId: string,
      commentId: string,
      hidden: boolean,
    ): Promise<void> {
      const event = await hostEvent(hostId, eventId);
      const comment = await commentOf(event, commentId);
      if (hidden) {
        if (!comment.hiddenAt)
          await repos.comments.setHidden(comment.id, { at: now(), by: "host" });
      } else if (comment.hiddenBy === "reports") {
        throw new AppError("forbidden");
      } else if (comment.hiddenAt) {
        await repos.comments.setHidden(comment.id, null);
      }
      await signalDashboards(repos, event.id);
    },

    async deleteByHost(hostId: string, eventId: string, commentId: string): Promise<void> {
      const event = await hostEvent(hostId, eventId);
      const comment = await commentOf(event, commentId);
      await repos.comments.delete(comment.id);
      await signalDashboards(repos, event.id);
    },

    /**
     * Records a report. One per network per comment; enough of them hide the comment until
     * an operator looks at it.
     */
    async report(input: { commentId: string; reporterHash: string }): Promise<void> {
      const hits = await repos.rateLimits.hit(
        `comment-report:${input.reporterHash}`,
        DAY_MS,
        now(),
      );
      if (hits > COMMENT_REPORTS_PER_NETWORK_PER_DAY) throw new AppError("rate_limited");
      const comment = await repos.comments.findById(input.commentId).catch(() => null);
      if (!comment) throw new AppError("not_found");
      const event = await repos.events.findById(comment.eventId);
      if (!event || isHidden(event) || !commentsOn(event)) throw new AppError("not_found");
      if (comment.hiddenAt) return;

      const total = await repos.comments.addReport(comment.id, input.reporterHash);
      if (total === null) return;
      logger.warn({ commentId: comment.id, eventId: event.id, total }, "Comment reported");
      if (total >= LIMITS.reportsBeforeCommentHidden) {
        await repos.comments.setHidden(comment.id, { at: now(), by: "reports" });
        logger.warn({ commentId: comment.id }, "Comment hidden after reports; needs review");
        await signalDashboards(repos, event.id);
      }
    },
  };
}

export type CommentService = ReturnType<typeof createCommentService>;
