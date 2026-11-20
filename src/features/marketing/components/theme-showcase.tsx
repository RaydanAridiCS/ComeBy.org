"use client";

import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useTilt } from "@/components/motion/use-tilt";
import { THEME_LIST } from "@/themes";
import { InviteMini } from "@/themes/invite-mini";

/**
 * The landing page's themes gallery: large mini invites with a hover tilt. The ten mini
 * invites (their art, their fonts) are drawn only once the gallery comes near the screen;
 * before that each is a plain card in its theme's colour, with its name and tagline. That
 * keeps the first view of the page light: drawing them up front made it about a third bigger.
 */
export function ThemeShowcase() {
  const t = useTranslations("themes");
  const tilt = useTilt();
  const listRef = useRef<HTMLUListElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const list = listRef.current;
    if (!list || near) return;
    if (!("IntersectionObserver" in window)) return setNear(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(list);
    return () => observer.disconnect();
  }, [near]);

  return (
    // On phones the list scrolls sideways, so it must be reachable by keyboard (WCAG 2.1.1).
    <ul
      ref={listRef}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard-focusable
      tabIndex={0}
      aria-label={t("showcaseLabel")}
      className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pt-2 pb-6 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-5"
    >
      {THEME_LIST.map((theme, index) => (
        <li
          key={theme.id}
          className="w-[62%] shrink-0 animate-rise snap-center sm:w-auto"
          style={{ "--i": index } as CSSProperties}
        >
          <figure className="tilt flex flex-col gap-3" {...tilt}>
            {near ? (
              <InviteMini
                theme={theme.id}
                className="aspect-[3/4] w-full rounded-3xl shadow-lg ring-1 ring-black/5"
              />
            ) : (
              // Same size and colour, so nothing moves when the invite is drawn in.
              <div
                className="aspect-[3/4] w-full rounded-3xl shadow-lg ring-1 ring-black/5"
                style={{ background: theme.background }}
                aria-hidden="true"
              />
            )}
            <figcaption className="flex flex-col px-1">
              <span className="font-heading font-bold text-lg tracking-[-0.02em]">
                {t(`${theme.id}.name`)}
              </span>
              <span className="text-muted-foreground text-sm">{t(`${theme.id}.tagline`)}</span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}

/** Said under the row on phones, where it scrolls sideways and the cards run off the edge. */
export function ThemeShowcaseHint() {
  const t = useTranslations("themes");
  return (
    <p className="-mt-8 text-center text-muted-foreground text-sm sm:hidden" aria-hidden="true">
      {t("showcaseSwipe")} →
    </p>
  );
}
