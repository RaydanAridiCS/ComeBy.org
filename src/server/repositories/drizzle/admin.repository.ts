import { count, desc, eq, gt, inArray, isNotNull, or, type SQL, sql } from "drizzle-orm";
import type { DatabaseOrTransaction } from "@/db/client";
import { adminAuditLog, eventComments, events, reports, rsvps, session, user } from "@/db/schema";
import type { AdminRepository } from "../interfaces";
import type { AdminEvent, ModerationItem, ReportReason } from "../types";
import { eventEndSql, rsvpCounts, toRsvpStats } from "./event.repository";

const DETAILS_PER_EVENT = 3;

/** What the moderation queue lists, and what the overview counts as waiting. */
const needsReview = or(gt(events.reportCount, 0), isNotNull(events.hiddenAt));

const countWhere = (condition: SQL | undefined) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

const hostColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified,
  suspended: sql<boolean>`${user.suspendedAt} is not null`,
  createdAt: user.createdAt,
  eventCount: count(events.id),
};

export function createAdminRepository(db: DatabaseOrTransaction): AdminRepository {
  const setEventsSuspended = (hostId: string, suspendedAt: Date | null) =>
    db
      .update(events)
      // Not something the host changed, so "last updated" stays as it was.
      .set({ suspendedAt, updatedAt: sql`${events.updatedAt}` })
      .where(eq(events.hostId, hostId))
      .returning({ id: events.id, slug: events.slug });

  return {
    async listModerationQueue(limit) {
      const rows = await db
        .select({
          id: events.id,
          slug: events.slug,
          title: events.title,
          status: events.status,
          hostName: user.name,
          hostEmail: user.email,
          reportCount: events.reportCount,
          hiddenAt: events.hiddenAt,
          hostSuspended: sql<boolean>`${user.suspendedAt} is not null`,
          createdAt: events.createdAt,
        })
        .from(events)
        .innerJoin(user, eq(user.id, events.hostId))
        .where(needsReview)
        .orderBy(sql`${events.hiddenAt} desc nulls last`, desc(events.reportCount))
        .limit(limit);
      if (rows.length === 0) return [];

      const reportRows = await db
        .select({
          eventId: reports.eventId,
          reason: reports.reason,
          details: reports.details,
        })
        .from(reports)
        .where(
          inArray(
            reports.eventId,
            rows.map((row) => row.id),
          ),
        )
        .orderBy(desc(reports.createdAt));

      return rows.map((row): ModerationItem => {
        const mine = reportRows.filter((report) => report.eventId === row.id);
        const reasons: Partial<Record<ReportReason, number>> = {};
        for (const report of mine) reasons[report.reason] = (reasons[report.reason] ?? 0) + 1;
        return {
          ...row,
          reasons,
          recentDetails: mine
            .map((report) => report.details)
            .filter((details): details is string => Boolean(details))
            .slice(0, DETAILS_PER_EVENT),
        };
      });
    },

    async restoreEvent(eventId) {
      await db.delete(reports).where(eq(reports.eventId, eventId));
      await db.update(events).set({ reportCount: 0, hiddenAt: null }).where(eq(events.id, eventId));
    },

    async addAudit(entry) {
      await db.insert(adminAuditLog).values(entry);
    },

    async listAudit(limit) {
      return db.select().from(adminAuditLog).orderBy(desc(adminAuditLog.createdAt)).limit(limit);
    },

    async suspendHost(hostId, now) {
      // The host first: it makes an event being created at this moment finish, or be refused.
      await db.update(user).set({ suspendedAt: now }).where(eq(user.id, hostId));
      await db.delete(session).where(eq(session.userId, hostId));
      return setEventsSuspended(hostId, now);
    },

    async liftSuspension(hostId) {
      await db.update(user).set({ suspendedAt: null }).where(eq(user.id, hostId));
      return setEventsSuspended(hostId, null);
    },

    async listSuspendedHosts(limit) {
      const rows = await db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          suspendedAt: sql<Date>`${user.suspendedAt}`.mapWith(user.suspendedAt),
        })
        .from(user)
        .where(isNotNull(user.suspendedAt))
        .orderBy(desc(user.suspendedAt))
        .limit(limit);
      return rows;
    },

    async stats(now, since) {
      const sinceSql = sql`${since.toISOString()}::timestamptz`;
      const [[hosts], [eventCounts], [responses], [comments]] = await Promise.all([
        db
          .select({
            total: count(),
            recent: countWhere(sql`${user.createdAt} >= ${sinceSql}`),
            suspended: countWhere(isNotNull(user.suspendedAt)),
          })
          .from(user),
        db
          .select({
            total: count(),
            recent: countWhere(sql`${events.createdAt} >= ${sinceSql}`),
            upcoming: countWhere(
              sql`${events.status} = 'active' and ${eventEndSql} > ${now.toISOString()}::timestamptz`,
            ),
            review: countWhere(needsReview),
          })
          .from(events),
        db
          .select({
            total: count(),
            recent: countWhere(sql`${rsvps.createdAt} >= ${sinceSql}`),
          })
          .from(rsvps),
        db
          .select({ review: count() })
          .from(eventComments)
          .where(eq(eventComments.hiddenBy, "reports")),
      ]);
      return {
        hosts: {
          total: hosts?.total ?? 0,
          recent: hosts?.recent ?? 0,
          suspended: hosts?.suspended ?? 0,
        },
        events: {
          total: eventCounts?.total ?? 0,
          recent: eventCounts?.recent ?? 0,
          upcoming: eventCounts?.upcoming ?? 0,
        },
        responses: { total: responses?.total ?? 0, recent: responses?.recent ?? 0 },
        review: { events: eventCounts?.review ?? 0, comments: comments?.review ?? 0 },
      };
    },

    async listHosts(limit, offset) {
      return (
        db
          .select(hostColumns)
          .from(user)
          .leftJoin(events, eq(events.hostId, user.id))
          .groupBy(user.id)
          // The id settles ties, so no row is skipped or repeated between two pages.
          .orderBy(desc(user.createdAt), desc(user.id))
          .limit(limit)
          .offset(offset)
      );
    },

    async findHost(id) {
      const [row] = await db
        .select(hostColumns)
        .from(user)
        .leftJoin(events, eq(events.hostId, user.id))
        .where(eq(user.id, id))
        .groupBy(user.id);
      return row ?? null;
    },

    async deleteHost(id) {
      // Their events first, to learn which ones they were. The rest goes with the account.
      const deleted = await db
        .delete(events)
        .where(eq(events.hostId, id))
        .returning({ id: events.id, slug: events.slug, coverImageKey: events.coverImageKey });
      await db.delete(user).where(eq(user.id, id));
      return deleted;
    },

    async listEvents(limit, offset) {
      const rows = await db
        .select({
          event: events,
          accountName: user.name,
          accountEmail: user.email,
          ...rsvpCounts,
        })
        .from(events)
        .innerJoin(user, eq(user.id, events.hostId))
        .leftJoin(rsvps, eq(rsvps.eventId, events.id))
        .groupBy(events.id, user.id)
        .orderBy(desc(events.createdAt), desc(events.id))
        .limit(limit)
        .offset(offset);
      return rows.map(
        ({ event, accountName, accountEmail, ...counts }): AdminEvent => ({
          ...event,
          accountName,
          accountEmail,
          stats: toRsvpStats(counts),
        }),
      );
    },
  };
}
