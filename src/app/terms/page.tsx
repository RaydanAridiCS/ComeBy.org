import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/layout/legal-page";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { getServerTranslator } from "@/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  return publicPageMetadata({
    path: "/terms",
    title: t("termsTitle"),
    shareTitle: `${t("termsTitle")} · ${SITE.name}`,
    description: t("termsDescription"),
    siteName: SITE.name,
    imageAlt: getServerTranslator()("og.landingAlt"),
  });
}

export default function TermsPage() {
  return (
    <LegalPage titleKey="termsTitle" sectionsKey="termsSections" lastUpdated="December 18, 2026" />
  );
}
