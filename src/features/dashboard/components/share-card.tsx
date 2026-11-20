"use client";

import {
  BellRing,
  CalendarCheck2,
  Copy,
  Download,
  LockOpen,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  QrCode,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { NAV_FORWARD } from "@/components/motion/nav-direction";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCopy } from "@/components/use-copy";
import { LIMITS } from "@/config/limits";
import { whatsappShareUrl } from "@/lib/share";
import { cn } from "@/lib/utils";
import type { DashboardData } from "../dto";
import { DuplicateButton, ReopenRsvpsButton } from "./event-actions";
import { CopyLinkLabel, useInviteShare, useUpdateMessage, WhatsAppButton } from "./share-actions";

type ShareEvent = DashboardData["event"];

/**
 * What the host can do with the link once it isn't live: keep the link but say answers are
 * off when closed, tell the group when it's cancelled, and plan the next one when it has
 * ended. A live event shares from the row in the page's header (`ShareRow`); a hidden one
 * has nothing to share.
 */
export function ShareCard({ event }: { event: ShareEvent }) {
  switch (event.state) {
    case "closed":
      return <ClosedShareCard event={event} />;
    case "cancelled":
      return <CancelledShareCard event={event} />;
    case "ended":
      return <EndedCard event={event} />;
    case "live":
    case "hidden":
      return null;
  }
}

function Card({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-3xl border bg-card p-5 shadow-xs sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="heading text-xl">{title}</h2>
        <p className="text-pretty text-muted-foreground text-sm">{body}</p>
      </div>
      {children}
    </section>
  );
}

/** The invite's address, which copies itself when pressed. */
function CopyLinkField({ event, className }: { event: ShareEvent; className?: string }) {
  const t = useTranslations("eventDashboard");
  const { copied, copyLink } = useInviteShare(event);
  return (
    <button
      type="button"
      onClick={copyLink}
      aria-label={`${t("copyLink")}: ${event.displayUrl}`}
      className={cn(
        "group flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border bg-muted/50 ps-3.5 pe-1 text-start font-medium text-sm outline-none press hover:border-brand-200 hover:bg-brand-50/60 focus-visible:ring-3 focus-visible:ring-ring/40 sm:h-10",
        className,
      )}
    >
      <span className="truncate text-muted-foreground" aria-hidden="true">
        {event.displayUrl}
      </span>
      <span
        className="relative flex h-9 shrink-0 items-center gap-1.5 overflow-hidden rounded-lg bg-card px-3 font-semibold text-foreground shadow-xs sm:h-8"
        aria-live="polite"
      >
        <CopyLinkLabel copied={copied} />
      </span>
    </button>
  );
}

/**
 * Sharing for a live event, right under its title: the link, WhatsApp, and a menu with the
 * QR code and the ready-made messages. Within the first screen on a phone, whatever is below.
 */
export function ShareRow({ event }: { event: ShareEvent }) {
  const t = useTranslations("eventDashboard");
  const copy = useCopy();
  const { whatsappUrl } = useInviteShare(event);
  const updateMessage = useUpdateMessage(event);
  const [qrOpen, setQrOpen] = useState(false);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <CopyLinkField event={event} className="sm:max-w-sm" />
      <div className="flex gap-2">
        <WhatsAppButton href={whatsappUrl} short className="flex-1 sm:flex-none" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label={t("moreShare")}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-56">
            <DropdownMenuItem onSelect={() => setQrOpen(true)}>
              <QrCode />
              {t("qrCode")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() =>
                copy(t("shareMessage", { title: event.title, when: event.when, url: event.url }))
              }
            >
              <Copy />
              {t("copyInviteMessage")}
            </DropdownMenuItem>
            {updateMessage ? (
              <DropdownMenuItem onSelect={() => copy(updateMessage)}>
                <Megaphone />
                {t("copyUpdateMessage")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onSelect={() => copy(t("nudgeMessage", { title: event.title, url: event.url }))}
            >
              <BellRing />
              {t("copyNudgeMessage")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("qrTitle")}</DialogTitle>
            <DialogDescription>{t("qrBody")}</DialogDescription>
          </DialogHeader>
          {/* biome-ignore lint/performance/noImgElement: the QR code is a small generated PNG */}
          <img
            src={`/${event.slug}/qr`}
            alt={t("qrAlt")}
            width={240}
            height={240}
            className="mx-auto size-60 rounded-xl bg-white"
          />
          <Button asChild variant="outline">
            <a href={`/${event.slug}/qr`} download={`${event.slug}-qr.png`}>
              <Download />
              {t("qrDownload")}
            </a>
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** After a notable edit on a live event: the message to paste in the group. */
export function UpdateMessageCard({ event }: { event: ShareEvent }) {
  const t = useTranslations("eventDashboard");
  const updateMessage = useUpdateMessage(event);
  if (event.state !== "live" || !updateMessage) return null;
  return (
    <PasteMessage
      title={t("updateMessageTitle")}
      body={t("updateMessageBody")}
      message={updateMessage}
      copyLabel={t("copyUpdateMessage")}
    />
  );
}

/** A ready-made message for the host's group, with copy and WhatsApp buttons. */
function PasteMessage({
  title,
  body,
  message,
  copyLabel,
  nested = false,
}: {
  title: string;
  body: string;
  message: string;
  copyLabel: string;
  /** Inside another card: a smaller box with a lower heading. */
  nested?: boolean;
}) {
  const t = useTranslations("eventDashboard");
  const copy = useCopy();
  const Heading = nested ? "h3" : "h2";
  return (
    <section
      className={cn(
        "flex flex-col gap-3 bg-brand-50 text-brand-950 ring-1 ring-brand-200 ring-inset",
        nested ? "rounded-2xl p-4" : "rounded-3xl p-5",
      )}
    >
      <Heading className="flex items-center gap-2 font-semibold text-sm">
        <Megaphone className="size-4 text-brand-700" aria-hidden="true" /> {title}
      </Heading>
      <p className="whitespace-pre-line break-words text-sm">{body}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="bg-card" onClick={() => copy(message)}>
          <Copy />
          {copyLabel}
        </Button>
        <Button asChild size="sm" variant="outline" className="bg-card">
          <a href={whatsappShareUrl(message)} target="_blank" rel="noopener noreferrer">
            <MessageCircle />
            {t("shareWhatsApp")}
          </a>
        </Button>
      </div>
    </section>
  );
}

/** The link still shows the invite, so it can still be copied; answers are off. */
function ClosedShareCard({ event }: { event: ShareEvent }) {
  const t = useTranslations("eventDashboard");
  const byHost = event.closedBy === "host";
  return (
    <Card title={t("closedTitle")} body={byHost ? t("closedByHost") : t("closedByDeadline")}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <CopyLinkField event={event} className="sm:max-w-sm" />
        {byHost ? (
          <ReopenRsvpsButton eventId={event.id} variant="outline" className="sm:h-10">
            <LockOpen />
            {t("reopenRsvps")}
          </ReopenRsvpsButton>
        ) : (
          <Button asChild variant="outline" className="sm:h-10">
            <Link href={`/dashboard/events/${event.id}/edit`} transitionTypes={NAV_FORWARD}>
              <Pencil />
              {t("changeDeadline")}
            </Link>
          </Button>
        )}
      </div>
    </Card>
  );
}

/** Only the "it's off" message to paste: nothing else about the link is useful now. */
function CancelledShareCard({ event }: { event: ShareEvent }) {
  const t = useTranslations("eventDashboard");
  const message = t("cancelShareMessage", {
    title: event.title,
    message: event.cancelMessage ? ` ${event.cancelMessage}` : "",
    url: event.url,
  });
  return (
    <Card title={t("cancelledTitle")} body={t("cancelledBody")}>
      <PasteMessage
        title={t("readyToPaste")}
        body={message}
        message={message}
        copyLabel={t("copyMessage")}
        nested
      />
    </Card>
  );
}

/** Nothing to share once it's over: start the next one, and keep the list before the purge. */
function EndedCard({ event }: { event: ShareEvent }) {
  const t = useTranslations("eventDashboard");
  return (
    <Card title={t("endedTitle")} body={t("endedBody")}>
      <DuplicateButton eventId={event.id} variant="outline" className="self-start">
        <CalendarCheck2 />
        {t("duplicateForNextTime")}
      </DuplicateButton>
      <div className="flex flex-col gap-3 rounded-2xl border p-4">
        <p className="text-pretty text-muted-foreground text-sm">
          {t("endedPurge", { days: LIMITS.guestDataRetentionDays })}
        </p>
        <Button asChild variant="outline" size="sm" className="self-start">
          <a href={`/api/events/${event.id}/export`} download>
            <Download />
            {t("exportCsv")}
          </a>
        </Button>
      </div>
    </Card>
  );
}
