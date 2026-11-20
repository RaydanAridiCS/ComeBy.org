"use client";

import { Check, Copy, MessageCircle } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { whatsappShareUrl } from "@/lib/share";
import { cn } from "@/lib/utils";
import type { DashboardData } from "../dto";

/**
 * The pieces every "share this invite" surface is built from: the share card on the
 * event page and the "your invite is ready" panel shown right after creating.
 */

/** Copy-link state and the ready-made WhatsApp message for an event. */
export function useInviteShare(event: Pick<DashboardData["event"], "title" | "when" | "url">) {
  const t = useTranslations("eventDashboard");
  const tCommon = useTranslations("common");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(event.url);
      setCopied(true);
    } catch {
      toast.error(tCommon("somethingWentWrong"));
    }
  }

  const inviteMessage = t("shareMessage", { title: event.title, when: event.when, url: event.url });
  return { copied, copyLink, whatsappUrl: whatsappShareUrl(inviteMessage) };
}

const CHANGE_KEYS = ["time", "location", "title", "details"] as const;
type ChangeKey = (typeof CHANGE_KEYS)[number];

/**
 * After a notable edit, a message the host can paste in their group ("📢 Update for …").
 * Null when nothing worth telling has changed.
 */
export function useUpdateMessage(
  event: Pick<DashboardData["event"], "title" | "when" | "url" | "lastNotableUpdateSummary">,
): string | null {
  const t = useTranslations("eventDashboard");
  const tChanges = useTranslations("changes");
  const changes = (event.lastNotableUpdateSummary ?? "")
    .split(",")
    .filter((change): change is ChangeKey => CHANGE_KEYS.includes(change as ChangeKey))
    .map((change) => tChanges(change));
  if (changes.length === 0) return null;
  return t("updateMessage", {
    title: event.title,
    summary: `${changes.join(", ")} → ${event.when}`,
    url: event.url,
  });
}

/** "Copy link" that flips to "Copied" for a moment. Put it inside the button that copies. */
export function CopyLinkLabel({ copied }: { copied: boolean }) {
  const t = useTranslations("eventDashboard");
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {copied ? (
        <m.span
          key="copied"
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -14, opacity: 0 }}
          className="flex items-center gap-1.5 text-success-ink"
        >
          <Check className="size-4" strokeWidth={3} aria-hidden="true" />
          {t("copied")}
        </m.span>
      ) : (
        <m.span
          key="copy"
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -14, opacity: 0 }}
          className="flex items-center gap-1.5"
        >
          <Copy className="size-4" aria-hidden="true" />
          {t("copyLink")}
        </m.span>
      )}
    </AnimatePresence>
  );
}

/** The green "Share on WhatsApp" button. Opens WhatsApp with the message ready to send. */
export function WhatsAppButton({
  href,
  short = false,
  className,
  ...props
}: {
  href: string;
  /** Just "WhatsApp", for a row of buttons where the icon and the row already say "share". */
  short?: boolean;
} & Omit<ComponentProps<typeof Button>, "asChild" | "children">) {
  const t = useTranslations("eventDashboard");
  return (
    <Button
      asChild
      className={cn(
        // WhatsApp's green, darkened until white text on it reaches 4.5:1 (this is 4.7:1).
        "bg-[#12853f] text-white shadow-[0_6px_16px_-6px_#12853f] hover:bg-[#0f7039]",
        className,
      )}
      {...props}
    >
      <a href={href} target="_blank" rel="noopener noreferrer">
        <MessageCircle />
        {short ? t("whatsApp") : t("shareWhatsApp")}
      </a>
    </Button>
  );
}
