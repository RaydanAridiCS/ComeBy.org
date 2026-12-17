import type { EmailAttachment } from "../adapters/email";
import type { EmailCategory } from "../services/suppression.service";

/** Every background job and the data it carries. */
export type JobPayloads = {
  /** Deliver one already-rendered email. */
  "email.send": {
    to: string;
    subject: string;
    html: string;
    text: string;
    /** Decides which suppressions apply. Jobs queued before this field existed count as transactional. */
    category?: EmailCategory;
    /** Extra headers, such as `List-Unsubscribe`. */
    headers?: Record<string, string>;
    /**
     * Small text files, such as the calendar file on an RSVP confirmation. Payloads are JSON,
     * so the content is a string; it is kept with the job for its 24 hours.
     */
    attachments?: EmailAttachment[];
  };
  /** Tell a host (push + email) that someone responded or changed their response. */
  "host.rsvp-alert": {
    eventId: string;
    rsvpId: string;
    kind: "created" | "updated";
    from?: string;
  };
  /** Tell a guest who was on the waitlist that they have a spot. */
  "guest.promoted": { eventId: string; rsvpId: string };
  /** Email opted-in guests that an event changed or was cancelled. */
  "guests.event-update": { eventId: string; kind: "updated" | "cancelled"; changes: string[] };
  /** Sweep (every 15 minutes) that sends the one pre-event reminder to going and maybe guests. */
  "guests.reminders-due": Record<string, never>;
  /** The host's one-time nudge to maybe guests and pasted invitees who haven't answered. */
  "guests.nudge": { eventId: string };
  /** Daily summary for hosts on "daily" mode, or who went over the instant-email quota. */
  "hosts.daily-digest": Record<string, never>;
  /** Delete guests' phone numbers and emails some time after events end. */
  "privacy.purge-guest-data": Record<string, never>;
  /** Tell operators that an event was hidden automatically and needs review. */
  "moderation.event-hidden": { eventId: string };
  /** Remove expired rate-limit counters. */
  "maintenance.cleanup-rate-limits": Record<string, never>;
};

export type JobName = keyof JobPayloads;

export const JOB_NAMES: readonly JobName[] = [
  "email.send",
  "host.rsvp-alert",
  "guest.promoted",
  "guests.event-update",
  "guests.reminders-due",
  "guests.nudge",
  "hosts.daily-digest",
  "privacy.purge-guest-data",
  "moderation.event-hidden",
  "maintenance.cleanup-rate-limits",
];

export type EnqueueOptions = {
  /** Seconds to wait before running. */
  startAfterSeconds?: number;
  /** Jobs with the same key are only queued once (e.g. one digest per host per day). */
  singletonKey?: string;
};

/** What services use to schedule work. Implemented by pg-boss; faked in tests. */
export interface JobQueue {
  enqueue<K extends JobName>(
    name: K,
    data: JobPayloads[K],
    options?: EnqueueOptions,
  ): Promise<void>;
}
