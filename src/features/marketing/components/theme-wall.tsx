"use client";

import { useTranslations } from "next-intl";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import type { ThemeId } from "@/features/events/schema";
import { cn } from "@/lib/utils";
import { THEME_TOKENS } from "@/themes";
import { InviteMini } from "@/themes/invite-mini";
import { useMaker } from "../maker-store";
import { lookInputId, MAKER_ID } from "./invite-maker";

/** Column by column, two rows high. The first of each half is four times the size. */
const WALL: { theme: ThemeId; big?: true }[] = [
  { theme: "wild", big: true },
  { theme: "confetti" },
  { theme: "cyber" },
  { theme: "clean" },
  { theme: "oasis" },
  { theme: "midnight", big: true },
  { theme: "bloom" },
  { theme: "matcha" },
  { theme: "sunset" },
  { theme: "aura" },
];

/**
 * All ten looks as posters, edge to edge, showing the visitor's own event name once they have
 * typed one. The invites (their art, their fonts) are drawn only when the wall comes near the
 * screen; before that each is a plain area in its colour, the same size, so nothing moves.
 * Narrow screens scroll it sideways.
 */
export function ThemeWall() {
  const t = useTranslations();
  const title = useDeferredValue(useMaker((state) => state.title).trim());
  const pick = useMaker((state) => state.pick);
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

  function tryOn(theme: ThemeId) {
    pick(theme);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(MAKER_ID)
      ?.scrollIntoView({ behavior: still ? "instant" : "smooth", block: "center" });
    // The look, not the text field: focusing that would open the phone's keyboard.
    document.getElementById(lookInputId(theme))?.focus({ preventScroll: true });
  }

  return (
    <ul
      ref={listRef}
      aria-label={t("themes.showcaseLabel")}
      className="grid auto-cols-[max(9.5rem,12.5%)] grid-flow-col grid-rows-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
    >
      {WALL.map(({ theme, big }) => (
        <li
          key={theme}
          className={cn("group relative aspect-[3/4]", big && "col-span-2 row-span-2")}
        >
          {near ? (
            <InviteMini theme={theme} title={title} className="size-full" />
          ) : (
            <div
              className="size-full"
              style={{ background: THEME_TOKENS[theme].backgroundSolid }}
              aria-hidden="true"
            />
          )}
          <button
            type="button"
            onClick={() => tryOn(theme)}
            aria-label={t("landing.wallTry", { name: t(`themes.${theme}.name`) })}
            className="absolute inset-0 flex cursor-pointer items-end outline-none focus-visible:ring-4 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="bg-foreground px-2.5 py-1 font-semibold text-background text-sm transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              {t(`themes.${theme}.name`)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
