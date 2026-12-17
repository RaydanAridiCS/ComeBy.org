import { and, asc, count, desc, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import type { DatabaseOrTransaction } from "@/db/client";
import { commentReports, eventComments, events, rsvps } from "@/db/schema";
import type { CommentRepository } from "../interfaces";

export function createCommentRepository(db: DatabaseOrTransaction): CommentRepository {
  return {
    async listByEvent(eventId, { includeHidden }) {
      return db
        .select({ ...getTableColumns(eventComments), authorName: rsvps.name })
        .from(eventComments)
        .leftJoin(rsvps, eq(rsvps.id, eventComments.rsvpId))
        .where(
          includeHidden
            ? eq(eventComments.eventId, eventId)
            : and(eq(eventComments.eventId, eventId), isNull(eventComments.hiddenAt)),
        )
        .orderBy(desc(eventComments.createdAt), desc(eventComments.id));
    },

    async listByRsvp(rsvpId) {
      return db
        .select()
        .from(eventComments)
        .where(eq(eventComments.rsvpId, rsvpId))
        .orderBy(asc(eventComments.createdAt));
    },

    async countByEvent(eventId) {
      const [row] = await db
        .select({ total: count() })
        .from(eventComments)
        .where(eq(eventComments.eventId, eventId));
      return row?.total ?? 0;
    },

    async findById(id) {
      const [row] = await db.select().from(eventComments).where(eq(eventComments.id, id));
      return row ?? null;
    },

    async create(input) {
      const [row] = await db.insert(eventComments).values(input).returning();
      if (!row) throw new Error("Comment insert returned no row");
      return row;
    },

    async setHidden(id, hidden) {
      await db
        .update(eventComments)
        .set({ hiddenAt: hidden?.at ?? null, hiddenBy: hidden?.by ?? null })
        .where(eq(eventComments.id, id));
    },

    async delete(id) {
      await db.delete(eventComments).where(eq(eventComments.id, id));
    },

    async deleteByEvent(eventId) {
      await db.delete(eventComments).where(eq(eventComments.eventId, eventId));
    },

    async addReport(commentId, reporterHash) {
      const inserted = await db
        .insert(commentReports)
        .values({ commentId, reporterHash })
        .onConflictDoNothing()
        .returning({ commentId: commentReports.commentId });
      if (inserted.length === 0) return null;
      const [row] = await db
        .update(eventComments)
        .set({ reportCount: sql`${eventComments.reportCount} + 1` })
        .where(eq(eventComments.id, commentId))
        .returning({ reportCount: eventComments.reportCount });
      return row?.reportCount ?? null;
    },

    async listReported(limit) {
      return db
        .select({
          id: eventComments.id,
          body: eventComments.body,
          authorName: rsvps.name,
          eventId: events.id,
          eventTitle: events.title,
          eventSlug: events.slug,
          hostName: events.hostName,
          reportCount: eventComments.reportCount,
          hiddenAt: eventComments.hiddenAt,
          createdAt: eventComments.createdAt,
        })
        .from(eventComments)
        .innerJoin(events, eq(events.id, eventComments.eventId))
        .leftJoin(rsvps, eq(rsvps.id, eventComments.rsvpId))
        .where(eq(eventComments.hiddenBy, "reports"))
        .orderBy(desc(eventComments.hiddenAt))
        .limit(limit);
    },

    async restore(id) {
      await db.delete(commentReports).where(eq(commentReports.commentId, id));
      await db
        .update(eventComments)
        .set({ hiddenAt: null, hiddenBy: null, reportCount: 0 })
        .where(eq(eventComments.id, id));
    },
  };
}
