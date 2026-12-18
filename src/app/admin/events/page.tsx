import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminHeading } from "@/features/admin/components/admin-heading";
import { Pager } from "@/features/admin/components/pager";
import { pageParam, utcDay, utcMinute } from "@/features/admin/format";
import { adminMetadata } from "@/features/admin/metadata";
import { requireAdmin } from "@/server/auth/admin";
import { adminService } from "@/server/services";

export const generateMetadata = () => adminMetadata("eventsTitle");

type Props = PageProps<"/admin/events">;

async function Events({ searchParams }: Pick<Props, "searchParams">) {
  await requireAdmin();
  const page = pageParam.parse((await searchParams).page);
  const [{ items, hasMore }, t] = await Promise.all([
    adminService.events(page),
    getTranslations("admin"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <AdminHeading title={t("eventsTitle")} subtitle={t("eventsSubtitle")} />
      {items.length === 0 ? (
        <p className="rounded-3xl border bg-card p-6 text-muted-foreground">{t("eventsEmpty")}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-3xl border bg-card">
          {items.map((event) => (
            <li
              key={event.id}
              className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-4"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="break-words font-semibold">{event.title}</p>
                <p className="break-words text-muted-foreground text-sm">
                  {t("host", { name: event.hostName, email: event.hostEmail })}
                </p>
                <p className="text-muted-foreground text-sm">
                  {t("eventDates", {
                    starts: utcMinute(event.startsAt),
                    created: utcDay(event.createdAt),
                  })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {event.hidden ? <Badge variant="destructive">{t("hidden")}</Badge> : null}
                {event.status === "cancelled" ? (
                  <Badge variant="outline">{t("cancelled")}</Badge>
                ) : null}
                <Badge variant="outline">
                  {t("responsesCount", { count: event.responseCount })}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager path="/admin/events" page={page} hasMore={hasMore} />
    </div>
  );
}

export default function AdminEventsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <Events searchParams={searchParams} />
    </Suspense>
  );
}
