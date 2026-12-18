import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";

/* ----------------------------------------------------------------------------
 * Enums
 * ------------------------------------------------------------------------- */

export const themeEnum = pgEnum("theme", [
  "confetti",
  "wild",
  "sunset",
  "midnight",
  "clean",
  "bloom",
  "cyber",
  "aura",
  "oasis",
  "matcha",
]);
export const eventStatusEnum = pgEnum("event_status", ["active", "cancelled"]);
export const locationTypeEnum = pgEnum("location_type", ["physical", "online", "tbd"]);
export const guestListVisibilityEnum = pgEnum("guest_list_visibility", [
  "hidden",
  "count",
  "names",
]);
export const phoneModeEnum = pgEnum("phone_mode", ["required", "optional", "hidden"]);
/** Guests choose the first three. `waitlisted` is what "going" becomes while the event is full. */
export const rsvpStatusEnum = pgEnum("rsvp_status", ["going", "maybe", "not_going", "waitlisted"]);
export const activityTypeEnum = pgEnum("activity_type", [
  "event_created",
  "event_updated",
  "event_cancelled",
  "rsvp_created",
  "rsvp_updated",
  "rsvp_removed",
  "update_email_sent",
  "nudge_sent",
  "rsvp_promoted",
]);
export const emailAlertModeEnum = pgEnum("email_alert_mode", ["instant", "daily", "off"]);
export const reportReasonEnum = pgEnum("report_reason", ["spam", "scam", "inappropriate", "other"]);
export const adminActionEnum = pgEnum("admin_action", [
  "restore_event",
  "delete_event",
  "suspend_host",
  "lift_suspension",
  "restore_comment",
  "delete_comment",
  "hide_event",
  "delete_host",
]);
/** Who hid a comment: the host can show it again; one hidden by reports waits for an operator. */
export const commentHiddenByEnum = pgEnum("comment_hidden_by", ["host", "reports"]);
export const suppressionReasonEnum = pgEnum("suppression_reason", [
  "unsubscribed",
  "bounced",
  "complained",
]);

/* ----------------------------------------------------------------------------
 * JSON column shapes
 * ------------------------------------------------------------------------- */

/** A custom question the host asks guests. Stored inside `events.custom_questions`. */
export type CustomQuestion = {
  id: string;
  label: string;
  type: "text" | "choice";
  required: boolean;
  /** Only for `choice` questions. */
  choices?: string[];
};

/** Guest answers keyed by `CustomQuestion.id`. */
export type CustomAnswers = Record<string, string>;

/** Extra details attached to an activity entry, shown in the host's timeline. */
export type ActivityData = {
  guestName?: string;
  from?: string;
  to?: string;
  changes?: string[];
  /** Set when the guest removed their own response, so the entry carries no name. */
  bySelf?: boolean;
  /** How many people a nudge went to (never their addresses). */
  recipients?: number;
};

/* ----------------------------------------------------------------------------
 * Tables
 * ------------------------------------------------------------------------- */

export const userSettings = pgTable("user_settings", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  emailAlerts: emailAlertModeEnum().notNull().default("instant"),
  pushAlerts: boolean().notNull().default(true),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const events = pgTable(
  "events",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    hostId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Lower-case public link, e.g. `linas-bday` → comeby.org/linas-bday. */
    slug: text().notNull(),
    title: text().notNull(),
    description: text().notNull().default(""),
    hostName: text().notNull(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }),
    /** IANA time zone the host planned the event in, e.g. `Asia/Beirut`. */
    timezone: text().notNull(),
    locationType: locationTypeEnum().notNull().default("physical"),
    locationName: text(),
    locationAddress: text(),
    onlineUrl: text(),
    theme: themeEnum().notNull().default("confetti"),
    coverImageKey: text(),
    status: eventStatusEnum().notNull().default("active"),
    cancelMessage: text(),
    guestListVisibility: guestListVisibilityEnum().notNull().default("count"),
    phoneMode: phoneModeEnum().notNull().default("optional"),
    allowMessage: boolean().notNull().default(true),
    allowPlusOnes: boolean().notNull().default(false),
    maxPlusOnes: smallint().notNull().default(0),
    customQuestions: jsonb().$type<CustomQuestion[]>().notNull().default([]),
    /**
     * Whether guests who answered can post on the invite's wall. Only takes effect while the
     * guest list shows names, because every comment shows who wrote it.
     */
    commentsEnabled: boolean().notNull().default(false),
    /** How many people can come, counting the ones guests bring. Null means no limit. */
    capacity: integer(),
    rsvpDeadline: timestamp({ withTimezone: true }),
    rsvpClosed: boolean().notNull().default(false),
    updateEmailsSent: smallint().notNull().default(0),
    /** Whether going and maybe guests get one reminder shortly before the event. */
    reminderEnabled: boolean().notNull().default(true),
    /** When the host nudged people who haven't responded. A nudge goes out once per event. */
    nudgeSentAt: timestamp({ withTimezone: true }),
    /** When the time, place or details last changed in a way guests should notice. */
    lastNotableUpdateAt: timestamp({ withTimezone: true }),
    lastNotableUpdateSummary: text(),
    /** Set when enough reports arrive; hidden events show a "under review" page. */
    hiddenAt: timestamp({ withTimezone: true }),
    /**
     * Set while the event's host is suspended, which hides it in the same way. Kept apart from
     * `hiddenAt`, so lifting a suspension never shows an event that was hidden for its reports.
     */
    suspendedAt: timestamp({ withTimezone: true }),
    reportCount: integer().notNull().default(0),
    guestDataPurgedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("events_slug_idx").on(table.slug),
    index("events_host_id_starts_at_idx").on(table.hostId, table.startsAt),
    index("events_ends_purge_idx").on(table.startsAt, table.guestDataPurgedAt),
    index("events_starts_at_idx").on(table.startsAt),
  ],
);

export const rsvps = pgTable(
  "rsvps",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    status: rsvpStatusEnum().notNull(),
    name: text().notNull(),
    phone: text(),
    email: text(),
    message: text(),
    plusOnes: smallint().notNull().default(0),
    answers: jsonb().$type<CustomAnswers>().notNull().default({}),
    /** SHA-256 of the secret that lets the guest edit this response later. */
    editTokenHash: text().notNull(),
    /** When the guest joined the waitlist, which is their place in it. Null for everyone else. */
    waitlistedAt: timestamp({ withTimezone: true }),
    /** Set when the pre-event reminder went out, so a guest never gets two. */
    reminderSentAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("rsvps_event_id_created_at_idx").on(table.eventId, table.createdAt)],
);

/**
 * Addresses the host pasted to be nudged, for people who haven't RSVPed. Lower-cased.
 * Contact details like any other: deleted with the guests' data after the event.
 */
export const eventInvitees = pgTable(
  "event_invitees",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    email: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("event_invitees_event_email_idx").on(table.eventId, table.email)],
);

export const eventActivity = pgTable(
  "event_activity",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    rsvpId: uuid().references(() => rsvps.id, { onDelete: "set null" }),
    type: activityTypeEnum().notNull(),
    data: jsonb().$type<ActivityData>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("event_activity_event_id_created_at_idx").on(table.eventId, table.createdAt)],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text().notNull(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("push_subscriptions_endpoint_idx").on(table.endpoint),
    index("push_subscriptions_user_id_idx").on(table.userId),
  ],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    reason: reportReasonEnum().notNull(),
    details: text(),
    /** Salted hash of the reporter's network, so one person can't report the same event twice. */
    reporterHash: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("reports_event_reporter_idx").on(table.eventId, table.reporterHash)],
);

/**
 * Short public notes on an invite's wall, in plain text. A guest's comments go with their
 * response; the host's have no response. All of them go with the guests' data after the event.
 */
export const eventComments = pgTable(
  "event_comments",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** The guest who wrote it. Null when the host did. */
    rsvpId: uuid().references(() => rsvps.id, { onDelete: "cascade" }),
    body: text().notNull(),
    hiddenAt: timestamp({ withTimezone: true }),
    hiddenBy: commentHiddenByEnum(),
    reportCount: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("event_comments_event_id_created_at_idx").on(table.eventId, table.createdAt),
    index("event_comments_rsvp_id_idx").on(table.rsvpId),
  ],
);

/** One report per network per comment, so the same person can't hide a comment alone. */
export const commentReports = pgTable(
  "comment_reports",
  {
    commentId: uuid()
      .notNull()
      .references(() => eventComments.id, { onDelete: "cascade" }),
    /** Salted hash of the reporter's network, as for event reports. */
    reporterHash: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.commentId, table.reporterHash] })],
);

/** Fixed-window counters used for rate limits and daily quotas. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text().primaryKey(),
    count: integer().notNull().default(0),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [index("rate_limits_expires_at_idx").on(table.expiresAt)],
);

/**
 * Addresses we must not email: people who unsubscribed, hard bounces and spam complaints.
 * Kept after guest data is purged on purpose, otherwise the opt-out would be forgotten.
 */
export const emailSuppressions = pgTable("email_suppressions", {
  /** Lower-cased address. */
  email: text().primaryKey(),
  reason: suppressionReasonEnum().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * What admins did, kept after the event or the host is gone, so what is needed to recognise
 * them is copied in. A suspension names the host, and the event that led to it if there was one.
 * Lifting one, and deleting an account, name only the host.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    adminId: text().references(() => user.id, { onDelete: "set null" }),
    adminEmail: text().notNull(),
    action: adminActionEnum().notNull(),
    eventId: uuid(),
    eventTitle: text(),
    eventSlug: text(),
    hostEmail: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("admin_audit_log_created_at_idx").on(table.createdAt)],
);
