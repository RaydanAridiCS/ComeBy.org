"use client";

import { useTranslations } from "next-intl";
import { useEventDraft } from "@/features/events/use-event-draft";
import { InviteMini } from "@/themes/invite-mini";
import { PosterPair } from "@/themes/poster-pair";

/** Beside the form on wide screens: the visitor's own invite if they started one. */
export function AuthPanel() {
  const t = useTranslations("auth");
  const draft = useEventDraft();
  return (
    <>
      <div className="flex max-w-lg flex-col gap-4">
        <p className="heading text-title">{draft ? t("panelDraftTitle") : t("panelTitle")}</p>
        <p className="text-block-muted text-lg">{draft ? t("panelDraftBody") : t("panelBody")}</p>
      </div>
      {/* Runs off the bottom edge, as on the landing page. */}
      <div className="-mb-40 w-[min(24rem,70%)] self-center">
        <PosterPair
          theme={draft?.theme ?? "midnight"}
          behind={draft?.theme === "sunset" ? "confetti" : "sunset"}
          title={draft?.title}
        />
      </div>
    </>
  );
}

/** The same on a phone, where there is no panel: one line above the form. */
export function DraftNotice() {
  const t = useTranslations("auth");
  const draft = useEventDraft();
  if (!draft) return null;
  return (
    <div className="mb-8 flex animate-rise items-center gap-3.5 rounded-2xl bg-block p-3 text-block-foreground lg:hidden">
      <InviteMini
        theme={draft.theme}
        title={draft.title}
        className="aspect-[3/4] w-14 shrink-0 rounded-lg"
      />
      <p className="text-sm">
        <span className="font-semibold">{t("panelDraftTitle")}</span>{" "}
        <span className="text-block-muted">{t("panelDraftBody")}</span>
      </p>
    </div>
  );
}
