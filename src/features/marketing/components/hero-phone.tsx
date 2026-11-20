"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { THEMES, type ThemeId } from "@/features/events/schema";
import { cn } from "@/lib/utils";
import { THEME_TOKENS } from "@/themes";
import { InviteMini } from "@/themes/invite-mini";

const CYCLE_MS = 3600;

const stepClass =
  "flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40";

function Dot({ theme, active }: { theme: ThemeId; active: boolean }) {
  return (
    <span
      className={cn(
        "block rounded-full transition-all duration-300",
        active ? "h-2.5 w-6" : "size-2.5 opacity-50 group-hover:opacity-80",
      )}
      style={{ background: THEME_TOKENS[theme].accent }}
    />
  );
}

/** The landing hero: a phone cycling through the invite themes. */
export function HeroPhone() {
  const t = useTranslations();
  // The theme on screen, and the one fading out (kept mounted until the next change).
  const [view, setView] = useState<{ active: number; previous: number | null }>({
    active: 0,
    previous: null,
  });
  const { active, previous } = view;
  // After the first change, a theme that wasn't mounted yet fades in (@starting-style).
  const [changed, setChanged] = useState(false);
  const [paused, setPaused] = useState(false);

  const goTo = (index: number) => {
    const target = (index + THEMES.length) % THEMES.length;
    setView((current) =>
      target === current.active ? current : { active: target, previous: current.active },
    );
    setChanged(true);
  };

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setView((current) => ({
        active: (current.active + 1) % THEMES.length,
        previous: current.active,
      }));
      setChanged(true);
    }, CYCLE_MS);
    return () => clearInterval(timer);
  }, [paused]);

  // Choosing a theme by hand stops the cycling, so it doesn't move on under the visitor.
  const show = (index: number) => {
    goTo(index);
    setPaused(true);
  };

  // Only three of the ten are mounted: the one on screen, the one fading out, and the next
  // one (hidden), so its display font has loaded by the time it shows. Rendering all ten
  // downloaded every theme font with the page.
  const next = (active + 1) % THEMES.length;
  const mounted = new Set([active, next, ...(previous === null ? [] : [previous])]);

  return (
    <div className="relative mx-auto flex w-full max-w-[22rem] flex-col items-center gap-5">
      <div className="absolute inset-x-0 top-10 -z-10 mx-auto aspect-square w-[130%] -translate-x-[11%] rounded-full bg-[radial-gradient(circle,oklch(0.68_0.14_264/0.32),transparent_68%)] rtl:translate-x-[11%]" />

      <div
        className="relative aspect-[9/18.5] w-[16.5rem] rounded-[3rem] bg-[#0b0d17] p-2.5 shadow-xl ring-1 ring-black/10 sm:w-[18rem]"
        aria-hidden="true"
      >
        <div className="relative size-full overflow-hidden rounded-[2.45rem] [clip-path:inset(0_round_2.45rem)]">
          {THEMES.map((theme, index) =>
            mounted.has(index) ? (
              <InviteMini
                key={theme}
                theme={theme}
                detailed
                className={cn(
                  "absolute inset-0 size-full transition-[opacity,transform] duration-700 ease-(--ease-out-soft)",
                  index === active
                    ? // On top while it fades in over the one leaving. A theme picked by hand
                      // wasn't mounted yet: it starts from transparent (but never on first load,
                      // where the phone must paint at once).
                      cn(
                        "z-10 scale-100 opacity-100",
                        changed && "starting:scale-[1.03] starting:opacity-0",
                      )
                    : "scale-[1.03] opacity-0",
                )}
              />
            ) : null,
          )}
          <span className="absolute top-2.5 left-1/2 h-6 w-24 -translate-x-1/2 rounded-full bg-[#0b0d17]" />
        </div>
      </div>

      <div
        className="animate-float absolute top-[11%] -start-4 flex items-center gap-2.5 rounded-2xl border bg-card/95 py-2.5 ps-2.5 pe-4 shadow-lg sm:-start-14"
        aria-hidden="true"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-success-soft font-bold text-sm text-success-ink">
          O
        </span>
        <span className="flex flex-col">
          <span className="flex items-center gap-1 font-semibold text-sm">
            {t("landing.heroToastGoing")}
            <Check className="size-3.5 text-success" strokeWidth={3} />
          </span>
          <span className="text-muted-foreground text-xs">{t("landing.heroToastWhen")}</span>
        </span>
      </div>

      <div
        className="animate-float-delayed absolute -end-3 bottom-[26%] flex items-center gap-2 rounded-full border bg-card/95 py-2 ps-2 pe-4 shadow-lg sm:-end-12"
        aria-hidden="true"
      >
        <span className="flex -space-x-2 rtl:space-x-reverse">
          {["#ffe1ea", "#dff4ff", "#fff1c9"].map((color, index) => (
            <span
              key={color}
              className="flex size-7 items-center justify-center rounded-full font-bold text-[0.6875rem] text-foreground/80 ring-2 ring-card"
              style={{ background: color }}
            >
              {["M", "J", "R"][index]}
            </span>
          ))}
        </span>
        <span className="flex items-center gap-1.5 font-semibold text-sm">
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-success-ink">
            {/* The same numbers as the invite in the phone ("18 people going"). */}
            18 {t("rsvp.going")}
          </span>
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-warning-ink">
            3 {t("rsvp.maybe")}
          </span>
        </span>
      </div>

      {/*
        Ten dots can't each be a 44 px target on a 360 px phone. So on phones the dots only
        show where you are, and Previous/Next do the moving; from sm up each dot is a button.
      */}
      <div className="flex w-full items-center justify-center gap-1 sm:hidden">
        <button
          type="button"
          aria-label={t("landing.heroPreviousTheme")}
          onClick={() => show(active - 1)}
          className={stepClass}
        >
          <ChevronLeft className="size-5 rtl:rotate-180" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-2" aria-hidden="true">
          {THEMES.map((theme, index) => (
            <Dot key={theme} theme={theme} active={index === active} />
          ))}
        </div>
        <button
          type="button"
          aria-label={t("landing.heroNextTheme")}
          onClick={() => show(active + 1)}
          className={stepClass}
        >
          <ChevronRight className="size-5 rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>
      <div className="hidden w-full items-center justify-center gap-1 sm:flex">
        {THEMES.map((theme, index) => (
          <button
            key={theme}
            type="button"
            aria-label={t("landing.heroShowTheme", { name: t(`themes.${theme}.name`) })}
            aria-pressed={index === active}
            onClick={() => show(index)}
            className="group flex h-9 min-w-0 max-w-9 flex-1 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <Dot theme={theme} active={index === active} />
          </button>
        ))}
      </div>
    </div>
  );
}
