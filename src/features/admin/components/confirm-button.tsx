"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { ConfirmDialog, outcomeOf } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/result";
import { useServerCall } from "@/lib/use-server-call";

/** A button for one admin action that asks first, then says it is done. */
export function ConfirmButton({
  label,
  icon,
  title,
  body,
  done,
  action,
  destructive = false,
  goTo,
}: {
  label: string;
  icon: ReactNode;
  title: string;
  body: string;
  /** What the message says once it worked. */
  done: string;
  action: () => Promise<ActionResult>;
  destructive?: boolean;
  /** Where to go afterwards, when the page is about something that is gone. */
  goTo?: "/admin/events" | "/admin/hosts";
}) {
  const call = useServerCall();
  const router = useRouter();
  const variant = destructive ? "destructive" : "outline";
  return (
    <ConfirmDialog
      trigger={
        <Button variant={variant} size="sm">
          {icon}
          {label}
        </Button>
      }
      title={title}
      description={body}
      confirmLabel={label}
      variant={destructive ? "destructive" : "default"}
      onConfirm={async () => {
        const result = await call(action);
        if (result.ok) {
          toast.success(done);
          if (goTo) router.replace(goTo);
        }
        return outcomeOf(result);
      }}
    />
  );
}
