import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/**
 * A guest's "going", as a ticket in the invite's own colours: the event above the tear line,
 * their name below it. The torn edge is `.invite-ticket` in src/themes/invite.css.
 */
export function RsvpTicket({
  title,
  date,
  name,
  plusOnes,
  stamp,
}: {
  title: string;
  date: string;
  name: string;
  plusOnes: number;
  /** The word across the corner; passed in so the success moment can animate it. */
  stamp: ReactNode;
}) {
  const t = useTranslations("rsvp");
  return (
    <div className="invite-ticket w-full max-w-sm bg-invite-accent text-start text-invite-accent-fg">
      <div className="flex flex-col gap-1.5 px-6 pt-5 pb-5">
        <p className="invite-heading line-clamp-3 break-words pb-[0.14em] text-2xl leading-[1.05]">
          {title}
        </p>
        <p className="font-medium text-sm">{date}</p>
      </div>
      <div className="invite-ticket-stub flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate font-semibold text-lg leading-tight">{name}</p>
          {plusOnes > 0 ? (
            <p className="text-sm">{t("ticketPlusOnes", { count: plusOnes })}</p>
          ) : null}
        </div>
        {stamp}
      </div>
    </div>
  );
}

export const ticketStampClass =
  "invite-heading shrink-0 -rotate-[9deg] rounded-lg border-[2.5px] border-current px-3 py-1.5 text-lg leading-none";
