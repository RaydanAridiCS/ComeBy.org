import { Ban, Trash2, Undo2 } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  deleteHostAction,
  liftSuspensionAction,
  suspendHostByIdAction,
} from "@/features/admin/actions";
import { ConfirmButton } from "@/features/admin/components/confirm-button";
import { EventRow } from "@/features/admin/components/event-row";
import { utcDay } from "@/features/admin/format";
import { adminMetadata } from "@/features/admin/metadata";
import { requireAdmin } from "@/server/auth/admin";
import { isAppError } from "@/server/errors";
import { adminService } from "@/server/services";

export const generateMetadata = () => adminMetadata("hostsTitle");

type Props = PageProps<"/admin/hosts/[id]">;

async function HostDetails({ params }: Pick<Props, "params">) {
  await requireAdmin();
  const { id } = await params;
  const [{ host, events, isOperator }, t] = await Promise.all([
    adminService.host(id).catch((error: unknown) => {
      if (isAppError(error)) notFound();
      throw error;
    }),
    getTranslations("admin"),
  ]);
  const responses = events.reduce((sum, event) => sum + event.stats.total, 0);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="heading break-words text-headline">{host.name}</h1>
        <p className="break-all text-muted-foreground">{host.email}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="pe-1 text-muted-foreground text-sm">
            {t("joined", { date: utcDay(host.createdAt) })}
          </span>
          {host.suspended ? <Badge variant="destructive">{t("suspendedBadge")}</Badge> : null}
          {host.emailVerified ? null : <Badge variant="warning">{t("unconfirmed")}</Badge>}
        </div>
      </div>

      {isOperator ? (
        <p className="text-muted-foreground text-sm">{t("operatorAccount")}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {host.suspended ? (
            <ConfirmButton
              label={t("lift")}
              icon={<Undo2 />}
              title={t("liftTitle", { name: host.name })}
              body={t("liftBody", { email: host.email })}
              done={t("lifted")}
              action={liftSuspensionAction.bind(null, host.id)}
            />
          ) : (
            <ConfirmButton
              destructive
              label={t("suspend")}
              icon={<Ban />}
              title={t("suspendTitle", { name: host.name })}
              body={t("suspendBody", { email: host.email })}
              done={t("suspended")}
              action={suspendHostByIdAction.bind(null, host.id)}
            />
          )}
          <ConfirmButton
            destructive
            label={t("deleteHost")}
            icon={<Trash2 />}
            title={t("deleteHostTitle", { name: host.name })}
            body={t("deleteHostBody", {
              email: host.email,
              events: events.length,
              responses,
            })}
            done={t("hostDeleted")}
            action={deleteHostAction.bind(null, host.id)}
            goTo="/admin/hosts"
          />
        </div>
      )}

      <section className="flex flex-col gap-4" aria-labelledby="host-events-heading">
        <h2 id="host-events-heading" className="heading text-xl">
          {t("eventsTitle")}
        </h2>
        {events.length === 0 ? (
          <p className="rounded-3xl border bg-card p-6 text-muted-foreground">
            {t("hostNoEvents")}
          </p>
        ) : (
          <ul className="flex flex-col divide-y rounded-3xl border bg-card">
            {events.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminHostPage({ params }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <HostDetails params={params} />
    </Suspense>
  );
}
