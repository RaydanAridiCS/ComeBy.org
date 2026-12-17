"use client";

import { createAuthClient } from "better-auth/react";
import { isBotCheckError } from "./turnstile-header";

/** The error code for a request that never got an answer. Ours, not Better Auth's. */
const OFFLINE = "OFFLINE";

/**
 * Browser-side auth helpers (sign in, sign up, sign out, password reset). A lost connection
 * comes back as an ordinary error, like a refusal does, so every form can show it.
 */
export const authClient = createAuthClient({
  fetchOptions: {
    customFetchImpl: async (input, init) => {
      try {
        return await fetch(input, init);
      } catch {
        return Response.json({ code: OFFLINE, message: OFFLINE }, { status: 503 });
      }
    },
  },
});

export const { signIn, signUp, signOut, useSession } = authClient;

/** The message (a translation key) for an auth failure the form has no better words for. */
export function authErrorKey(error: { code?: string | undefined; status?: number }): string {
  if (error.code === OFFLINE) return "common.networkError";
  if (isBotCheckError(error.code)) return "errors.bot_check_failed";
  if (error.status === 429) return "errors.rate_limited";
  return "errors.generic";
}
