"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SITE } from "@/config/site";
import type { ThemeId } from "@/features/events/schema";
import { ThemeHeroArt } from "@/themes/decorations";
import type { DashboardData } from "../dto";
import { useEventStream } from "../use-event-stream";
import { ActivityFeed } from "./activity-feed";
import { EventActions } from "./event-actions";
import { EventStateBadge } from "./event-status-badges";
import { InviteReadyPanel } from "./invite-ready-panel";
import { LiveStatus, type LiveStatusValue } from "./live-status";
import { NudgeCard } from "./nudge-card";
import { ResponsesTable } from "./responses-table";
import { ShareCard, ShareRow, UpdateMessageCard } from "./share-card";
import { StatsCards } from "./stats-cards";

/** How often the page asks for fresh data when it has no stream. */
const POLL_MS = 15_000;

/** The server no longer accepts this session (signed out elsewhere, or expired). */
class SignedOutError extends Error {}

async function fetchDashboard(eventId: string): Promise<DashboardData> {
  const response = await fetch(`/api/events/${eventId}/live`, { cache: "no-store" });
  if (response.status === 401) throw new SignedOutError("Signed out");
  if (!response.ok) throw new Error(`Dashboard refresh failed: ${response.status}`);
  return (await response.json()) as DashboardData;
}

/**
 * The host's view of one event. Starts from server-rendered data and keeps itself fresh:
 * a server-sent "something changed" signal triggers a refetch (ADR 0020), and when the
 * stream is unavailable it polls every 15 seconds instead.
 */
export function EventDashboard({
  initialData,
  theme,
  coverUrl = null,
  justCreated = false,
}: {
  initialData: DashboardData;
  theme: ThemeId;
  /** The event's cover image, shown as the banner instead of the theme's art. */
  coverUrl?: string | null;
  /** The host arrived straight from creating this event (`?created=1`). */
  justCreated?: boolean;
}) {
  const t = useTranslations();
  // Decided once, on arrival: the panel stays until dismissed, even after a response comes in.
  const [showReady, setShowReady] = useState(
    justCreated && initialData.responses.length === 0 && !initialData.event.hidden,
  );
  // The host submitted from far down the form, and the browser keeps that scroll offset when
  // this page replaces it. Start at the top, where the panel is.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on arrival only
  useLayoutEffect(() => {
    if (showReady) window.scrollTo(0, 0);
  }, []);
  const queryClient = useQueryClient();
  const queryKey = ["event-dashboard", initialData.event.id];

  // After a server action, the page re-renders with fresher data: adopt it right away.
  useEffect(() => {
    queryClient.setQueryData<DashboardData>(["event-dashboard", initialData.event.id], (current) =>
      !current || current.at < initialData.at ? initialData : current,
    );
  }, [queryClient, initialData]);

  const stream = useEventStream(
    initialData.event.id,
    () => void queryClient.refetchQueries({ queryKey: ["event-dashboard", initialData.event.id] }),
  );
  const query = useQuery({
    queryKey,
    queryFn: () => fetchDashboard(initialData.event.id),
    initialData,
    // With the stream open, signals drive refetches; without it, poll.
    refetchInterval: stream === "open" ? false : POLL_MS,
    refetchIntervalInBackground: false,
    // Try even when the browser says it's offline (the default pauses instead), so a failed
    // refresh is reported rather than silently waited out.
    networkMode: "always",
    // One quick retry, then say so: the status must not claim "live" over stale numbers.
    retry: (failures, error) => !(error instanceof SignedOutError) && failures < 1,
  });
  const { data, refetch } = query;

  const status: LiveStatusValue =
    query.error instanceof SignedOutError
      ? "signedOut"
      : query.isError
        ? "offline"
        : stream === "open"
          ? "live"
          : stream === "down"
            ? "polling"
            : "connecting";

  const { event } = data;
  // Only a live event can get new responses, so only it shows "Updates live" and reminders.
  const live = event.state === "live";

  /** Drops `?created=1` without a round trip, so a reload or a shared link doesn't show the panel. */
  const forgetCreated = () => {
    if (new URLSearchParams(window.location.search).has("created")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="flex flex-col gap-6">
          <Link
            href="/dashboard"
            className="relative hit-area inline-flex animate-rise items-center gap-1.5 self-start rounded-lg py-1 font-medium text-muted-foreground text-sm transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("eventDashboard.backToEvents")}
          </Link>

          {showReady && live ? (
            <InviteReadyPanel
              event={event}
              theme={theme}
              onShare={forgetCreated}
              onDismiss={() => {
                setShowReady(false);
                forgetCreated();
              }}
            />
          ) : null}

          <header className="animate-rise overflow-hidden rounded-[2rem] border bg-card shadow-sm [--i:1]">
            {coverUrl ? (
              // biome-ignore lint/performance/noImgElement: covers are already resized WebP files
              <img src={coverUrl} alt="" className="h-20 w-full object-cover sm:h-28" />
            ) : (
              // The middle of the theme's cover art, as on the event list (not the page backdrop,
              // whose top strip is nearly blank for several themes).
              <ThemeHeroArt theme={theme} className="h-20 w-full sm:h-28" />
            )}
            <div className="flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex min-w-0 flex-col gap-2">
                  <h1 className="heading break-words text-headline">{event.title}</h1>
                  <p className="text-muted-foreground">{event.when}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <EventStateBadge state={event.state} />
                    <LiveStatus
                      status={status}
                      updatedAt={query.dataUpdatedAt}
                      showLive={live}
                      onRetry={() => void refetch()}
                      signInHref={`/login?next=${encodeURIComponent(`/dashboard/events/${event.id}`)}`}
                    />
                  </div>
                </div>
                <EventActions event={event} />
              </div>
              {live && !showReady ? (
                <div className="border-t pt-4">
                  <ShareRow event={event} />
                </div>
              ) : null}
            </div>
          </header>

          {event.state === "hidden" ? (
            <Alert>
              <AlertTitle>{t("eventDashboard.hiddenTitle")}</AlertTitle>
              <AlertDescription>
                <p>{t("eventDashboard.hiddenBody")}</p>
                <p>
                  {t.rich("eventDashboard.hiddenContact", {
                    email: SITE.contactEmail,
                    link: (chunks) => <a href={`mailto:${SITE.contactEmail}`}>{chunks}</a>,
                  })}
                </p>
              </AlertDescription>
            </Alert>
          ) : null}

          {/* Closed, cancelled or ended: what the host can still do comes before the numbers.
              After an edit, the message telling the group what changed. */}
          <ShareCard event={event} />
          <UpdateMessageCard event={event} />

          <StatsCards stats={data.stats} capacity={data.capacity} />

          {/* The list takes the full width, so a response fits on one line on a wide screen. */}
          <ResponsesTable data={data} />

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {live ? <NudgeCard event={event} maybe={data.stats.maybe} /> : null}
            <ActivityFeed activity={data.activity} />
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
