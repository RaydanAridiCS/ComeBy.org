import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/layout/legal-page";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { getServerTranslator } from "@/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  return publicPageMetadata({
    path: "/privacy",
    title: t("privacyTitle"),
    shareTitle: `${t("privacyTitle")} · ${SITE.name}`,
    description: t("privacyDescription"),
    siteName: SITE.name,
    imageAlt: getServerTranslator()("og.landingAlt"),
  });
}

export default function PrivacyPage() {
  return (
    <LegalPage
      titleKey="privacyTitle"
      sectionsKey="privacySections"
      lastUpdated="December 18, 2026"
    />
  );
}
