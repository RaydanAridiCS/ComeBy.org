"use client";

import { Ban, ExternalLink, EyeOff, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, outcomeOf } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useServerCall } from "@/lib/use-server-call";
import { deleteEventAsAdminAction, restoreEventAction, suspendHostAction } from "../actions";

/** What the page passes down: plain values only, so it can cross the server/client boundary. */
export type QueueItem = {
  id: string;
  slug: string;
  title: string;
  status: "active" | "cancelled";
  hostName: string;
  hostEmail: string;
  reportCount: number;
  hidden: boolean;
  hostSuspended: boolean;
  /** Operators can't be suspended, so their events don't offer it. */
  canSuspendHost: boolean;
  /** Reason key (e.g. `spam`) and how many reports gave it. */
  reasons: { reason: "spam" | "scam" | "inappropriate" | "other"; count: number }[];
  recentDetails: string[];
};

const REASON_LABEL = {
  spam: "reasonSpam",
  scam: "reasonScam",
  inappropriate: "reasonInappropriate",
  other: "reasonOther",
} as const;

type Kind = "restore" | "delete" | "suspend";
type Choice = { kind: Kind; item: QueueItem };

const ACTIONS = {
  restore: restoreEventAction,
  delete: deleteEventAsAdminAction,
  suspend: suspendHostAction,
} as const;

const DONE = { restore: "restored", delete: "deleted", suspend: "suspended" } as const;

export function ModerationQueue({ items }: { items: QueueItem[] }) {
  const t = useTranslations("admin");
  const call = useServerCall();
  const tReport = useTranslations("report");
  // The choice outlives `open`, so the words don't change while the dialog closes.
  const [dialog, setDialog] = useState<Choice | null>(null);
  const [open, setOpen] = useState(false);
  const ask = (kind: Kind, item: QueueItem) => {
    setDialog({ kind, item });
    setOpen(true);
  };

  const words = (choice: Choice | null) => {
    if (!choice) return { title: "", description: "", confirmLabel: "" };
    const { kind, item } = choice;
    if (kind === "suspend") {
      return {
        title: t("suspendTitle", { name: item.hostName }),
        description: t("suspendBody", { email: item.hostEmail }),
        confirmLabel: t("suspend"),
      };
    }
    const body = kind === "delete" ? t("deleteBody") : t("restoreBody");
    return {
      title: kind === "delete" ? t("deleteTitle") : t("restoreTitle"),
      description: `${item.title}. ${body}`,
      confirmLabel: t(kind),
    };
  };

  if (items.length === 0) {
    return (
      <p className="rounded-3xl border bg-card p-6 text-muted-foreground">{t("queueEmpty")}</p>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 rounded-3xl border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="heading truncate text-lg">{item.title}</h3>
                <p className="text-muted-foreground text-sm">
                  {t("host", { name: item.hostName, email: item.hostEmail })}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {item.hidden ? (
                  <Badge variant="destructive">
                    <EyeOff aria-hidden="true" />
                    {t("hidden")}
                  </Badge>
                ) : item.hostSuspended ? null : (
                  <Badge variant="secondary">{t("visible")}</Badge>
                )}
                {item.hostSuspended ? (
                  <Badge variant="destructive">
                    <Ban aria-hidden="true" />
                    {t("hostSuspended")}
                  </Badge>
                ) : null}
                {item.status === "cancelled" ? (
                  <Badge variant="outline">{t("cancelled")}</Badge>
                ) : null}
                <Badge variant="outline">{t("reportsCount", { count: item.reportCount })}</Badge>
              </div>
            </div>

            {item.reasons.length > 0 ? (
              <p className="text-sm">
                {item.reasons
                  .map(({ reason, count }) => `${tReport(REASON_LABEL[reason])} (${count})`)
                  .join(" · ")}
              </p>
            ) : null}
            {item.recentDetails.length > 0 ? (
              <ul className="flex flex-col gap-1.5">
                {item.recentDetails.map((details) => (
                  <li
                    key={details}
                    className="whitespace-pre-wrap break-words rounded-xl bg-muted px-3 py-2 text-sm"
                  >
                    {details}
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/${item.slug}`} target="_blank">
                  <ExternalLink />
                  {t("viewInvite")}
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={() => ask("restore", item)}>
                <RotateCcw />
                {t("restore")}
              </Button>
              <Button variant="destructive" size="sm" onClick={() => ask("delete", item)}>
                <Trash2 />
                {t("delete")}
              </Button>
              {item.canSuspendHost && !item.hostSuspended ? (
                <Button variant="destructive" size="sm" onClick={() => ask("suspend", item)}>
                  <Ban />
                  {t("suspend")}
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        variant={dialog?.kind === "restore" ? "default" : "destructive"}
        {...words(dialog)}
        onConfirm={async () => {
          if (!dialog) return { ok: true };
          const result = await call(() => ACTIONS[dialog.kind](dialog.item.id));
          if (result.ok) toast.success(t(DONE[dialog.kind]));
          return outcomeOf(result);
        }}
      />
    </>
  );
}
