import { type ReactNode, ViewTransition } from "react";

/*
 * The class each navigation gets (see the view-transition CSS in globals.css). Links that go
 * deeper or back up carry a transition type (nav-direction.ts) and slide that way; anything
 * else that swaps the page, like the header links or the browser's Back button, fades and rises.
 */
const ENTER = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-enter" };
const EXIT = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-exit" };

/**
 * The animation between dashboard pages, using React's <ViewTransition>. Browsers without the
 * View Transitions API just swap pages, and reduced motion turns it off.
 * Use it in page.tsx, not layouts: layouts persist, so they never enter or exit.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={ENTER} exit={EXIT} default="none">
      {children}
    </ViewTransition>
  );
}
