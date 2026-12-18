import { logger } from "@/lib/logger";
import { adminEmails } from "../auth/admin-policy";
import { AppError } from "../errors";
import type { DeletedEvent, EventAddress, EventRecord, HostSummary } from "../repositories/types";
import { signalDashboards } from "./dashboard-signal";
import { DAY_MS, type ServiceDeps } from "./deps";

const QUEUE_LIMIT = 100;
const AUDIT_LIMIT = 30;
const SUSPENDED_LIMIT = 100;
const COMMENTS_LIMIT = 100;
/** How many hosts or events one page of the admin lists shows. */
export const ADMIN_PAGE_SIZE = 50;
/** What "recent" means on the overview. The words on the page say 7 days. */
const RECENT_DAYS = 7;

/** One page of a list, and whether an older one follows. */
export type AdminPage<T> = { items: T[]; hasMore: boolean };

const isOperator = (email: string) => adminEmails().includes(email.toLowerCase());

/** The admin performing an action, recorded in the audit log. */
export type AdminActor = { id: string; email: string };

/** What operators see and do. Callers must have checked `isAdmin` first. */
export function createAdminService(deps: ServiceDeps) {
  const { repos, transaction } = deps;

  async function getEvent(eventId: string): Promise<EventRecord> {
    const event = await repos.events.findById(eventId);
    if (!event) throw new AppError("not_found");
    return event;
  }

  /** The host, unless it is an operator: nobody who can open these pages can be locked out. */
  async function getManagedHost(actor: AdminActor, hostId: string): Promise<HostSummary> {
    const host = await repos.users.findById(hostId);
    if (!host) throw new AppError("not_found");
    if (host.id === actor.id || isOperator(host.email)) throw new AppError("forbidden");
    return host;
  }

  async function suspend(
    actor: AdminActor,
    hostId: string,
    /** The event that led to it, when there is one. */
    event: EventRecord | null,
  ): Promise<EventAddress[]> {
    const host = await getManagedHost(actor, hostId);
    if (host.suspendedAt) return [];
    const touched = await transaction(async (tx) => {
      const events = await tx.admin.suspendHost(host.id, deps.now());
      await tx.admin.addAudit({
        adminId: actor.id,
        adminEmail: actor.email,
        action: "suspend_host",
        hostEmail: host.email,
        ...(event ? { eventId: event.id, eventTitle: event.title, eventSlug: event.slug } : {}),
      });
      return events;
    });
    logger.warn({ hostId: host.id, adminId: actor.id }, "Admin suspended host");
    for (const { id } of touched) await signalDashboards(repos, id);
    return touched;
  }

  /** Asks for one row more than a page holds, which says whether there is a next page. */
  async function pageOf<T>(
    page: number,
    list: (limit: number, offset: number) => Promise<T[]>,
  ): Promise<AdminPage<T>> {
    const rows = await list(ADMIN_PAGE_SIZE + 1, (page - 1) * ADMIN_PAGE_SIZE);
    return { items: rows.slice(0, ADMIN_PAGE_SIZE), hasMore: rows.length > ADMIN_PAGE_SIZE };
  }

  return {
    /** Counts for the whole site. */
    overview() {
      const now = deps.now();
      return repos.admin.stats(now, new Date(now.getTime() - RECENT_DAYS * DAY_MS));
    },

    /** Everyone with an account, newest first. Pages start at 1. */
    hosts(page: number) {
      return pageOf(page, repos.admin.listHosts);
    },

    /** Every event, newest first. Pages start at 1. */
    events(page: number) {
      return pageOf(page, repos.admin.listEvents);
    },

    /** One event: the invite, its numbers and the account behind it. No guest is named. */
    async event(eventId: string) {
      const event = await getEvent(eventId);
      const [host, stats] = await Promise.all([
        repos.users.findById(event.hostId),
        repos.rsvps.statsByEvent(event.id),
      ]);
      if (!host) throw new AppError("not_found");
      return { event, host, stats };
    },

    /** One host and their events. Operators can't be suspended or deleted here. */
    async host(hostId: string) {
      const host = await repos.admin.findHost(hostId);
      if (!host) throw new AppError("not_found");
      const events = await repos.events.listByHostWithStats(host.id);
      return { host, events, isOperator: isOperator(host.email) };
    },

    /** Puts the invite "under review" until `restore` shows it again. */
    async hide(actor: AdminActor, eventId: string): Promise<EventRecord> {
      const event = await getEvent(eventId);
      if (event.hiddenAt) return event;
      await transaction(async (tx) => {
        await tx.events.update(event.id, { hiddenAt: deps.now() });
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "hide_event",
          eventId: event.id,
          eventTitle: event.title,
          eventSlug: event.slug,
        });
      });
      logger.info({ eventId: event.id, adminId: actor.id }, "Admin hid event");
      await signalDashboards(repos, event.id);
      return event;
    },

    /**
     * Deletes an account for good, with its events and their responses. Returns the events, so
     * the caller can remove their covers and refresh their pages.
     */
    async deleteHost(actor: AdminActor, hostId: string): Promise<DeletedEvent[]> {
      const host = await getManagedHost(actor, hostId);
      const deleted = await transaction(async (tx) => {
        const events = await tx.admin.deleteHost(host.id);
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "delete_host",
          hostEmail: host.email,
        });
        return events;
      });
      logger.warn({ hostId: host.id, adminId: actor.id }, "Admin deleted host");
      return deleted;
    },

    queue() {
      return repos.admin.listModerationQueue(QUEUE_LIMIT);
    },

    recentActions() {
      return repos.admin.listAudit(AUDIT_LIMIT);
    },

    suspendedHosts() {
      return repos.admin.listSuspendedHosts(SUSPENDED_LIMIT);
    },

    /** Comments hidden after reports, waiting for someone to look at them. */
    reportedComments() {
      return repos.comments.listReported(COMMENTS_LIMIT);
    },

    /** Shows a comment again and clears its reports (reported by mistake, or out of spite). */
    async restoreComment(actor: AdminActor, commentId: string): Promise<void> {
      const comment = await repos.comments.findById(commentId).catch(() => null);
      if (!comment) throw new AppError("not_found");
      const event = await getEvent(comment.eventId);
      await transaction(async (tx) => {
        await tx.comments.restore(comment.id);
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "restore_comment",
          eventId: event.id,
          eventTitle: event.title,
          eventSlug: event.slug,
        });
      });
      logger.info({ commentId: comment.id, adminId: actor.id }, "Admin restored comment");
      await signalDashboards(repos, event.id);
    },

    /** Deletes a comment for good. */
    async removeComment(actor: AdminActor, commentId: string): Promise<void> {
      const comment = await repos.comments.findById(commentId).catch(() => null);
      if (!comment) throw new AppError("not_found");
      const event = await getEvent(comment.eventId);
      await transaction(async (tx) => {
        await tx.comments.delete(comment.id);
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "delete_comment",
          eventId: event.id,
          eventTitle: event.title,
          eventSlug: event.slug,
        });
      });
      logger.info({ commentId: comment.id, adminId: actor.id }, "Admin deleted comment");
      await signalDashboards(repos, event.id);
    },

    /**
     * Stops the host behind an event: signed out everywhere, can't sign in again, all their
     * invites show "under review", and no email or push goes out for them. Returns the events
     * this touched, so the caller can refresh them.
     */
    async suspendHost(actor: AdminActor, eventId: string): Promise<EventAddress[]> {
      const event = await getEvent(eventId);
      return suspend(actor, event.hostId, event);
    },

    /** The same, from the host's own page, with no event to name. */
    async suspendHostById(actor: AdminActor, hostId: string): Promise<EventAddress[]> {
      return suspend(actor, hostId, null);
    },

    /** Lets the host back in. Events that were hidden for their own reports stay hidden. */
    async liftSuspension(actor: AdminActor, hostId: string): Promise<EventAddress[]> {
      const host = await repos.users.findById(hostId);
      if (!host) throw new AppError("not_found");
      if (!host.suspendedAt) return [];
      const touched = await transaction(async (tx) => {
        const events = await tx.admin.liftSuspension(host.id);
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "lift_suspension",
          hostEmail: host.email,
        });
        return events;
      });
      logger.info({ hostId: host.id, adminId: actor.id }, "Admin lifted suspension");
      return touched;
    },

    /** Clears the reports and shows the event again (e.g. it was reported by mistake or abuse). */
    async restore(actor: AdminActor, eventId: string): Promise<EventRecord> {
      const event = await getEvent(eventId);
      await transaction(async (tx) => {
        await tx.admin.restoreEvent(event.id);
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "restore_event",
          eventId: event.id,
          eventTitle: event.title,
          eventSlug: event.slug,
        });
      });
      logger.info({ eventId: event.id, adminId: actor.id }, "Admin restored event");
      await signalDashboards(repos, event.id);
      return event;
    },

    /** Deletes an event for good. Returns its cover key so the caller can remove the file. */
    async remove(
      actor: AdminActor,
      eventId: string,
    ): Promise<{ slug: string; coverImageKey: string | null }> {
      const event = await getEvent(eventId);
      await transaction(async (tx) => {
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "delete_event",
          eventId: event.id,
          eventTitle: event.title,
          eventSlug: event.slug,
        });
        await tx.events.delete(event.id);
      });
      logger.info({ eventId: event.id, adminId: actor.id }, "Admin deleted event");
      return { slug: event.slug, coverImageKey: event.coverImageKey };
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;
