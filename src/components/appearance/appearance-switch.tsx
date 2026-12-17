"use client";

import { type LucideIcon, Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { COLOR_MODES, type ColorMode, setColorMode } from "@/lib/color-mode";
import { cn } from "@/lib/utils";
import { useColorMode } from "./use-color-mode";

export const APPEARANCE_ICONS: Record<ColorMode, LucideIcon> = {
  device: Monitor,
  light: Sun,
  dark: Moon,
};

/** Device, light or dark, as one row of radio buttons. Needs the `common` messages. */
export function AppearanceSwitch({ className }: { className?: string }) {
  const t = useTranslations("common");
  const mode = useColorMode();
  const name = useId();
  return (
    <fieldset className={cn("inline-flex w-fit rounded-xl border border-input p-0.5", className)}>
      <legend className="sr-only">{t("appearance")}</legend>
      {COLOR_MODES.map((option) => {
        const Icon = APPEARANCE_ICONS[option];
        return (
          <label
            key={option}
            className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 font-semibold text-muted-foreground text-sm press hover:text-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:ring-3 has-focus-visible:ring-ring/50 sm:min-h-9"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={mode === option}
              onChange={() => setColorMode(option)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-lg outline-none"
            />
            <Icon className="size-4" aria-hidden="true" />
            {t(`appearance_${option}`)}
          </label>
        );
      })}
    </fieldset>
  );
}
