"use client";

import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { isConnectionError, reportClientError } from "./report-client-error";
import type { ActionResult } from "./result";

/**
 * Calls a server action and always comes back with a result. The action itself never throws
 * (`runAction`), but the trip to the server can fail: no signal, a server restart, or a page
 * left open while a new version went live. Inside a transition such an error would replace the
 * page, and everything typed into the form, with the error screen.
 */
export function useServerCall() {
  const t = useTranslations();
  return useCallback(
    async <T>(work: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> => {
      try {
        return await work();
      } catch (error) {
        // Redirects travel as errors and belong to Next.js.
        unstable_rethrow(error);
        if (unstable_isUnrecognizedActionError(error)) {
          return { ok: false, error: { code: "outdated", message: t("errors.outdated") } };
        }
        if (isConnectionError(error)) {
          return { ok: false, error: { code: "offline", message: t("common.networkError") } };
        }
        const message = t("errors.unexpected", { code: reportClientError(error) });
        return { ok: false, error: { code: "generic", message } };
      }
    },
    [t],
  );
}
