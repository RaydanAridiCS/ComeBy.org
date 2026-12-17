import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ModerationQueue, type QueueItem } from "@/features/admin/components/moderation-queue";
import {
  type ReportedCommentItem,
  ReportedComments,
} from "@/features/admin/components/reported-comments";
import { SuspendedHosts } from "@/features/admin/components/suspended-hosts";
import { requireAdmin } from "@/server/auth/admin";
import { adminEmails, isAdmin } from "@/server/auth/admin-policy";
import { getCurrentUser } from "@/server/auth/session";
import { adminService } from "@/server/services";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  // Everyone else gets the not-found page, and the tab title must not give it away either.
  if (!isAdmin(await getCurrentUser())) return { title: t("notFound.title") };
  return { title: t("admin.title") };
}

const AUDIT_LABEL = {
  restore_event: "auditRestore",
  delete_event: "auditDelete",
  suspend_host: "auditSuspend",
  lift_suspension: "auditLift",
  restore_comment: "auditRestoreComment",
  delete_comment: "auditDeleteComment",
} as const;

/** Operators work in different places, so times are UTC and say so. */
const utcMinute = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

async function AdminContent() {
  await requireAdmin();
  const [queue, suspended, comments, actions, t] = await Promise.all([
    adminService.queue(),
    adminService.suspendedHosts(),
    adminService.reportedComments(),
    adminService.recentActions(),
    getTranslations("admin"),
  ]);

  const operators = adminEmails();
  const items: QueueItem[] = queue.map((item) => ({
    id: item.id,
    slug: item.slug,
    title: item.title,
    status: item.status,
    hostName: item.hostName,
    hostEmail: item.hostEmail,
    reportCount: item.reportCount,
    hidden: Boolean(item.hiddenAt),
    hostSuspended: item.hostSuspended,
    canSuspendHost: !operators.includes(item.hostEmail.toLowerCase()),
    reasons: Object.entries(item.reasons).map(([reason, count]) => ({
      reason: reason as QueueItem["reasons"][number]["reason"],
      count: count ?? 0,
    })),
    recentDetails: item.recentDetails,
  }));

  const reportedComments: ReportedCommentItem[] = comments.map((comment) => ({
    id: comment.id,
    body: comment.body,
    by: comment.authorName ?? comment.hostName,
    byHost: comment.authorName === null,
    eventTitle: comment.eventTitle,
    eventSlug: comment.eventSlug,
    reportCount: comment.reportCount,
    hiddenSince: comment.hiddenAt ? utcMinute(comment.hiddenAt) : "",
  }));

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-2">
        <h1 className="heading text-headline">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      <section className="flex flex-col gap-4" aria-labelledby="queue-heading">
        <h2 id="queue-heading" className="heading text-xl">
          {t("queueTitle")}
        </h2>
        <ModerationQueue items={items} />
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="comments-heading">
        <h2 id="comments-heading" className="heading text-xl">
          {t("commentsTitle")}
        </h2>
        <ReportedComments items={reportedComments} />
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="suspended-heading">
        <h2 id="suspended-heading" className="heading text-xl">
          {t("suspendedTitle")}
        </h2>
        <SuspendedHosts
          hosts={suspended.map(({ suspendedAt, ...host }) => ({
            ...host,
            since: utcMinute(suspendedAt),
          }))}
        />
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="audit-heading">
        <h2 id="audit-heading" className="heading text-xl">
          {t("auditTitle")}
        </h2>
        {actions.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("auditEmpty")}</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-3xl border bg-card">
            {actions.map((entry) => (
              <li key={entry.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
                <span>
                  {t(AUDIT_LABEL[entry.action], {
                    admin: entry.adminEmail,
                    event: entry.eventTitle ?? "",
                    host: entry.hostEmail ?? "",
                  })}
                </span>
                <time dateTime={entry.createdAt.toISOString()} className="text-muted-foreground">
                  {utcMinute(entry.createdAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-3xl" />}>
      <AdminContent />
    </Suspense>
  );
}
