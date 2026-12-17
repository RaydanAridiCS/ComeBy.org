import { ArrowRight, ExternalLink, Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { NAV_FORWARD } from "@/components/motion/nav-direction";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { nearLimit } from "@/config/limits";
import type { ThemeId } from "@/features/events/schema";
import { isHidden } from "@/features/events/state";
import { formatDateParts, formatEventWhen } from "@/lib/dates";
import { fileUrl } from "@/server/adapters/storage";
import { requireUser } from "@/server/auth/session";
import type { EventWithStats } from "@/server/repositories/types";
import { eventService } from "@/server/services";
import { isEventOver } from "@/server/services/event.service";
import { ThemeHeroArt } from "@/themes/decorations";
import { InviteMini } from "@/themes/invite-mini";
import { InstallOffer } from "../../pwa/install-offer";
import { EventStatusBadges } from "./event-status-badges";
import { StartFromPast } from "./start-from-past";

export async function EventList() {
  const user = await requireUser("/dashboard");
  await connection();
  const now = new Date();
  const [events, usage, t] = await Promise.all([
    eventService.listForHost(user.id),
    eventService.usage(user.id),
    getTranslations("dashboard"),
  ]);

  const upcoming = events
    .filter((event) => !isEventOver(event, now))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const past = events.filter((event) => isEventOver(event, now));
  const latestPast = past.reduce<EventWithStats | null>(
    (latest, event) => (!latest || event.startsAt > latest.startsAt ? event : latest),
    null,
  );

  if (events.length === 0) return <EmptyState />;

  // Only once a limit is close; Settings always shows them.
  const meters = usageMeters(usage, t).filter((meter) => nearLimit(meter.used, meter.max));

  return (
    <div className="flex flex-col gap-6">
      {meters.length > 0 ? <UsageMeters meters={meters} label={t("usageLabel")} /> : null}
      {/* Only here, with at least one event: never in the first run, never on an invite. */}
      <InstallOffer />
      <Tabs defaultValue="upcoming">
        <TabsList>
          <TabsTrigger value="upcoming">
            {t("upcoming")}
            <span className="rounded-full bg-muted px-1.5 text-muted-foreground text-xs tabular-nums group-data-active:bg-brand-100 group-data-active:text-brand-900">
              {upcoming.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="past">
            {t("past")}
            <span className="rounded-full bg-muted px-1.5 text-muted-foreground text-xs tabular-nums">
              {past.length}
            </span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="upcoming" className="mt-4">
          {upcoming.length > 0 ? (
            <EventGrid events={upcoming} now={now} showNext />
          ) : (
            // Only reached by a host who has hosted before: no "first invite" copy here.
            <div className="flex flex-col items-center gap-5 rounded-3xl border border-dashed px-5 py-10 text-center">
              <div className="flex flex-col gap-1">
                <h2 className="heading text-lg">{t("emptyUpcomingTitle")}</h2>
                <p className="text-muted-foreground">{t("emptyUpcomingBody")}</p>
              </div>
              <div className="flex w-full flex-col items-center gap-2 sm:w-auto sm:flex-row">
                <Button asChild>
                  <Link href="/dashboard/events/new" transitionTypes={NAV_FORWARD}>
                    <Plus aria-hidden="true" />
                    {t("createEvent")}
                  </Link>
                </Button>
                {latestPast ? (
                  <StartFromPast eventId={latestPast.id} title={latestPast.title} />
                ) : null}
              </div>
            </div>
          )}
        </TabsContent>
        <TabsContent value="past" className="mt-4">
          {past.length > 0 ? (
            <EventGrid events={past} now={now} />
          ) : (
            <p className="rounded-3xl border border-dashed py-12 text-center text-muted-foreground">
              {t("emptyPastBody")}
            </p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

type Usage = Awaited<ReturnType<typeof eventService.usage>>;
type Meter = {
  key: string;
  label: string;
  hint?: string;
  used: number;
  max: number;
  /** "8 of 10" */
  value: string;
};

/** The free-plan limits as meters. "Active" isn't the "Upcoming" tab: cancelled events don't count. */
export function usageMeters(
  usage: Usage,
  t: Awaited<ReturnType<typeof getTranslations<"dashboard">>>,
): Meter[] {
  return [
    {
      key: "active",
      label: t("usageActive"),
      hint: t("usageActiveHint"),
      used: usage.active,
      max: usage.activeMax,
      value: t("usageOf", { used: usage.active, max: usage.activeMax }),
    },
    {
      key: "monthly",
      label: t("usageMonthly"),
      used: usage.monthly,
      max: usage.monthlyMax,
      value: t("usageOf", { used: usage.monthly, max: usage.monthlyMax }),
    },
  ];
}

export function UsageMeters({ meters, label }: { meters: Meter[]; label: string }) {
  return (
    <section aria-label={label} className="grid gap-3 sm:grid-cols-2">
      {meters.map((meter, index) => (
        <div
          key={meter.key}
          className="flex animate-rise flex-col gap-3 rounded-2xl border bg-card p-4"
          style={{ "--i": index } as CSSProperties}
        >
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex flex-col">
              <span className="font-medium">{meter.label}</span>
              {meter.hint ? (
                <span className="text-muted-foreground text-xs">{meter.hint}</span>
              ) : null}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{meter.value}</span>
          </div>
          <Progress value={(meter.used / meter.max) * 100} aria-label={meter.label} />
        </div>
      ))}
    </section>
  );
}

async function EmptyState() {
  const t = await getTranslations("dashboard");
  const quickStarts: { theme: ThemeId; label: string }[] = [
    { theme: "confetti", label: t("quickBirthday") },
    { theme: "wild", label: t("quickHike") },
    { theme: "midnight", label: t("quickGameNight") },
    { theme: "clean", label: t("quickMeetup") },
  ];
  return (
    <div className="flex animate-rise flex-col gap-8 rounded-3xl border bg-card p-6 sm:p-10">
      <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h2 className="heading text-title">{t("emptyTitle")}</h2>
          <p className="text-lg text-muted-foreground">{t("emptyBody")}</p>
        </div>
        <Button asChild size="lg">
          <Link href="/dashboard/events/new" transitionTypes={NAV_FORWARD}>
            <Plus aria-hidden="true" />
            {t("createEvent")}
          </Link>
        </Button>
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {quickStarts.map((item) => (
          <li key={item.theme} className="relative flex press-card flex-col gap-2.5">
            <InviteMini theme={item.theme} className="aspect-[3/4] w-full rounded-2xl border" />
            <Link
              href={`/dashboard/events/new?theme=${item.theme}`}
              transitionTypes={NAV_FORWARD}
              data-press
              className="rounded-sm font-semibold outline-none after:absolute after:inset-0 after:rounded-2xl hover:text-brand-700 focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ResponseBar({ stats }: { stats: EventWithStats["stats"] }) {
  const total = Math.max(stats.total, 1);
  const segments = [
    { key: "going", value: stats.going, className: "bg-success" },
    { key: "maybe", value: stats.maybe, className: "bg-warning" },
    { key: "no", value: stats.notGoing, className: "bg-muted-foreground/30" },
  ];
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
      {segments.map((segment) =>
        segment.value > 0 ? (
          <span
            key={segment.key}
            className={segment.className}
            style={{ width: `${(segment.value / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}

async function ResponseLine({ stats }: { stats: EventWithStats["stats"] }) {
  const t = await getTranslations("dashboard");
  return (
    <div className="flex flex-col gap-2.5">
      <ResponseBar stats={stats} />
      <p className="flex items-baseline justify-between gap-2 text-sm">
        {/* The event page's words: "Going" is people who answered going; "+1s" adds their guests. */}
        <span>
          <span className="font-semibold text-base">{t("goingCount", { count: stats.going })}</span>
          {stats.guests > stats.going ? (
            <span className="text-muted-foreground">
              {" · "}
              {t("withPlusOnes", { count: stats.guests })}
            </span>
          ) : null}
          {stats.waitlisted > 0 ? (
            <span className="text-muted-foreground">
              {" · "}
              {t("waitingCount", { count: stats.waitlisted })}
            </span>
          ) : null}
        </span>
        <span className="text-muted-foreground">{t("responsesCount", { count: stats.total })}</span>
      </p>
    </div>
  );
}

async function CardActions({ event, large }: { event: EventWithStats; large?: boolean }) {
  const t = await getTranslations("dashboard");
  return (
    <div className="relative z-10 mt-auto flex gap-2">
      <Button
        asChild
        size={large ? "default" : "sm"}
        variant={large ? "default" : "outline"}
        className={large ? "flex-1 sm:flex-none" : "flex-1"}
      >
        <Link href={`/dashboard/events/${event.id}`} transitionTypes={NAV_FORWARD}>
          {t("viewDashboard")}
          <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
        </Link>
      </Button>
      <Button asChild size={large ? "default" : "icon-sm"} variant="outline">
        <Link href={`/${event.slug}`} target="_blank">
          <ExternalLink aria-hidden="true" />
          <span className={large ? undefined : "sr-only"}>{t("viewInvite")}</span>
        </Link>
      </Button>
    </div>
  );
}

const cardLinkClass =
  "outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50";

/** The next event: its invite, how long is left, and the numbers, across the whole row. */
async function NextEvent({ event, now }: { event: EventWithStats; now: Date }) {
  const [t, format] = await Promise.all([getTranslations("dashboard"), getFormatter()]);
  const started = event.startsAt <= now;
  const inTime = format.relativeTime(event.startsAt, now);
  return (
    <li className="relative grid press-card animate-rise overflow-hidden rounded-3xl border bg-card [--press-scale:0.99] hover:border-foreground/60 sm:col-span-2 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:col-span-3 lg:grid-cols-[22rem_minmax(0,1fr)]">
      {event.coverImageKey ? (
        // biome-ignore lint/performance/noImgElement: covers are already resized WebP files
        <img
          src={fileUrl(event.coverImageKey)}
          alt=""
          className="aspect-[20/9] size-full object-cover sm:aspect-auto"
        />
      ) : (
        <div className="relative h-44 overflow-hidden sm:h-full sm:min-h-72">
          <InviteMini
            theme={event.theme}
            title={event.title}
            event={event}
            className="absolute! inset-x-0 top-0 aspect-[3/4] w-full"
          />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-7 lg:p-8">
        <div className="flex flex-col items-start gap-2">
          <p className="font-semibold text-brand-700">
            {started ? t("happeningNow") : t("startsIn", { time: inTime })}
          </p>
          <h2 className="heading break-words text-headline lg:text-title">
            <Link
              href={`/dashboard/events/${event.id}`}
              transitionTypes={NAV_FORWARD}
              data-press
              className={cardLinkClass}
            >
              {event.title}
            </Link>
          </h2>
          <p className="text-muted-foreground">
            {formatEventWhen(event.startsAt, event.endsAt, event.timezone)}
          </p>
          <EventStatusBadges event={event} now={now} />
        </div>
        <ResponseLine stats={event.stats} />
        <CardActions event={event} large />
      </div>
    </li>
  );
}

async function EventGrid({
  events,
  now,
  showNext = false,
}: {
  events: EventWithStats[];
  now: Date;
  /** Gives the first event the whole row (the upcoming list, soonest first). */
  showNext?: boolean;
}) {
  const [first, ...others] = events;
  const next = showNext && first && first.status !== "cancelled" && !isHidden(first) ? first : null;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {next ? <NextEvent event={next} now={now} /> : null}
      {(next ? others : events).map((event, index) => (
        <li
          key={event.id}
          className="relative flex press-card animate-rise flex-col overflow-hidden rounded-3xl border bg-card hover:border-foreground/60"
          style={{ "--i": Math.min(index, 6) } as CSSProperties}
        >
          {event.coverImageKey ? (
            // biome-ignore lint/performance/noImgElement: covers are already resized WebP files
            <img
              src={fileUrl(event.coverImageKey)}
              alt=""
              className="aspect-[20/9] w-full object-cover"
              loading="lazy"
            />
          ) : (
            <ThemeHeroArt
              theme={event.theme}
              date={formatDateParts(event.startsAt, event.timezone)}
              className="aspect-[20/9] w-full"
            />
          )}
          <div className="flex flex-1 flex-col gap-5 p-5">
            <div className="flex flex-col items-start gap-1.5">
              <h2 className="heading text-xl leading-tight">
                <Link
                  href={`/dashboard/events/${event.id}`}
                  transitionTypes={NAV_FORWARD}
                  data-press
                  className={cardLinkClass}
                >
                  {event.title}
                </Link>
              </h2>
              <p className="text-muted-foreground text-sm">
                {formatEventWhen(event.startsAt, event.endsAt, event.timezone)}
              </p>
              {/* Here and not over the artwork: some looks put the date in that corner. */}
              <EventStatusBadges event={event} now={now} />
            </div>
            <ResponseLine stats={event.stats} />
            <CardActions event={event} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function EventListSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-11 w-56 rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className="overflow-hidden rounded-3xl border bg-card">
            <Skeleton className="aspect-[20/9] w-full rounded-none" />
            <div className="flex flex-col gap-3 p-5">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-2 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
