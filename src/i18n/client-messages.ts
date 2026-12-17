import "server-only";

import { getMessages } from "next-intl/server";
import type { Messages } from "./config";

/*
 * Client components only receive the message namespaces their part of the app
 * uses, instead of the whole catalogue on every page. That keeps the public
 * invite page light on slow phones. Nested NextIntlClientProviders replace (not
 * merge) their parent's messages, so each set lists everything its subtree needs.
 */

type Namespace = keyof Messages;

/**
 * Every page (form error translation, and the error files in `src/app` and
 * `src/app/[slug]`, which sit above any nested provider).
 */
export const ROOT_NAMESPACES: Namespace[] = ["common", "errors", "errorPage"];
/** The public invite page: RSVP form, countdown, calendar menu, report dialog. */
export const INVITE_NAMESPACES: Namespace[] = [
  "common",
  "errors",
  "eventPage",
  "rsvp",
  "report",
  "status",
  "comments",
];
/** The landing page: the invite maker, the wall of looks and the live demo. */
export const LANDING_NAMESPACES: Namespace[] = [
  "common",
  "errors",
  "landing",
  "themes",
  "eventPage",
  "rsvp",
];
/** Sign in, sign up and password reset, with the invite beside the form. */
export const AUTH_NAMESPACES: Namespace[] = [
  "common",
  "errors",
  "auth",
  "nav",
  "themes",
  "eventPage",
  "rsvp",
];
/** The operator moderation page. */
export const ADMIN_NAMESPACES: Namespace[] = ["common", "errors", "admin", "report"];
/** The host dashboard, event form and settings. */
export const DASHBOARD_NAMESPACES: Namespace[] = [
  "common",
  "errors",
  // src/app/dashboard/error.tsx renders inside this provider.
  "errorPage",
  "nav",
  // Settings reuses the password field and its messages.
  "auth",
  "dashboard",
  "eventForm",
  "eventDashboard",
  "comments",
  "eventPage",
  "rsvp",
  "report",
  "status",
  "changes",
  "settings",
  "push",
  "themes",
  "install",
];

export async function clientMessages(namespaces: Namespace[]): Promise<Partial<Messages>> {
  const messages = (await getMessages()) as Messages;
  return Object.fromEntries(namespaces.map((namespace) => [namespace, messages[namespace]]));
}
