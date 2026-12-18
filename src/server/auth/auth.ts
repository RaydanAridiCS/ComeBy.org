import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { captcha } from "better-auth/plugins";
import { FIELD_LIMITS, LIMITS } from "@/config/limits";
import { SITE } from "@/config/site";
import { db } from "@/db/client";
import * as schema from "@/db/schema";
import { changeEmailConfirm, resetPassword, verifyEmail } from "@/emails/templates";
import { env } from "@/env";
import { logger } from "@/lib/logger";
import { scrubText } from "@/lib/safe-error";
import { getFileStorage } from "../adapters/storage";
import { jobQueue } from "../jobs/queue";
import { reportError } from "../monitoring/error-reporting";
import { repositories } from "../repositories";
import { CLIENT_IP_HEADERS, networkHash } from "../security/request-info";
import { isTurnstileEnabled } from "../security/turnstile";
import { DAY_MS } from "../services/deps";
import { queueEmail } from "../services/email.service";

const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/**
 * Host accounts (guests never need one). Email + password with verified emails,
 * plus optional "Sign in with Google". Sessions live in our own Postgres.
 */
export const auth = betterAuth({
  appName: SITE.name,
  baseURL: env.NEXT_PUBLIC_APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // A reset is what someone does after losing a device or a password: sign every device out.
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await queueEmail(jobQueue, user.email, resetPassword({ url }));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await queueEmail(jobQueue, user.email, verifyEmail({ name: user.name, url }));
    },
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID ?? "",
          clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
          prompt: "select_account",
        },
      }
    : {},
  account: {
    // Google is not a trusted provider on purpose: it links to an existing account only when
    // Google itself says the address is verified.
    accountLinking: { enabled: true },
  },
  user: {
    additionalFields: {
      // Read with the session, so a suspension also ends one that slipped through. `input: false`
      // keeps it out of every sign-up and profile request.
      suspendedAt: { type: "date", required: false, input: false },
    },
    // Two steps, so a stolen session can't quietly move the account: the current address
    // approves first, then the new address is verified (Better Auth's own verification email).
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        await queueEmail(jobQueue, user.email, changeEmailConfirm({ newEmail, url }));
      },
    },
    deleteUser: {
      enabled: true,
      // Clean up uploaded cover images; database rows cascade automatically.
      beforeDelete: async (user) => {
        const events = await repositories.events.listByHostWithStats(user.id);
        const storage = await getFileStorage();
        await Promise.all(
          events
            .map((event) => event.coverImageKey)
            .filter((key): key is string => Boolean(key))
            .map((key) => storage.delete(key).catch(() => undefined)),
        );
        logger.info({ userId: user.id, events: events.length }, "Deleting account");
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // No signed-cookie cache: signing a device out, or changing the password, must take
    // effect on the very next request rather than up to minutes later. One indexed lookup
    // per dashboard request is cheap at Comeby's size.
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 5 },
      "/forget-password": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
      "/send-verification-email": { window: 60, max: 2 },
      "/change-password": { window: 60, max: 5 },
      "/change-email": { window: 60, max: 3 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Every way in (password, Google, a confirmation link) ends with a new session. By then
        // the person has proved who they are, so saying why is safe.
        before: async (session) => {
          const host = await repositories.users.findById(session.userId);
          if (host?.suspendedAt) {
            throw new APIError("FORBIDDEN", {
              message: "This account is suspended",
              code: "ACCOUNT_SUSPENDED",
            });
          }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email" || ctx.path === "/update-user") {
        // The forms check these too, but only in the browser.
        const { name, image } = (ctx.body ?? {}) as { name?: unknown; image?: unknown };
        const tooLong = (value: unknown, max: number) =>
          typeof value === "string" && value.trim().length > max;
        if (
          tooLong(name, FIELD_LIMITS.hostNameMaxLength) ||
          tooLong(image, FIELD_LIMITS.urlMaxLength)
        ) {
          throw new APIError("BAD_REQUEST", {
            message: "Name or image too long",
            code: "TOO_LONG",
          });
        }
      }
      // Free-tier limit: at most N new accounts from the same network per day.
      if (ctx.path !== "/sign-up/email") return;
      const hits = await repositories.rateLimits.hit(
        `signup:${networkHash(ctx.headers ?? new Headers())}`,
        DAY_MS,
        new Date(),
      );
      if (hits > LIMITS.signupsPerNetworkPerDay) {
        throw new APIError("TOO_MANY_REQUESTS", {
          message: "Too many sign-ups from this network today",
          code: "TOO_MANY_SIGNUPS",
        });
      }
    }),
  },
  advanced: {
    useSecureCookies: env.NEXT_PUBLIC_APP_URL.startsWith("https://"),
    // The per-minute limits above are counted per address. By default Better Auth reads only
    // `x-forwarded-for` and gives up when it lists several, which puts every visitor in one
    // shared bucket. It shortens IPv6 to the /64 network, as `networkOf` does.
    ipAddress: { ipAddressHeaders: [...CLIENT_IP_HEADERS] },
  },
  telemetry: { enabled: false },
  // Better Auth's own log lines go through ours: JSON, and with addresses removed.
  logger: {
    level: "warn",
    log: (level, message, ...details) => {
      const err = details.find((detail) => detail instanceof Error);
      logger[level]({ auth: true, ...(err ? { err } : {}) }, scrubText(String(message)));
    },
  },
  onAPIError: {
    // Called for every refused request too. Only a failure of ours is worth a report: it is
    // answered with a 500 here, so Next.js never sees it.
    onError: async (error) => {
      const expected = error instanceof APIError && error.statusCode < 500;
      if (expected) return;
      logger.error({ err: error }, "Sign-in service failed");
      await reportError(error, { source: "server", route: "/api/auth/[...all]" });
    },
  },
  plugins: [
    // Bot check on the two forms that send email to arbitrary addresses. Off when
    // Turnstile isn't configured (local development).
    ...(isTurnstileEnabled()
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: env.TURNSTILE_SECRET_KEY ?? "",
            endpoints: ["/sign-up/email", "/request-password-reset"],
          }),
        ]
      : []),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
