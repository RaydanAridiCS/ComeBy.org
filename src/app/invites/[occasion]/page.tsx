import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PublicPage, publicContainer } from "@/components/layout/public-page";
import { LIMITS } from "@/config/limits";
import { isOccasionId, OCCASION_IDS, OCCASIONS } from "@/config/occasions";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { JsonLd } from "@/features/marketing/components/json-ld";
import { LastCall } from "@/features/marketing/components/last-call";
import { MakerHero } from "@/features/marketing/components/maker-hero";
import { TextRows, textLinkClass } from "@/features/marketing/components/text-rows";
import { UseWords } from "@/features/marketing/components/use-words";
import { MakerProvider } from "@/features/marketing/maker-store";
import { previewAlt } from "@/features/marketing/page-previews";
import { breadcrumbs } from "@/features/marketing/structured-data";
import { clientMessages, LANDING_NAMESPACES } from "@/i18n/client-messages";
import { absoluteUrl } from "@/lib/share";
import { cn } from "@/lib/utils";
import { InviteMini } from "@/themes/invite-mini";

type Props = { params: Promise<{ occasion: string }> };

const THREE = ["one", "two", "three"] as const;

export function generateStaticParams() {
  return OCCASION_IDS.map((occasion) => ({ occasion }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { occasion } = await params;
  if (!isOccasionId(occasion)) notFound();
  const t = await getTranslations(`occasions.items.${occasion}`);
  const path = `/invites/${occasion}` as const;
  return publicPageMetadata({
    path,
    title: t("metaTitle"),
    shareTitle: t("metaTitle"),
    description: t("metaDescription"),
    siteName: SITE.name,
    imageAlt: previewAlt(path),
  });
}

/** One occasion: make the invite at the top, or start from one of three written for it. */
export default async function OccasionPage({ params }: Props) {
  const { occasion } = await params;
  if (!isOccasionId(occasion)) notFound();
  const t = await getTranslations("occasions");
  const item = await getTranslations(`occasions.items.${occasion}`);
  const nav = await getTranslations("nav");
  const { looks, samples } = OCCASIONS[occasion];
  const values = { plusOnes: LIMITS.maxPlusOnesPerGuest, hours: LIMITS.reminderHoursBefore };

  return (
    <NextIntlClientProvider messages={await clientMessages(LANDING_NAMESPACES)}>
      <JsonLd
        data={breadcrumbs([
          { name: SITE.name, url: absoluteUrl("/") },
          { name: nav("occasions"), url: absoluteUrl("/invites") },
          { name: item("title"), url: absoluteUrl(`/invites/${occasion}`) },
        ])}
      />
      <PublicPage>
        <MakerProvider looks={looks} sample={item("sample")}>
          <MakerHero title={item("title")} intro={item("intro")} />
        </MakerProvider>

        <section className={cn(publicContainer, "flex flex-col gap-12 py-20 md:py-28")}>
          <div className="flex flex-col gap-4">
            <h2 className="heading text-title">{t("wordsTitle")}</h2>
            <p className="max-w-2xl text-lg text-muted-foreground">{t("wordsBody")}</p>
          </div>
          <ul className="grid gap-x-8 gap-y-14 md:grid-cols-3">
            {THREE.map((key, index) => {
              const theme = looks[index] ?? looks[0];
              const title = item(`words.${key}.title`);
              const details = item(`words.${key}.details`);
              return (
                <li key={key} className="flex flex-col items-start gap-5">
                  <InviteMini
                    theme={theme}
                    title={title}
                    event={{
                      hostName: item(`words.${key}.host`),
                      startsAt: samples[index] ?? samples[0],
                      timezone: "UTC",
                    }}
                    className="aspect-[4/5] w-full max-w-sm rounded-2xl border"
                  />
                  <div id={`words-${key}`} className="flex flex-1 flex-col gap-2">
                    <h3 className="heading text-xl">{title}</h3>
                    <p className="max-w-sm text-lg text-muted-foreground">{details}</p>
                  </div>
                  <UseWords
                    draft={{ title, theme, description: details }}
                    label={t("wordsUse")}
                    about={`words-${key}`}
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <section className="bg-ink text-ink-foreground">
          <div
            className={cn(
              publicContainer,
              "grid gap-x-14 gap-y-10 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
            )}
          >
            <div className="flex flex-col gap-3">
              <h2 className="heading text-headline">{t("asksTitle")}</h2>
              <p className="max-w-sm text-lg">
                {t("asksBody", { questions: LIMITS.customQuestionsPerEvent })}
              </p>
            </div>
            <ul className="flex flex-col gap-7">
              {THREE.map((key) => (
                <li key={key} className="heading text-headline sm:text-title">
                  {item(`asks.${key}`)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={cn(publicContainer, "flex flex-col gap-12 py-20 md:py-28")}>
          <h2 className="heading text-title">{t("tipsTitle")}</h2>
          <TextRows
            rows={THREE.map((key) => ({
              title: item(`tips.${key}.title`),
              body: item(`tips.${key}.body`, values),
            }))}
          />
          <nav aria-labelledby="other-occasions">
            <h2 id="other-occasions" className="font-semibold text-lg">
              {t("othersTitle")}
            </h2>
            <ul className="mt-1 flex flex-wrap gap-x-8">
              {OCCASION_IDS.filter((id) => id !== occasion).map((id) => (
                <li key={id}>
                  <Link href={`/invites/${id}`} className={textLinkClass}>
                    {t(`items.${id}.name`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </section>
        <LastCall />
      </PublicPage>
    </NextIntlClientProvider>
  );
}
