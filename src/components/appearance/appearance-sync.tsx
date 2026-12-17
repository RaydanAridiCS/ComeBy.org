"use client";

import { useEffect } from "react";
import { applyColorMode, onColorModeChange } from "@/lib/color-mode";

/** Keeps an open page in step with the device setting and with a choice made in another tab. */
export function AppearanceSync() {
  useEffect(() => {
    applyColorMode();
    return onColorModeChange(applyColorMode);
  }, []);
  return null;
}
