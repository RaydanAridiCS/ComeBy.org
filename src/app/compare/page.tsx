import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PublicPage, publicContainer } from "@/components/layout/public-page";
import { PARTY_OF } from "@/config/comparisons";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { FinePrint, MissingList, OverviewTable } from "@/features/marketing/components/comparison";
import { LastCall } from "@/features/marketing/components/last-call";
import { getServerTranslator } from "@/i18n/config";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("compare");
  const title = t("metaTitle", { guests: PARTY_OF });
  return publicPageMetadata({
    path: "/compare",
    title: { absolute: title },
    shareTitle: title,
    description: t("metaDescription"),
    siteName: SITE.name,
    imageAlt: getServerTranslator()("og.landingAlt"),
  });
}

/** Comeby next to five other invite apps. The facts are in `src/config/comparisons.ts`. */
export default function ComparePage() {
  const t = useTranslations("compare");
  return (
    <PublicPage>
      <header className={cn(publicContainer, "flex flex-col gap-6 pt-12 pb-12 md:pt-20 md:pb-16")}>
        <h1 className="heading max-w-5xl animate-settle text-display">
          {t("title", { guests: PARTY_OF })}
        </h1>
        <p className="max-w-2xl text-muted-foreground text-xl">{t("intro")}</p>
      </header>
      <section className={publicContainer}>
        <OverviewTable
          link={(id, label) => (
            <Link
              href={`/compare/${id}`}
              className="inline-flex min-h-11 items-center rounded-sm font-semibold text-brand-700 underline decoration-2 underline-offset-4 hover:no-underline"
            >
              {label}
            </Link>
          )}
        />
      </section>
      <section
        className={cn(
          publicContainer,
          "grid gap-x-14 gap-y-8 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
        )}
      >
        <h2 className="heading text-title">{t("missingTitle")}</h2>
        <div className="flex flex-col gap-12">
          <MissingList />
          <FinePrint />
        </div>
      </section>
      <LastCall />
    </PublicPage>
  );
}
