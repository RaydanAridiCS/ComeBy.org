"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { createStore, type StoreApi, useStore } from "zustand";
import { THEMES, type ThemeId } from "@/features/events/schema";

/**
 * The invite a visitor is trying out on a public page. The box at the top, its poster, the wall
 * of looks and the live demo all show the same one. It lives in memory only; pressing "Make
 * this invite" saves it as a draft (features/events/event-draft.ts).
 */
type Maker = {
  /** The looks shown one after the other until the visitor starts; they can pick any. */
  looks: readonly ThemeId[];
  /** The name on the poster while the box is empty; null for the look's own example. */
  sample: string | null;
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

export const nextTheme = (theme: ThemeId, looks: readonly ThemeId[]): ThemeId =>
  looks[(looks.indexOf(theme) + 1) % looks.length] ?? "confetti";

const createMaker = (looks: readonly ThemeId[], sample: string | null) =>
  createStore<Maker>()((set) => ({
    looks,
    sample,
    title: "",
    picked: null,
    showing: looks[0] ?? "confetti",
    setTitle: (title) => set((state) => ({ title, picked: state.picked ?? state.showing })),
    pick: (theme) => set({ picked: theme }),
    hold: () => set((state) => ({ picked: state.picked ?? state.showing })),
    showNext: () => set((state) => ({ showing: nextTheme(state.showing, state.looks) })),
  }));

const MakerContext = createContext<StoreApi<Maker> | null>(null);

/** Around everything on a page that shows the visitor's invite. */
export function MakerProvider({
  looks = THEMES,
  sample = null,
  children,
}: {
  looks?: readonly ThemeId[];
  sample?: string | null;
  children: ReactNode;
}) {
  const [store] = useState(() => createMaker(looks, sample));
  return <MakerContext value={store}>{children}</MakerContext>;
}

export function useMaker<T>(selector: (state: Maker) => T): T {
  const store = useContext(MakerContext);
  if (!store) throw new Error("useMaker needs a MakerProvider around it");
  return useStore(store, selector);
}

/** The look on the poster: the visitor's pick, or the one being shown. */
export const useShownTheme = () => useMaker((state) => state.picked ?? state.showing);
