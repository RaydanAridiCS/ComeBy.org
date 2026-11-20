"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { toast } from "sonner";
import { listenForInstallPrompt } from "./install-state";

/**
 * Registers the service worker for a signed-in host and starts listening for the browser's
 * install offer. Lives in the dashboard layout only: guests on an invite never get a worker.
 */
export function ServiceWorkerRegistrar() {
  const t = useTranslations("install");

  useEffect(() => {
    listenForInstallPrompt(() => toast.success(t("added")));
    if (!("serviceWorker" in navigator)) return;
    // The same registration push notifications use (push settings find it by scope).
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // No worker means no offline page and no push; the app itself works without one.
    });
  }, [t]);

  return null;
}
