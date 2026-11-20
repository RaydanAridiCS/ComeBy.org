"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/**
 * What the page knows about its own freshness. `live`: the stream is open, changes show at
 * once. `polling`: no stream, the page asks every 15 seconds. `offline`: the last refresh
 * failed. `signedOut`: the server no longer accepts this session.
 */
export type LiveStatusValue = "connecting" | "live" | "polling" | "offline" | "signedOut";

export function LiveStatus({
  status,
  updatedAt,
  showLive,
  onRetry,
  signInHref,
}: {
  status: LiveStatusValue;
  /** When the data on screen was fetched (ms). */
  updatedAt: number;
  /** Only an event that can still get responses says it's live or polling. */
  showLive: boolean;
  onRetry: () => void;
  signInHref: string;
}) {
  const t = useTranslations("eventDashboard");
  const locale = useLocale();
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(
    updatedAt,
  );

  let content: React.ReactNode = null;
  if (status === "offline") {
    content = (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-1 font-semibold text-danger-ink text-xs">
          <WifiOff className="size-3.5" aria-hidden="true" />
          {t("statusOffline", { time })}
        </span>
        <Button variant="ghost" size="xs" onClick={onRetry}>
          <RefreshCw />
          {t("statusRetry")}
        </Button>
      </span>
    );
  } else if (status === "signedOut") {
    content = (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="rounded-full bg-muted px-2.5 py-1 font-semibold text-muted-foreground text-xs">
          {t("statusSignedOut")}
        </span>
        <Button asChild variant="ghost" size="xs">
          <Link href={signInHref}>{t("statusSignIn")}</Link>
        </Button>
      </span>
    );
  } else if (showLive && status === "live") {
    content = (
      <span className="inline-flex items-center gap-2 rounded-full bg-success-soft px-2.5 py-1 font-semibold text-success-ink text-xs">
        <span className="relative flex size-2" aria-hidden="true">
          <span className="absolute inset-0 animate-ping-soft rounded-full bg-success" />
          <span className="relative size-2 rounded-full bg-success" />
        </span>
        {t("liveUpdates")}
      </span>
    );
  } else if (showLive && status === "polling") {
    content = (
      <span className="inline-flex items-center gap-2 rounded-full bg-muted px-2.5 py-1 font-semibold text-muted-foreground text-xs">
        <span className="size-2 rounded-full bg-muted-foreground/50" aria-hidden="true" />
        {t("statusPolling")}
      </span>
    );
  }

  // One polite live region: a change of state is announced once, never every refresh.
  return (
    <output aria-live="polite" className="inline-flex">
      {content}
    </output>
  );
}
