import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { isHidden } from "@/features/events/state";
import { fileUrl } from "@/server/adapters/storage";
import type { EventWithStats } from "@/server/repositories/types";
import { InviteMini } from "@/themes/invite-mini";
import { utcDay, utcMinute } from "../format";

/** An event in an admin list: its poster, its dates and how many answered. Opens its page. */
export function EventRow({
  event,
  account,
}: {
  event: EventWithStats;
  /** Whose it is, in lists that mix hosts. */
  account?: { name: string; email: string };
}) {
  const t = useTranslations("admin");
  const { stats } = event;
  return (
    <li className="relative flex gap-4 p-4 first:rounded-t-3xl last:rounded-b-3xl hover:bg-muted/50 sm:gap-5 sm:p-5">
      <div className="aspect-[3/4] w-24 shrink-0 self-start overflow-hidden rounded-xl border sm:w-28">
        {event.coverImageKey ? (
          // biome-ignore lint/performance/noImgElement: covers are already resized WebP files
          <img src={fileUrl(event.coverImageKey)} alt="" className="size-full object-cover" />
        ) : (
          <InviteMini theme={event.theme} title={event.title} event={event} className="size-full" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={`/admin/events/${event.id}`}
          className="break-words rounded-sm font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          {event.title}
        </Link>
        {account ? (
          <p className="break-words text-muted-foreground text-sm">
            {t("host", { name: account.name, email: account.email })}
          </p>
        ) : null}
        <p className="text-muted-foreground text-sm">
          {t("eventDates", { starts: utcMinute(event.startsAt), created: utcDay(event.createdAt) })}
        </p>
        <p className="text-sm">
          {stats.total === 0
            ? t("responsesCount", { count: 0 })
            : t("answers", {
                going: stats.going,
                maybe: stats.maybe,
                notGoing: stats.notGoing,
              })}
        </p>
        <div className="flex flex-wrap gap-1.5 pt-1 empty:hidden">
          {isHidden(event) ? <Badge variant="destructive">{t("hidden")}</Badge> : null}
          {event.status === "cancelled" ? <Badge variant="outline">{t("cancelled")}</Badge> : null}
        </div>
      </div>
    </li>
  );
}
