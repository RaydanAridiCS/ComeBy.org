import type {
  adminAuditLog,
  emailSuppressions,
  eventActivity,
  eventComments,
  events,
  pushSubscriptions,
  reports,
  rsvps,
  userSettings,
} from "@/db/schema";

/*
 * Plain record types shared by repositories and services. Services never import
 * Drizzle directly; they only see these shapes and the repository interfaces.
 */

export type EventRecord = typeof events.$inferSelect;
export type NewEventRecord = typeof events.$inferInsert;
export type EventPatch = Partial<Omit<NewEventRecord, "id" | "hostId" | "createdAt">>;

export type RsvpRecord = typeof rsvps.$inferSelect;
export type NewRsvpRecord = typeof rsvps.$inferInsert;
export type RsvpPatch = Partial<Omit<NewRsvpRecord, "id" | "eventId" | "createdAt">>;
export type RsvpStatus = RsvpRecord["status"];

export type ActivityRecord = typeof eventActivity.$inferSelect;
export type NewActivityRecord = typeof eventActivity.$inferInsert;

export type UserSettingsRecord = typeof userSettings.$inferSelect;
export type PushSubscriptionRecord = typeof pushSubscriptions.$inferSelect;
export type NewPushSubscriptionRecord = typeof pushSubscriptions.$inferInsert;
export type NewReportRecord = typeof reports.$inferInsert;
export type SuppressionReason = typeof emailSuppressions.$inferSelect.reason;

export type AuditEntryRecord = typeof adminAuditLog.$inferSelect;
export type NewAuditEntryRecord = typeof adminAuditLog.$inferInsert;
export type ReportReason = typeof reports.$inferSelect.reason;

/** One event in the moderation queue: reported at least once, or hidden. */
export type ModerationItem = {
  id: string;
  slug: string;
  title: string;
  status: EventRecord["status"];
  hostName: string;
  hostEmail: string;
  reportCount: number;
  hiddenAt: Date | null;
  hostSuspended: boolean;
  createdAt: Date;
  /** How many reports gave each reason. */
  reasons: Partial<Record<ReportReason, number>>;
  /** The most recent reporter comments (free text from the public, so display as plain text). */
  recentDetails: string[];
};

export type CommentRecord = typeof eventComments.$inferSelect;
export type NewCommentRecord = typeof eventComments.$inferInsert;
export type CommentHiddenBy = NonNullable<CommentRecord["hiddenBy"]>;

/** A comment with the name it shows: the guest's, or null when the host wrote it. */
export type CommentView = CommentRecord & { authorName: string | null };

/** A comment hidden by reports, for the operators. */
export type ReportedComment = {
  id: string;
  body: string;
  /** The guest's name, or null when the host wrote it. */
  authorName: string | null;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  hostName: string;
  reportCount: number;
  hiddenAt: Date | null;
  createdAt: Date;
};

export type HostSummary = { id: string; name: string; email: string; suspendedAt: Date | null };

export type SuspendedHost = { id: string; name: string; email: string; suspendedAt: Date };

/** Site-wide counts for the admin overview. Numbers only, nothing about a person. */
export type AdminStats = {
  hosts: { total: number; recent: number; suspended: number };
  /** `upcoming` is every event that isn't cancelled and isn't over yet. */
  events: { total: number; recent: number; upcoming: number };
  responses: { total: number; recent: number };
  /** What is waiting on the moderation page. */
  review: { events: number; comments: number };
};

/** One host in the admin's list. */
export type AdminHost = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  suspended: boolean;
  createdAt: Date;
  eventCount: number;
};

/**
 * One event in the admin's list. The invite link is left out on purpose: events are link-only,
 * so whoever has the link is in. Reported events carry theirs (`ModerationItem`).
 */
export type AdminEvent = {
  id: string;
  title: string;
  status: EventRecord["status"];
  /** Hidden for its reports, or because the host is suspended. */
  hidden: boolean;
  hostName: string;
  hostEmail: string;
  startsAt: Date;
  createdAt: Date;
  responseCount: number;
};

/** What a cache needs to forget an event: its id and its link. */
export type EventAddress = Pick<EventRecord, "id" | "slug">;

/** Headcount for an event. `guests` adds everyone's +1s to the "going" count. */
export type RsvpStats = {
  going: number;
  maybe: number;
  notGoing: number;
  /** Guests waiting for a spot, when the host set a limit. */
  waitlisted: number;
  total: number;
  /** People attending including +1s. */
  guests: number;
};

export type EventWithStats = EventRecord & { stats: RsvpStats };
