"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { LIMITS } from "@/config/limits";
import { useServerCall } from "@/lib/use-server-call";
import { updateSettingsAction } from "../actions";

type Mode = "instant" | "daily" | "off";

export function EmailAlertSettings({ initial }: { initial: Mode }) {
  const t = useTranslations("settings");
  const call = useServerCall();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState(initial);

  const save = (next: Mode) => {
    const before = mode;
    setMode(next);
    startTransition(async () => {
      const result = await call(() => updateSettingsAction({ emailAlerts: next }));
      if (result.ok) return void toast.success(t("saved"));
      // The choice on screen is always the one that is saved.
      setMode(before);
      toast.error(result.error.message);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium text-sm">{t("emailAlerts")}</p>
      <RadioGroup
        className="grid gap-2 sm:grid-cols-3"
        value={mode}
        disabled={pending}
        onValueChange={(value) => save(value as Mode)}
      >
        {(
          [
            ["instant", t("emailInstant")],
            ["daily", t("emailDaily")],
            ["off", t("emailOff")],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border bg-card px-3.5 py-2.5 text-sm press hover:border-input has-data-checked:border-brand-500 has-data-checked:bg-brand-50/60"
          >
            <RadioGroupItem value={value} />
            {label}
          </label>
        ))}
      </RadioGroup>
      <p className="text-muted-foreground text-xs">
        {t("emailInstantHint", { max: LIMITS.instantAlertEmailsPerHostPerDay })}
      </p>
    </div>
  );
}
