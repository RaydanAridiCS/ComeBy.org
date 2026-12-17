"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { StatusMessage } from "@/components/layout/status-message";
import { Button } from "@/components/ui/button";
import { isStaleVersionError, reportClientError } from "@/lib/report-client-error";

/**
 * What every error boundary shows: what happened, "Try again", and a way out. It reports the
 * error once and shows the code that finds it in the log. When the page is simply older than
 * the server, trying again can't work, so it offers a reload instead.
 * Needs the `common` and `errorPage` messages.
 */
export function ErrorMessage({
  error,
  retry,
  body,
  children,
}: {
  error: unknown;
  retry: () => void;
  /** Replaces the default explanation. */
  body?: string;
  /** A secondary action, such as a link home. */
  children?: ReactNode;
}) {
  const t = useTranslations();
  const stale = isStaleVersionError(error);
  const [reference, setReference] = useState<string | null>(null);
  useEffect(() => {
    setReference(reportClientError(error));
  }, [error]);
  return (
    <>
      <StatusMessage
        mark="!"
        title={t("errorPage.title")}
        body={stale ? t("errorPage.updatedBody") : (body ?? t("errorPage.body"))}
      >
        <Button onClick={stale ? () => window.location.reload() : retry} size="lg">
          <RotateCcw aria-hidden="true" />
          {stale ? t("errorPage.reload") : t("common.tryAgain")}
        </Button>
        {children}
      </StatusMessage>
      {reference && !stale ? (
        <p className="max-w-md text-pretty text-muted-foreground text-sm">
          {t("errorPage.reference", { code: reference })}
        </p>
      ) : null}
    </>
  );
}
