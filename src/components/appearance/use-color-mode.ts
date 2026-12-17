"use client";

import { useSyncExternalStore } from "react";
import { type ColorMode, onColorModeChange, storedColorMode } from "@/lib/color-mode";

/** The person's choice, or null until the browser has told us (nothing is selected on the server). */
export function useColorMode(): ColorMode | null {
  return useSyncExternalStore(onColorModeChange, storedColorMode, () => null);
}

/** Whether the page is dark right now. */
export function useIsDark(): boolean {
  return useSyncExternalStore(
    onColorModeChange,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
}
