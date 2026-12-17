"use client";

import { create } from "zustand";
import { THEMES, type ThemeId } from "@/features/events/schema";

/**
 * The invite a visitor is trying out on the landing page. The box at the top, its poster, the
 * wall of looks and the live demo all show the same one. It lives in memory only; pressing
 * "Make this invite" saves it as a draft (features/events/event-draft.ts).
 */
type Maker = {
  title: string;
  /** The look the visitor picked; null while the page still shows them one after the other. */
  picked: ThemeId | null;
  /** The look on show until then. */
  showing: ThemeId;
  setTitle: (title: string) => void;
  pick: (theme: ThemeId) => void;
  /** Keeps the look on show: the visitor has started, so it mustn't change under them. */
  hold: () => void;
  showNext: () => void;
};

export const nextTheme = (theme: ThemeId): ThemeId =>
  THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? "confetti";

export const useMaker = create<Maker>((set) => ({
  title: "",
  picked: null,
  showing: "confetti",
  setTitle: (title) => set((state) => ({ title, picked: state.picked ?? state.showing })),
  pick: (theme) => set({ picked: theme }),
  hold: () => set((state) => ({ picked: state.picked ?? state.showing })),
  showNext: () => set((state) => ({ showing: nextTheme(state.showing) })),
}));

/** The look on the poster: the visitor's pick, or the one being shown. */
export const useShownTheme = () => useMaker((state) => state.picked ?? state.showing);
