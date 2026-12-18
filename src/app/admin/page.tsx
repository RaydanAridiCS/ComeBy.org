import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminHeading } from "@/features/admin/components/admin-heading";
import { adminMetadata } from "@/features/admin/metadata";
import { requireAdmin } from "@/server/auth/admin";
import { adminService } from "@/server/services";

export const generateMetadata = () => adminMetadata("overviewTitle");

async function Overview() {
  await requireAdmin();
  const [{ hosts, events, responses, review }, t, format] = await Promise.all([
    adminService.overview(),
    getTranslations("admin"),
    getFormatter(),
  ]);

  const recent = (count: number) => t("recentCount", { count });
  const counts = [
    {
      label: t("hostsTitle"),
      total: hosts.total,
      notes: [recent(hosts.recent), t("suspendedCount", { count: hosts.suspended })],
    },
    {
      label: t("eventsTitle"),
      total: events.total,
      notes: [recent(events.recent), t("upcomingCount", { count: events.upcoming })],
    },
    {
      label: t("responsesTitle"),
      total: responses.total,
      notes: [recent(responses.recent)],
    },
  ];

  return (
    <div className="flex flex-col gap-10">
      <AdminHeading title={t("overviewTitle")} subtitle={t("overviewSubtitle")} />

      <dl className="grid gap-3 sm:grid-cols-3">
        {counts.map(({ label, total, notes }) => (
          <div key={label} className="flex flex-col gap-2 rounded-3xl border bg-card p-5">
            <dt className="font-medium text-sm">{label}</dt>
            <dd className="heading text-4xl tabular-nums leading-none">{format.number(total)}</dd>
            {notes.map((note) => (
              <dd key={note} className="text-muted-foreground text-sm">
                {note}
              </dd>
            ))}
          </div>
        ))}
      </dl>

      <section className="flex flex-col gap-4" aria-labelledby="review-heading">
        <h2 id="review-heading" className="heading text-xl">
          {t("reviewTitle")}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border bg-card p-5">
          <ul className="flex flex-col gap-1">
            <li>{t("reviewEvents", { count: review.events })}</li>
            <li>{t("reviewComments", { count: review.comments })}</li>
          </ul>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/moderation">{t("reviewOpen")}</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <Overview />
    </Suspense>
  );
}
