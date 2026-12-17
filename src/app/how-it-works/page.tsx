import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PublicPage, publicContainer } from "@/components/layout/public-page";
import { LIMITS } from "@/config/limits";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { JsonLd } from "@/features/marketing/components/json-ld";
import { LastCall } from "@/features/marketing/components/last-call";
import { LiveDemo } from "@/features/marketing/components/live-demo";
import { TextRows, textLinkClass } from "@/features/marketing/components/text-rows";
import { MakerProvider } from "@/features/marketing/maker-store";
import { previewAlt } from "@/features/marketing/page-previews";
import { breadcrumbs } from "@/features/marketing/structured-data";
import { clientMessages, LANDING_NAMESPACES } from "@/i18n/client-messages";
import { absoluteUrl } from "@/lib/share";
import { cn } from "@/lib/utils";
import { THEME_LIST } from "@/themes";

const STEPS = ["make", "send", "answer", "watch", "change", "remind", "after"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("howItWorks");
  return publicPageMetadata({
    path: "/how-it-works",
    title: { absolute: t("metaTitle") },
    shareTitle: t("metaTitle"),
    description: t("metaDescription"),
    siteName: SITE.name,
    imageAlt: previewAlt("/how-it-works"),
  });
}

export default async function HowItWorksPage() {
  const t = await getTranslations("howItWorks");
  const occasions = await getTranslations("occasions");
  const values = {
    looks: THEME_LIST.length,
    questions: LIMITS.customQuestionsPerEvent,
    hours: LIMITS.reminderHoursBefore,
    days: LIMITS.guestDataRetentionDays,
  };
  return (
    <NextIntlClientProvider messages={await clientMessages(LANDING_NAMESPACES)}>
      <JsonLd
        data={breadcrumbs([
          { name: SITE.name, url: absoluteUrl("/") },
          { name: t("title"), url: absoluteUrl("/how-it-works") },
        ])}
      />
      <PublicPage>
        <header
          className={cn(publicContainer, "flex flex-col gap-6 pt-12 pb-12 md:pt-20 md:pb-16")}
        >
          <h1 className="heading animate-settle text-display">{t("title")}</h1>
          <p className="max-w-2xl text-muted-foreground text-xl">{t("intro")}</p>
        </header>
        <section className={publicContainer}>
          <MakerProvider>
            <LiveDemo />
          </MakerProvider>
        </section>
        <section className={cn(publicContainer, "flex flex-col gap-12 py-20 md:py-28")}>
          <h2 className="heading text-title">{t("stepsTitle")}</h2>
          <TextRows
            rows={STEPS.map((step) => ({
              title: t(`steps.${step}.title`),
              body: t(`steps.${step}.body`, values),
            }))}
          />
          <Link href="/invites" className={textLinkClass}>
            {occasions("title")}
          </Link>
        </section>
        <LastCall />
      </PublicPage>
    </NextIntlClientProvider>
  );
}
