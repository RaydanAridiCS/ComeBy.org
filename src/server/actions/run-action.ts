import "server-only";

import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { getServerTranslator } from "@/i18n/config";
import { logger } from "@/lib/logger";
import { createReference } from "@/lib/reference";
import type { ActionResult } from "@/lib/result";
import { AppError, isAppError } from "../errors";
import { reportError } from "../monitoring/error-reporting";

type Translator = ReturnType<typeof getServerTranslator>;

function translateKey(
  t: Translator,
  key: string,
  params?: Record<string, string | number>,
): string {
  // Keys come from our own code (schemas and services), so they always exist in the catalogue.
  return t.has(key as never) ? t(key as never, params as never) : key;
}

function limitMessage(t: Translator, error: AppError): string {
  const limit = String(error.params.limit ?? "default");
  const key = `errors.limits.${limit}`;
  return t.has(key as never)
    ? t(key as never, { max: error.params.max ?? "" } as never)
    : t("errors.limits.default");
}

function zodFieldErrors(t: Translator, error: ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".");
    if (!fieldErrors[path]) fieldErrors[path] = translateKey(t, issue.message);
  }
  return fieldErrors;
}

/**
 * Converts any error from a service into a translated, user-safe ActionResult. An error
 * nobody planned for is logged and reported with the action's name and a short code, and the
 * person sees the same code, so they can quote it.
 */
export function toActionError(error: unknown, action: string): ActionResult<never> {
  const t = getServerTranslator();
  if (error instanceof ZodError) {
    return {
      ok: false,
      error: {
        code: "validation",
        message: t("errors.validation"),
        fieldErrors: zodFieldErrors(t, error),
      },
    };
  }
  if (isAppError(error)) {
    const message =
      error.code === "limit_reached"
        ? limitMessage(t, error)
        : translateKey(t, `errors.${error.code}`);
    const fieldErrors = Object.fromEntries(
      Object.entries(error.fieldErrors).map(([field, key]) => [
        field,
        translateKey(t, key, error.params),
      ]),
    );
    return { ok: false, error: { code: error.code, message, fieldErrors } };
  }
  const reference = createReference();
  logger.error({ err: error, action, reference }, "Unexpected error in server action");
  // Next.js never sees this error (it is turned into a result), so report it here. Not waited
  // for: the person gets their answer now, and reportError never throws.
  void reportError(error, { source: "server", action, reference });
  return {
    ok: false,
    error: { code: "generic", message: t("errors.unexpected", { code: reference }) },
  };
}

/**
 * Runs a server action body and converts thrown errors into an ActionResult.
 * Next.js control-flow errors (redirect, notFound) are re-thrown untouched.
 * `name` identifies the action in the log and in error reports.
 */
export async function runAction<T>(name: string, work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    unstable_rethrow(error);
    return toActionError(error, name);
  }
}

export { AppError };
