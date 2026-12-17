"use client";

import { useLayoutEffect } from "react";
import { holdLight } from "@/lib/color-mode";

/**
 * An invite looks the way its host designed it, whatever the guest's device is set to. The
 * page itself is already light through CSS (.invite-page); this covers what is drawn outside
 * it, such as dialogs, and lets go when the guest moves on to another page.
 */
export function InviteAppearance() {
  useLayoutEffect(holdLight, []);
  return null;
}
