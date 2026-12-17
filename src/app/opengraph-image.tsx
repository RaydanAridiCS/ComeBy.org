import { SITE } from "@/config/site";
import { PREVIEW_CARD, previewCard } from "@/features/marketing/preview-card";
import { getServerTranslator } from "@/i18n/config";

/*
 * The preview image of the landing page, and of the legal pages, which don't have their own
 * (src/config/seo.ts). The other public pages get theirs from src/app/previews.
 */

export const alt = getServerTranslator()("og.landingAlt");
export const size = PREVIEW_CARD;
export const contentType = "image/png";

export default async function Image() {
  return new Response(await previewCard(SITE.tagline, ["wild", "midnight", "confetti"]), {
    headers: { "Content-Type": contentType },
  });
}
