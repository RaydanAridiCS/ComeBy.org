"use client";

import { useTranslations } from "next-intl";
import { type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const SETTINGS_SECTIONS = [
  "profile",
  "password",
  "sessions",
  "notifications",
  "app",
  "plan",
  "data",
  "delete",
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Jump links for the settings page: a sticky list beside the sections on wide screens, a sticky
 * row of chips under the header on phones. The section on screen is marked as current. Choosing
 * one scrolls to it and moves focus to its heading, so a screen reader carries on from there.
 */
export function SettingsNav() {
  const t = useTranslations("settings");
  const [current, setCurrent] = useState<SettingsSection>(SETTINGS_SECTIONS[0]);
  const row = useRef<HTMLUListElement>(null);
  // While a jump scrolls past other sections, keep the one that was chosen.
  const jumping = useRef<number | null>(null);

  const update = useCallback(() => {
    if (jumping.current !== null) return;
    const sections = SETTINGS_SECTIONS.map((id) => document.getElementById(id)).filter(
      (element): element is HTMLElement => element !== null,
    );
    const [first] = sections;
    if (!first) return;
    // A section is current once its top passes under the sticky bars (its scroll margin).
    const line = Number.parseFloat(getComputedStyle(first).scrollMarginTop) + 8;
    // The last sections can be too short to reach the line: at the very bottom, it's the last.
    // Only once scrolled, though: while the page streams in it can briefly be shorter than
    // the window.
    const atBottom =
      window.scrollY > 0 &&
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const passed = sections.filter((section) => section.getBoundingClientRect().top <= line);
    const section = atBottom ? sections.at(-1) : (passed.at(-1) ?? first);
    if (section) setCurrent(section.id as SettingsSection);
  }, []);

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    // The sections stream in after the nav, and the page settles in steps: look again
    // whenever its height changes, so a passing in-between state doesn't stick.
    const resize = new ResizeObserver(onScroll);
    resize.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      resize.disconnect();
    };
  }, [update]);

  // On phones, keep the current chip in view inside the row (without scrolling the page).
  useEffect(() => {
    const list = row.current;
    const chip = list?.querySelector<HTMLElement>(`[data-section="${current}"]`);
    if (!list || !chip || list.scrollWidth <= list.clientWidth) return;
    const start = chip.offsetLeft - list.offsetLeft;
    if (start < list.scrollLeft || start + chip.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: start - 16, behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }, [current]);

  const jump = (event: MouseEvent<HTMLAnchorElement>, id: SettingsSection) => {
    const section = document.getElementById(id);
    if (!section) return;
    event.preventDefault();
    setCurrent(id);
    if (jumping.current !== null) window.clearTimeout(jumping.current);
    const release = () => {
      if (jumping.current !== null) window.clearTimeout(jumping.current);
      jumping.current = null;
      window.removeEventListener("scrollend", release);
      update();
    };
    jumping.current = window.setTimeout(release, 1000);
    window.addEventListener("scrollend", release, { once: true });
    section.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    section.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    window.history.replaceState(window.history.state, "", `#${id}`);
  };

  return (
    <nav
      aria-label={t("sectionsLabel")}
      className="sticky top-[calc(4.75rem+var(--safe-top))] z-30 lg:top-[calc(6rem+var(--safe-top))] lg:row-span-2 lg:self-start"
    >
      <ul
        ref={row}
        className="flex gap-1 overflow-x-auto rounded-2xl border border-border/70 bg-background p-1 shadow-sm [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
      >
        {SETTINGS_SECTIONS.map((id) => {
          const active = id === current;
          return (
            <li key={id} className="shrink-0">
              <a
                href={`#${id}`}
                data-section={id}
                onClick={(event) => jump(event, id)}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "flex h-11 items-center whitespace-nowrap rounded-xl px-3.5 font-medium text-sm outline-none press focus-visible:ring-3 focus-visible:ring-ring/40 lg:h-10 lg:px-3",
                  active
                    ? "bg-brand-50 text-brand-800"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t(`nav.${id}`)}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
