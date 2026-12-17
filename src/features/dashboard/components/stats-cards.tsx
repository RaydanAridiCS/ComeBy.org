"use client";

import { useTranslations } from "next-intl";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Progress } from "@/components/ui/progress";
import { nearLimit } from "@/config/limits";
import { cn } from "@/lib/utils";
import type { RsvpStats } from "@/server/repositories/types";

/**
 * Who's coming, in one row: going, maybe, can't go, and the headcount with +1s when it
 * differs. The event list uses the same words ("10 going · 17 with +1s").
 */
export function StatsCards({
  stats,
  guestLimit,
  capacity,
}: {
  stats: RsvpStats;
  /** The host's own limit on how many people can come, if they set one. */
  guestLimit: number | null;
  capacity: { used: number; max: number };
}) {
  const t = useTranslations("eventDashboard");
  const cells = [
    { key: "going", label: t("statGoing"), value: stats.going, dot: "bg-success" },
    { key: "maybe", label: t("statMaybe"), value: stats.maybe, dot: "bg-warning" },
    {
      key: "not-going",
      label: t("statNotGoing"),
      value: stats.notGoing,
      dot: "bg-muted-foreground/40",
    },
    ...(stats.guests > stats.going
      ? [{ key: "guests", label: t("statGuests"), value: stats.guests, dot: "bg-brand" }]
      : []),
  ];
  return (
    <section className="flex animate-rise flex-col gap-3 [--i:2]">
      <dl
        className={cn(
          "grid divide-x divide-border overflow-hidden rounded-3xl border bg-card rtl:divide-x-reverse",
          cells.length === 4 ? "grid-cols-4" : "grid-cols-3",
        )}
      >
        {cells.map((cell) => (
          <div
            key={cell.key}
            className="flex min-w-0 flex-col gap-1.5 px-2.5 py-3.5 sm:px-5 sm:py-4"
          >
            <dt className="flex items-center gap-1.5 whitespace-nowrap font-medium text-muted-foreground text-xs sm:text-sm">
              {/* The colour key for the bars on the event list; no room for it on a phone. */}
              <span
                className={cn("hidden size-2 shrink-0 rounded-full sm:block", cell.dot)}
                aria-hidden="true"
              />
              {cell.label}
            </dt>
            <dd
              className={cn(
                "heading text-4xl leading-none tabular-nums sm:text-6xl",
                cell.key === "guests" && "text-brand-700",
              )}
            >
              <AnimatedNumber value={cell.value} />
            </dd>
          </div>
        ))}
      </dl>
      {guestLimit !== null ? <Spots taken={stats.guests} limit={guestLimit} /> : null}
      {nearLimit(capacity.used, capacity.max) ? (
        <div className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-muted-foreground text-xs">
          <Progress
            value={(capacity.used / capacity.max) * 100}
            className="flex-1"
            aria-label={t("statCapacity", { count: capacity.used, max: capacity.max })}
          />
          <span className="shrink-0 tabular-nums">
            {t("statCapacity", { count: capacity.used, max: capacity.max })}
          </span>
        </div>
      ) : null}
    </section>
  );
}

/** How full the event is, against the limit the host set. */
function Spots({ taken, limit }: { taken: number; limit: number }) {
  const t = useTranslations("eventDashboard");
  const used = t("spotsUsed", { used: taken, max: limit });
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-2xl border bg-card px-4 py-3 text-sm">
      <span className="font-semibold tabular-nums">{used}</span>
      <Progress
        value={Math.min(100, (taken / limit) * 100)}
        className="order-last basis-full sm:order-none sm:flex-1 sm:basis-0"
        aria-label={used}
      />
      <span className="text-muted-foreground tabular-nums">
        {taken > limit
          ? t("spotsOver", { count: taken - limit })
          : t("spotsLeft", { count: limit - taken })}
      </span>
    </div>
  );
}
