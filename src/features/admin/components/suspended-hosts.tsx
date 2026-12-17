"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, outcomeOf } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useServerCall } from "@/lib/use-server-call";
import { liftSuspensionAction } from "../actions";

export type SuspendedHostItem = { id: string; name: string; email: string; since: string };

/** Everyone who is suspended right now, with the way back in. */
export function SuspendedHosts({ hosts }: { hosts: SuspendedHostItem[] }) {
  const t = useTranslations("admin");
  const call = useServerCall();
  // The host outlives `open`, so the words don't change while the dialog closes.
  const [host, setHost] = useState<SuspendedHostItem | null>(null);
  const [open, setOpen] = useState(false);

  if (hosts.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("suspendedEmpty")}</p>;
  }

  return (
    <>
      <ul className="flex flex-col divide-y rounded-3xl border bg-card">
        {hosts.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="break-words font-semibold">{item.name}</p>
              <p className="break-all text-muted-foreground text-sm">{item.email}</p>
              <p className="text-muted-foreground text-sm">
                {t("suspendedSince", { date: item.since })}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setHost(item);
                setOpen(true);
              }}
            >
              {t("lift")}
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("liftTitle", { name: host?.name ?? "" })}
        description={t("liftBody", { email: host?.email ?? "" })}
        confirmLabel={t("lift")}
        onConfirm={async () => {
          if (!host) return { ok: true };
          const result = await call(() => liftSuspensionAction(host.id));
          if (result.ok) toast.success(t("lifted"));
          return outcomeOf(result);
        }}
      />
    </>
  );
}
