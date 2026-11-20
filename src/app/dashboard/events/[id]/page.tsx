import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { z } from "zod";
import { PageTransition } from "@/components/motion/page-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { EventDashboard } from "@/features/dashboard/components/event-dashboard";
import { toDashboardData } from "@/features/dashboard/dto";
import { fileUrl } from "@/server/adapters/storage";
import { requireUser } from "@/server/auth/session";
import { isAppError } from "@/server/errors";
import { rsvpService } from "@/server/services";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("dashboard") };
}

async function EventDashboardLoader({
  params,
  searchParams,
}: Pick<PageProps<"/dashboard/events/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  // The event form sends the host here with ?created=1 right after creating.
  const justCreated = (await searchParams).created === "1";
  const user = await requireUser(`/dashboard/events/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  await connection();
  const data = await rsvpService.dashboardData(user.id, id).catch((error: unknown) => {
    if (isAppError(error)) notFound();
    throw error;
  });
  return (
    <EventDashboard
      initialData={toDashboardData(data, new Date())}
      theme={data.event.theme}
      coverUrl={data.event.coverImageKey ? fileUrl(data.event.coverImageKey) : null}
      justCreated={justCreated}
    />
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-5 w-24" />
      <div className="overflow-hidden rounded-[2rem] border bg-card">
        <Skeleton className="h-20 w-full rounded-none sm:h-28" />
        <div className="flex flex-col gap-3 p-5 sm:p-6">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="mt-2 h-11 w-full rounded-xl sm:h-10" />
        </div>
      </div>
      <Skeleton className="h-20 rounded-3xl sm:h-24" />
      <Skeleton className="h-96 rounded-3xl" />
    </div>
  );
}

export default function EventDashboardPage({
  params,
  searchParams,
}: PageProps<"/dashboard/events/[id]">) {
  return (
    <PageTransition>
      <Suspense fallback={<DashboardSkeleton />}>
        <EventDashboardLoader params={params} searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}
