"use client";

import { useEffect } from "react";

/** The CSS entrances in globals.css (animate-rise, animate-settle, animate-pop). */
const ENTRANCES = new Set(["rise", "settle", "pop"]);

/**
 * Lets each entrance animation in the host area play once per element. Next.js keeps recent
 * pages alive, hidden, and shows them again on the next visit, and a CSS animation restarts
 * whenever its element is shown again: the event list's cards would rise in a second time.
 * Once an entrance has finished, the element is marked `data-entered`, which turns its
 * animation off (globals.css). React leaves the attribute alone because it never sets it; an
 * element React creates anew (a new row, a newly opened field) still animates in.
 */
export function EntranceMemory() {
  useEffect(() => {
    const mark = (event: AnimationEvent) => {
      if (ENTRANCES.has(event.animationName) && event.target instanceof Element) {
        event.target.setAttribute("data-entered", "");
      }
    };
    document.addEventListener("animationend", mark);
    return () => document.removeEventListener("animationend", mark);
  }, []);
  return null;
}
