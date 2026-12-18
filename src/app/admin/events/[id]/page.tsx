import { ExternalLink, Eye, EyeOff, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  deleteEventAsAdminAction,
  hideEventAction,
  restoreEventAction,
} from "@/features/admin/actions";
import { ConfirmButton } from "@/features/admin/components/confirm-button";
import { EventPoster } from "@/features/admin/components/event-poster";
import { utcDay, utcMinute } from "@/features/admin/format";
import { adminMetadata } from "@/features/admin/metadata";
import { isHidden } from "@/features/events/state";
import { requireAdmin } from "@/server/auth/admin";
import { isAppError } from "@/server/errors";
import { adminService } from "@/server/services";

export const generateMetadata = () => adminMetadata("eventsTitle");

type Props = PageProps<"/admin/events/[id]">;

async function EventDetails({ params }: Pick<Props, "params">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ event, host, stats }, t, tCounts, format] = await Promise.all([
    adminService.event(id).catch((error: unknown) => {
      if (isAppError(error)) notFound();
      throw error;
    }),
    getTranslations("admin"),
    getTranslations("eventDashboard"),
    getFormatter(),
  ]);

  const counts = [
    { label: tCounts("statGoing"), value: stats.going },
    { label: tCounts("statGuests"), value: stats.guests },
    { label: tCounts("statMaybe"), value: stats.maybe },
    { label: tCounts("statNotGoing"), value: stats.notGoing },
    ...(stats.waitlisted > 0 ? [{ label: t("waitlist"), value: stats.waitlisted }] : []),
  ];

  return (
    <div className="grid items-start gap-8 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="heading break-words text-headline">{event.title}</h1>
          <p className="text-muted-foreground">
            {t("eventDates", {
              starts: utcMinute(event.startsAt),
              created: utcDay(event.createdAt),
            })}
          </p>
          <p className="break-words text-sm">
            <Link
              href={`/admin/hosts/${host.id}`}
              className="font-medium text-brand-700 underline underline-offset-4 hover:text-brand-800"
            >
              {t("host", { name: host.name, email: host.email })}
            </Link>
          </p>
          <div className="flex flex-wrap gap-1.5 empty:hidden">
            {event.hiddenAt ? <Badge variant="destructive">{t("hidden")}</Badge> : null}
            {host.suspendedAt ? <Badge variant="destructive">{t("hostSuspended")}</Badge> : null}
            {event.status === "cancelled" ? (
              <Badge variant="outline">{t("cancelled")}</Badge>
            ) : null}
            {event.reportCount > 0 ? (
              <Badge variant="outline">{t("reportsCount", { count: event.reportCount })}</Badge>
            ) : null}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3">
          {counts.map(({ label, value }) => (
            <div key={label} className="flex flex-col gap-2 rounded-3xl border bg-card p-5">
              <dt className="font-medium text-sm">{label}</dt>
              <dd className="heading text-4xl tabular-nums leading-none">{format.number(value)}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-2">
          {isHidden(event) ? null : (
            <Button asChild variant="outline" size="sm">
              <Link href={`/${event.slug}`} target="_blank">
                <ExternalLink />
                {t("viewInvite")}
              </Link>
            </Button>
          )}
          {event.hiddenAt ? (
            <ConfirmButton
              label={t("show")}
              icon={<Eye />}
              title={t("restoreTitle")}
              body={t("restoreBody")}
              done={t("restored")}
              action={restoreEventAction.bind(null, event.id)}
            />
          ) : (
            <ConfirmButton
              label={t("hide")}
              icon={<EyeOff />}
              title={t("hideTitle")}
              body={t("hideBody")}
              done={t("hiddenDone")}
              action={hideEventAction.bind(null, event.id)}
            />
          )}
          <ConfirmButton
            destructive
            label={t("delete")}
            icon={<Trash2 />}
            title={t("deleteTitle")}
            body={`${t("deleteCount", { title: event.title, count: stats.total })} ${t("deleteBody")}`}
            done={t("deleted")}
            action={deleteEventAsAdminAction.bind(null, event.id)}
            goTo="/admin/events"
          />
        </div>
      </div>
      <EventPoster event={event} />
    </div>
  );
}

export default function AdminEventPage({ params }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <EventDetails params={params} />
    </Suspense>
  );
}
