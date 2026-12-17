import "server-only";

import { COMPARISON_IDS, COMPARISONS, type ComparisonId, PARTY_OF } from "@/config/comparisons";
import { OCCASION_IDS, OCCASIONS } from "@/config/occasions";
import type { PREVIEWED_PATHS } from "@/config/seo";
import type { ThemeId } from "@/features/events/schema";
import { getServerTranslator } from "@/i18n/config";

type Preview = { title: string; looks: readonly [ThemeId, ThemeId, ThemeId] };
type PreviewedPath = (typeof PREVIEWED_PATHS)[number];

/** The invites beside each comparison: looks that suit what people use the other app for. */
export const COMPARISON_LOOKS: Record<ComparisonId, readonly [ThemeId, ThemeId, ThemeId]> = {
  "apple-invites": ["confetti", "sunset", "oasis"],
  evite: ["wild", "oasis", "confetti"],
  luma: ["cyber", "aura", "clean"],
  "paperless-post": ["matcha", "aura", "bloom"],
  partiful: ["sunset", "cyber", "midnight"],
};

/** What each public page's preview image says and shows. */
export function pagePreview(path: PreviewedPath): Preview | null {
  const t = getServerTranslator();
  for (const id of COMPARISON_IDS) {
    if (path === `/compare/${id}`) {
      const title = t("compare.appTitle", { name: COMPARISONS[id].name });
      return { title, looks: COMPARISON_LOOKS[id] };
    }
  }
  for (const id of OCCASION_IDS) {
    if (path === `/invites/${id}`) {
      const [front, left, right] = OCCASIONS[id].looks;
      return { title: t(`occasions.items.${id}.title`), looks: [left, right, front] };
    }
  }
  switch (path) {
    case "/compare":
      return {
        title: t("compare.title", { guests: PARTY_OF }),
        looks: ["bloom", "clean", "sunset"],
      };
    case "/invites":
      return { title: t("occasions.title"), looks: ["matcha", "cyber", "confetti"] };
    case "/how-it-works":
      return { title: t("howItWorks.title"), looks: ["wild", "oasis", "midnight"] };
    case "/faq":
      return { title: t("faq.title"), looks: ["aura", "sunset", "clean"] };
    default:
      return null;
  }
}

/** Alt text for a page's preview image. */
export function previewAlt(path: PreviewedPath): string {
  const t = getServerTranslator();
  const preview = pagePreview(path);
  return preview ? t("og.pageAlt", { title: preview.title }) : t("og.landingAlt");
}
