"use client";

import { Download, Share, Smartphone, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  dismissOffer,
  type InstallPlatform,
  offerDismissed,
  promptInstall,
  useInstallPlatform,
} from "./install-state";

/** The Share → "Add to Home Screen" steps for Safari on iPhone and iPad. */
function IosSteps() {
  const t = useTranslations("install");
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p className="font-medium">{t("iosStepsTitle")}</p>
      <ol className="flex list-decimal flex-col gap-1 ps-5 text-muted-foreground">
        <li>
          {t("iosStep1")}{" "}
          <Share className="inline size-4 align-text-bottom text-foreground" aria-hidden="true" />
        </li>
        <li>{t("iosStep2")}</li>
        <li>{t("iosStep3")}</li>
      </ol>
      <p className="text-muted-foreground">{t("iosPush")}</p>
    </div>
  );
}

function InstallButton({ size = "sm" }: { size?: "sm" | "default" }) {
  const t = useTranslations("install");
  return (
    <Button size={size} onClick={() => void promptInstall()}>
      <Download />
      {t("install")}
    </Button>
  );
}

/**
 * The offer on the event list: only once the host has an event (the list only renders then),
 * only where the app can actually be added, and gone for a while once dismissed.
 */
export function InstallOffer() {
  const t = useTranslations("install");
  const platform = useInstallPlatform();
  const [dismissed, setDismissed] = useState(true);
  const [showSteps, setShowSteps] = useState(false);

  // Read after mount: local storage doesn't exist on the server.
  useEffect(() => setDismissed(offerDismissed()), []);

  if (dismissed || (platform !== "prompt" && platform !== "ios")) return null;

  const dismiss = () => {
    dismissOffer();
    setDismissed(true);
  };

  return (
    <section
      aria-labelledby="install-offer-title"
      className="relative flex animate-rise flex-col gap-3 rounded-3xl border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:gap-4 sm:p-5 sm:pe-14"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <Smartphone className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 id="install-offer-title" className="font-semibold">
          {t("offerTitle")}
        </h2>
        <p className="text-pretty text-muted-foreground text-sm">{t("offerBody")}</p>
        {showSteps ? (
          <div className="mt-2">
            <IosSteps />
          </div>
        ) : null}
      </div>
      {platform === "prompt" ? (
        <InstallButton />
      ) : showSteps ? null : (
        <Button size="sm" variant="outline" onClick={() => setShowSteps(true)}>
          {t("howTo")}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute end-2 top-2 text-muted-foreground"
        aria-label={t("notNow")}
        onClick={dismiss}
      >
        <X />
      </Button>
    </section>
  );
}

const STATUS_KEY: Partial<Record<InstallPlatform, "installed" | "unsupported">> = {
  installed: "installed",
  unsupported: "unsupported",
};

/** The same offer in Settings, always there and never dismissed. */
export function InstallSettings() {
  const t = useTranslations("install");
  const platform = useInstallPlatform();
  if (platform === null) return null;
  const status = STATUS_KEY[platform];
  if (status) return <p className="text-muted-foreground text-sm">{t(status)}</p>;
  if (platform === "ios") return <IosSteps />;
  return (
    <div className="self-start">
      <InstallButton />
    </div>
  );
}
