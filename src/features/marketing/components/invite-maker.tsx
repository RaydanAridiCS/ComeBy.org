"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FIELD_LIMITS } from "@/config/limits";
import { saveEventDraft } from "@/features/events/event-draft";
import { THEMES } from "@/features/events/schema";
import { THEME_LIST } from "@/themes";
import { InviteMini } from "@/themes/invite-mini";
import { nextTheme, useMaker, useShownTheme } from "../maker-store";

/** Where a poster on the wall sends the visitor. */
export const MAKER_ID = "make";
export const lookInputId = (theme: string) => `look-${theme}`;

const SHOW_MS = 3600;

/**
 * The box at the top of the landing page: name your event, pick a look. The fields have no
 * `name` (the radios need one to be a group), so even without JavaScript nothing typed here is
 * sent: the form just opens sign-up.
 */
export function InviteMaker() {
  const t = useTranslations();
  const router = useRouter();
  const title = useMaker((state) => state.title);
  const setTitle = useMaker((state) => state.setTitle);
  const pick = useMaker((state) => state.pick);
  const hold = useMaker((state) => state.hold);
  const shown = useShownTheme();

  return (
    <form
      id={MAKER_ID}
      action="/signup"
      className="flex w-full max-w-xl scroll-mt-24 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        saveEventDraft({ title: title.trim(), theme: shown });
        router.push("/signup");
      }}
    >
      <div className="flex flex-col gap-2.5">
        <label htmlFor="maker-title" className="font-semibold text-lg">
          {t("landing.makerLabel")}
        </label>
        <input
          id="maker-title"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={FIELD_LIMITS.titleMaxLength}
          value={title}
          onFocus={hold}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t(`themes.${shown}.sampleTitle`)}
          className="h-16 w-full rounded-xl border-0 bg-card px-5 font-bold font-heading text-2xl text-foreground tracking-[-0.02em] outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-white/60"
        />
      </div>
      <fieldset className="min-w-0">
        <legend className="sr-only">{t("themes.pickerLabel")}</legend>
        <p className="mb-2.5 truncate" aria-hidden="true">
          <span className="font-semibold">{t(`themes.${shown}.name`)}</span>
          <span className="ms-2 text-block-muted">{t(`themes.${shown}.tagline`)}</span>
        </p>
        <div className="grid grid-cols-5 gap-2.5 sm:grid-cols-10 sm:gap-2">
          {THEME_LIST.map((theme) => (
            <label key={theme.id} className="relative cursor-pointer">
              <input
                id={lookInputId(theme.id)}
                type="radio"
                name="look"
                value={theme.id}
                checked={shown === theme.id}
                onChange={() => pick(theme.id)}
                onClick={() => pick(theme.id)}
                aria-label={t(`themes.${theme.id}.name`)}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span
                className="press pointer-events-none flex h-11 items-center justify-center rounded-lg outline-2 outline-transparent outline-offset-3 peer-checked:outline-white peer-focus-visible:ring-4 peer-focus-visible:ring-white/60"
                style={{ background: theme.backgroundSolid }}
              >
                <span className="size-4 rounded-full" style={{ background: theme.accent }} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <Button type="submit" size="lg" variant="onBlock" className="shrink-0">
          {t("landing.makerSubmit")}
          <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
        </Button>
        <p className="text-block-muted text-sm leading-snug">{t("landing.makerNote")}</p>
      </div>
    </form>
  );
}

/**
 * The visitor's invite as a poster, with the next look behind it. Until they type or pick
 * something it shows the looks one after the other, once round, and then rests.
 */
export function MakerPoster() {
  const title = useMaker((state) => state.title);
  const picked = useMaker((state) => state.picked);
  const showNext = useMaker((state) => state.showNext);
  const shown = useShownTheme();
  const behind = nextTheme(shown);
  const turns = useRef(0);

  useEffect(() => {
    if (picked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      turns.current += 1;
      showNext();
      if (turns.current >= THEMES.length) clearInterval(timer);
    }, SHOW_MS);
    return () => clearInterval(timer);
  }, [picked, showNext]);

  return (
    <div className="relative mx-auto w-[min(100%,21rem)] lg:w-full" aria-hidden="true">
      <InviteMini
        key={`behind-${behind}`}
        theme={behind}
        detailed
        className="absolute! inset-0 translate-x-[9%] translate-y-[3%] rotate-[7deg] rounded-2xl"
      />
      {/* Moves in without fading: it is one of the largest things on the first screen. */}
      <div key={shown} className="animate-settle">
        <InviteMini
          theme={shown}
          title={title.trim()}
          detailed
          className="aspect-[9/15] w-full -rotate-2 rounded-2xl"
        />
      </div>
    </div>
  );
}
