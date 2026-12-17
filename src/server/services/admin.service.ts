import { logger } from "@/lib/logger";
import { adminEmails } from "../auth/admin-policy";
import { AppError } from "../errors";
import type { EventAddress, EventRecord } from "../repositories/types";
import { signalDashboards } from "./dashboard-signal";
import type { ServiceDeps } from "./deps";

const QUEUE_LIMIT = 100;
const AUDIT_LIMIT = 30;
const SUSPENDED_LIMIT = 100;
const COMMENTS_LIMIT = 100;

/** The admin performing an action, recorded in the audit log. */
export type AdminActor = { id: string; email: string };

/** Moderation actions for operators. Callers must have checked `isAdmin` first. */
export function createAdminService(deps: ServiceDeps) {
  const { repos, transaction } = deps;

  async function getEvent(eventId: string): Promise<EventRecord> {
    const event = await repos.events.findById(eventId);
    if (!event) throw new AppError("not_found");
    return event;
  }

  return {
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
      const host = await repos.users.findById(event.hostId);
      if (!host) throw new AppError("not_found");
      // Nobody who can open this page can be locked out of it by mistake, themselves included.
      if (host.id === actor.id || adminEmails().includes(host.email.toLowerCase())) {
        throw new AppError("forbidden");
      }
      if (host.suspendedAt) return [];
      const touched = await transaction(async (tx) => {
        const events = await tx.admin.suspendHost(host.id, deps.now());
        await tx.admin.addAudit({
          adminId: actor.id,
          adminEmail: actor.email,
          action: "suspend_host",
          hostEmail: host.email,
          eventId: event.id,
          eventTitle: event.title,
          eventSlug: event.slug,
        });
        return events;
      });
      logger.warn({ hostId: host.id, adminId: actor.id }, "Admin suspended host");
      for (const { id } of touched) await signalDashboards(repos, id);
      return touched;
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
