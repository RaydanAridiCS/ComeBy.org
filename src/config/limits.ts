/**
 * Free-tier hard limits.
 *
 * These numbers keep Comeby free, fast and safe from abuse. They mirror the
 * "Free-tier hard limits" table in docs/business-plan.md, so update both together.
 * Services enforce them; the UI only displays them.
 */
export const LIMITS = {
  /** Upcoming (not yet ended, not cancelled) events a host can have at once. */
  activeEventsPerHost: 10,
  /** New events a host can create per calendar month (UTC). */
  eventsPerHostPerMonth: 20,
  /** Responses (RSVPs) an event can receive. */
  responsesPerEvent: 200,
  /** Extra guests a single response can bring. */
  maxPlusOnesPerGuest: 5,
  /** Custom questions per event. */
  customQuestionsPerEvent: 3,
  /** Options per multiple-choice custom question. */
  choicesPerQuestion: 6,
  /** Maximum cover image upload size, in bytes. */
  coverImageMaxBytes: 5 * 1024 * 1024,
  /** Event description length, in characters. */
  descriptionMaxLength: 2000,
  /** Guest message length, in characters. */
  guestMessageMaxLength: 300,
  /** "Event changed" or "cancelled" emails a host can send per event. */
  updateEmailsPerEvent: 5,
  /** Instant response alert emails per host per day before switching to a summary. */
  instantAlertEmailsPerHostPerDay: 50,
  /** Responses the same device can submit to the same event per hour. */
  responsesPerDevicePerEventPerHour: 5,
  /**
   * Responses one network can submit to the same event per hour, whatever device cookie it
   * sends. High, because a whole office can answer from one Wi-Fi.
   */
  responsesPerNetworkPerEventPerHour: 100,
  /** Confirmation emails one response can trigger per day (a new response, then new addresses). */
  confirmationEmailsPerResponsePerDay: 3,
  /** Confirmation emails one event can trigger per day, across all its guests. */
  confirmationEmailsPerEventPerDay: 400,
  /** Events one host can create (or duplicate) per hour, on top of the monthly cap. */
  eventCreationsPerHostPerHour: 5,
  /** Cover images one host can upload per hour. Each one is decoded and re-encoded. */
  coverUploadsPerHostPerHour: 20,
  /** Whole-account data downloads per host per day. */
  accountExportsPerDay: 5,
  /** Delete or download requests per guest response per hour. */
  guestDataRequestsPerHour: 10,
  /** New host accounts from the same network per day. */
  signupsPerNetworkPerDay: 20,
  /** Reports before an event is automatically hidden for review. */
  reportsBeforeAutoHide: 3,
  /** Days after an event ends before guests' phone numbers and emails are deleted. */
  guestDataRetentionDays: 90,
  /** How long before an event starts its reminder email goes out. */
  reminderHoursBefore: 24,
  /** Guests who responded more recently than this don't get a reminder yet (they just heard from us). */
  reminderMinGuestAgeHours: 2,
  /** Pasted addresses a host can nudge per event, besides guests who answered "maybe". */
  inviteesPerEvent: 100,
  /** Nudges per event. Fixed at one: it is tracked by `events.nudge_sent_at`. */
  nudgesPerEvent: 1,
  /** Comments an invite's wall can hold, the host's included. */
  commentsPerEvent: 200,
  /** Comments one guest (or the host) can post on one invite per hour. */
  commentsPerAuthorPerHour: 5,
  /** Reports from different networks before a comment is hidden for review. */
  reportsBeforeCommentHidden: 3,
} as const;

/** Field length limits that aren't part of the published free-tier table. */
export const FIELD_LIMITS = {
  /** The highest guest limit a host can set: every response, each bringing the most people. */
  capacityMax: LIMITS.responsesPerEvent * (1 + LIMITS.maxPlusOnesPerGuest),
  titleMaxLength: 120,
  hostNameMaxLength: 60,
  guestNameMaxLength: 80,
  locationMaxLength: 200,
  slugMinLength: 3,
  slugMaxLength: 48,
  questionLabelMaxLength: 120,
  choiceMaxLength: 60,
  answerMaxLength: 300,
  cancelMessageMaxLength: 500,
  reportDetailsMaxLength: 1000,
  commentMaxLength: 300,
  /** The longest an email address can be (RFC 5321). */
  emailMaxLength: 254,
  /** Links, such as an online event's address. */
  urlMaxLength: 2048,
} as const;

/**
 * How much of a limit is used before the app starts showing the meter. Below this a host
 * has nothing to plan around, so the event list and the event page stay quiet; Settings
 * always shows the meters.
 */
export const LIMIT_WARNING_SHARE = 0.7;

export function nearLimit(used: number, max: number): boolean {
  return max > 0 && used / max >= LIMIT_WARNING_SHARE;
}
