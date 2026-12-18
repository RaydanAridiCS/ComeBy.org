import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminHeading } from "@/features/admin/components/admin-heading";
import { EventRow } from "@/features/admin/components/event-row";
import { Pager } from "@/features/admin/components/pager";
import { pageParam } from "@/features/admin/format";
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
            <EventRow
              key={event.id}
              event={event}
              account={{ name: event.accountName, email: event.accountEmail }}
            />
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
