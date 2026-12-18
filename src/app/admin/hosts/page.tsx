import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminHeading } from "@/features/admin/components/admin-heading";
import { Pager } from "@/features/admin/components/pager";
import { pageParam, utcDay } from "@/features/admin/format";
import { adminMetadata } from "@/features/admin/metadata";
import { requireAdmin } from "@/server/auth/admin";
import { adminService } from "@/server/services";

export const generateMetadata = () => adminMetadata("hostsTitle");

type Props = PageProps<"/admin/hosts">;

async function Hosts({ searchParams }: Pick<Props, "searchParams">) {
  await requireAdmin();
  const page = pageParam.parse((await searchParams).page);
  const [{ items, hasMore }, t] = await Promise.all([
    adminService.hosts(page),
    getTranslations("admin"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <AdminHeading title={t("hostsTitle")} subtitle={t("hostsSubtitle")} />
      {items.length === 0 ? (
        <p className="rounded-3xl border bg-card p-6 text-muted-foreground">{t("hostsEmpty")}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-3xl border bg-card">
          {items.map((host) => (
            <li
              key={host.id}
              className="relative flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-4 first:rounded-t-3xl last:rounded-b-3xl hover:bg-muted/50"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link
                  href={`/admin/hosts/${host.id}`}
                  className="break-words rounded-sm font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                >
                  {host.name}
                </Link>
                <p className="break-all text-muted-foreground text-sm">{host.email}</p>
                <p className="text-muted-foreground text-sm">
                  {t("joined", { date: utcDay(host.createdAt) })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {host.suspended ? <Badge variant="destructive">{t("suspendedBadge")}</Badge> : null}
                {host.emailVerified ? null : <Badge variant="warning">{t("unconfirmed")}</Badge>}
                <Badge variant="outline">{t("eventsCount", { count: host.eventCount })}</Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager path="/admin/hosts" page={page} hasMore={hasMore} />
    </div>
  );
}

export default function AdminHostsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <Hosts searchParams={searchParams} />
    </Suspense>
  );
}
