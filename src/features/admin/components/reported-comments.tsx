"use client";

import { ExternalLink, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, outcomeOf } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useServerCall } from "@/lib/use-server-call";
import { deleteCommentAsAdminAction, restoreCommentAction } from "../actions";

export type ReportedCommentItem = {
  id: string;
  body: string;
  /** The guest's name, or the host's when they wrote it. */
  by: string;
  byHost: boolean;
  eventTitle: string;
  eventSlug: string;
  reportCount: number;
  hiddenSince: string;
};

type Dialog = { kind: "restore" | "delete"; item: ReportedCommentItem };

/** Comments hidden after reports. Shown as plain text: it is what strangers wrote. */
export function ReportedComments({ items }: { items: ReportedCommentItem[] }) {
  const t = useTranslations("admin");
  const call = useServerCall();
  // The item outlives `open`, so the words don't change while the dialog closes.
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [open, setOpen] = useState(false);

  if (items.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("commentsEmpty")}</p>;
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 rounded-3xl border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="break-words font-semibold">
                  {item.byHost ? t("commentByHost", { name: item.by }) : item.by}
                </p>
                <p className="break-words text-muted-foreground text-sm">
                  {t("commentOn", { event: item.eventTitle, date: item.hiddenSince })}
                </p>
              </div>
              <Badge variant="outline">{t("reportsCount", { count: item.reportCount })}</Badge>
            </div>
            <p className="whitespace-pre-wrap break-words rounded-xl bg-muted px-3 py-2 text-sm">
              {item.body}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/${item.eventSlug}`} target="_blank">
                  <ExternalLink />
                  {t("viewInvite")}
                </Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDialog({ kind: "restore", item });
                  setOpen(true);
                }}
              >
                <RotateCcw />
                {t("commentRestore")}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  setDialog({ kind: "delete", item });
                  setOpen(true);
                }}
              >
                <Trash2 />
                {t("commentDelete")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        variant={dialog?.kind === "restore" ? "default" : "destructive"}
        title={dialog?.kind === "restore" ? t("commentRestoreTitle") : t("commentDeleteTitle")}
        description={dialog?.kind === "restore" ? t("commentRestoreBody") : t("commentDeleteBody")}
        confirmLabel={dialog?.kind === "restore" ? t("commentRestore") : t("commentDelete")}
        onConfirm={async () => {
          if (!dialog) return { ok: true };
          const action =
            dialog.kind === "restore" ? restoreCommentAction : deleteCommentAsAdminAction;
          const result = await call(() => action(dialog.item.id));
          if (result.ok) {
            toast.success(dialog.kind === "restore" ? t("commentRestored") : t("commentDeleted"));
          }
          return outcomeOf(result);
        }}
      />
    </>
  );
}
