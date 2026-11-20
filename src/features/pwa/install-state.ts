"use client";

import { useSyncExternalStore } from "react";

/*
 * Whether this browser can add Comeby to the home screen, and how. Chromium fires
 * `beforeinstallprompt` once per page load, so the dashboard layout starts listening early
 * (`listenForInstallPrompt`) and the offer reads the result here. iOS has no such event:
 * there the offer shows the Share → "Add to Home Screen" steps instead.
 */

type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/** `prompt`: Chromium can install now. `ios`: show the steps. */
export type InstallPlatform = "prompt" | "ios" | "installed" | "unsupported";

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch gives it away.
  return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function platform(): InstallPlatform {
  if (installedNow || isStandalone()) return "installed";
  if (deferred) return "prompt";
  if (isIos()) return "ios";
  return "unsupported";
}

let started = false;

/** Call once on the dashboard. Keeps Chrome's own mini-infobar away; we offer it ourselves. */
export function listenForInstallPrompt(onInstalled: () => void): void {
  if (started) return;
  started = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    emit();
    onInstalled();
  });
}

/** Opens Chromium's install dialog. Resolves to whether the host accepted. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  // The event can only be used once, whatever the answer.
  deferred = null;
  emit();
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The install platform; `null` during server rendering and the first client render. */
export function useInstallPlatform(): InstallPlatform | null {
  return useSyncExternalStore(subscribe, platform, () => null);
}

/* A dismissed offer stays away for a good while. Per browser, so local storage is enough. */

const DISMISSED_KEY = "comeby:install-offer-dismissed";
export const OFFER_SNOOZE_DAYS = 60;

export function offerDismissed(now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISSED_KEY));
    return Number.isFinite(at) && at > 0 && now - at < OFFER_SNOOZE_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function dismissOffer(now = Date.now()): void {
  try {
    localStorage.setItem(DISMISSED_KEY, String(now));
  } catch {
    // Private mode: it shows again next time, which is fine.
  }
}
