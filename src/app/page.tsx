import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { publicContainer as container, PublicPage } from "@/components/layout/public-page";
import { PARTY_OF } from "@/config/comparisons";
import { LIMITS } from "@/config/limits";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { CostList, useCheckedDate } from "@/features/marketing/components/comparison";
import { InviteMaker, MakerPoster } from "@/features/marketing/components/invite-maker";
import { LastCall } from "@/features/marketing/components/last-call";
import { LiveDemo } from "@/features/marketing/components/live-demo";
import { ThemeWall } from "@/features/marketing/components/theme-wall";
import { landingStructuredData, serializeJsonLd } from "@/features/marketing/structured-data";
import { clientMessages, LANDING_NAMESPACES } from "@/i18n/client-messages";
import { getServerTranslator } from "@/i18n/config";
import { absoluteUrl } from "@/lib/share";
import { cn } from "@/lib/utils";

const stagger = (index: number) => ({ "--i": index }) as CSSProperties;

/** A working invite maker, not a picture of one. The cobalt area is the same in both modes. */
function Hero() {
  const t = useTranslations("landing");
  return (
    <section className="always-light overflow-hidden bg-block text-block-foreground">
      <div
        className={cn(
          container,
          "grid gap-x-14 gap-y-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pt-16 xl:grid-cols-[minmax(0,1fr)_27rem]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-9 lg:gap-12 lg:pb-16">
          {/* Moves in without fading: it's the page's largest text (see animate-settle). */}
          <h1 className="heading animate-settle text-display">
            <span className="block">{t("heroTitleMake")}</span>{" "}
            <span className="block">{t("heroTitleSee")}</span>
          </h1>
          <div className="animate-settle" style={stagger(1)}>
            <InviteMaker />
          </div>
        </div>
        {/* Runs off the bottom edge, like a poster that is larger than its wall. */}
        <div className="-mb-28 lg:-mb-32">
          <MakerPoster />
        </div>
      </div>
    </section>
  );
}

function SectionTitle({ title, body }: { title: string; body?: string }) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="heading max-w-4xl text-title">{title}</h2>
      {body ? <p className="max-w-2xl text-lg text-muted-foreground">{body}</p> : null}
    </div>
  );
}

function Looks() {
  const t = useTranslations("landing");
  return (
    <section id="themes" className="flex scroll-mt-16 flex-col gap-10 pt-20 md:pt-28">
      <div className={container}>
        <SectionTitle title={t("wallTitle")} body={t("wallBody")} />
      </div>
      <ThemeWall />
    </section>
  );
}

function Demo() {
  const t = useTranslations("landing");
  return (
    <section id="how-it-works" className="scroll-mt-16">
      <div className={cn(container, "flex flex-col gap-12 py-20 md:py-28")}>
        <SectionTitle title={t("demoTitle")} body={t("demoBody")} />
        <LiveDemo />
      </div>
    </section>
  );
}

function Features() {
  const t = useTranslations("landing");
  const features = [
    {
      title: t("featurePlusOnesTitle"),
      body: t("featurePlusOnesBody", { count: LIMITS.maxPlusOnesPerGuest }),
    },
    {
      title: t("featureChangesTitle"),
      body: t("featureChangesBody"),
    },
    {
      title: t("featureReminderTitle"),
      body: t("featureReminderBody", { hours: LIMITS.reminderHoursBefore }),
    },
    {
      title: t("featureQuestionsTitle"),
      body: t("featureQuestionsBody", { count: LIMITS.customQuestionsPerEvent }),
    },
    { title: t("featureExportTitle"), body: t("featureExportBody") },
    { title: t("featureQrTitle"), body: t("featureQrBody") },
  ];
  return (
    <section className="border-t">
      <div className={cn(container, "flex flex-col gap-12 py-20 md:py-28")}>
        <SectionTitle title={t("featuresTitle")} />
        <dl className="border-t">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="grid gap-x-10 gap-y-2 border-b py-6 md:grid-cols-[1fr_1.1fr] md:items-baseline md:py-7"
            >
              <dt className="heading text-headline">{feature.title}</dt>
              <dd className="max-w-xl text-lg text-muted-foreground">{feature.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Promises() {
  const t = useTranslations("landing");
  const promises = [
    t("promiseAds"),
    t("promisePrivate"),
    t("promiseData", { days: LIMITS.guestDataRetentionDays }),
    t("promiseSell"),
  ];
  return (
    <section className="bg-ink text-ink-foreground">
      <div
        className={cn(
          container,
          "grid gap-x-14 gap-y-10 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
        )}
      >
        <h2 className="text-lg">{t("promisesTitle")}</h2>
        <div className="flex flex-col gap-10">
          <ul className="flex flex-col gap-7">
            {promises.map((promise) => (
              <li key={promise} className="heading text-headline sm:text-title">
                {promise}
              </li>
            ))}
          </ul>
          <p className="text-lg">
            {t.rich("promiseCode", {
              link: (chunks) => (
                <a
                  href={SITE.repositoryUrl}
                  rel="noopener"
                  className="rounded-sm font-semibold underline decoration-2 underline-offset-4 hover:no-underline"
                >
                  {chunks}
                </a>
              ),
            })}
          </p>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const t = useTranslations("landing");
  const items = [
    {
      q: t("faqFreeQ"),
      a: t("faqFreeA", {
        events: LIMITS.activeEventsPerHost,
        responses: LIMITS.responsesPerEvent,
      }),
    },
    { q: t("faqAppQ"), a: t("faqAppA") },
    { q: t("faqSendQ"), a: t("faqSendA") },
    { q: t("faqSeeQ"), a: t("faqSeeA") },
    { q: t("faqChangeQ"), a: t("faqChangeA") },
    { q: t("faqCodeQ"), a: t("faqCodeA") },
  ];
  return (
    <section id="faq" className="scroll-mt-16">
      <div
        className={cn(
          container,
          "grid gap-x-14 gap-y-8 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
        )}
      >
        <SectionTitle title={t("faqTitle")} />
        <div className="border-t">
          {items.map((item) => (
            <details
              key={item.q}
              className="group border-b [&_summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-4 font-semibold text-lg hover:text-brand-700">
                {item.q}
                <Plus
                  className="size-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-45"
                  aria-hidden="true"
                />
              </summary>
              <p className="max-w-2xl pb-6 text-lg text-muted-foreground">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The same party in the other apps. Their prices and sources are in src/config/comparisons.ts. */
function Costs() {
  const t = useTranslations("landing");
  const date = useCheckedDate();
  return (
    <section className="border-t">
      <div className={cn(container, "flex flex-col gap-12 py-20 md:py-28")}>
        <SectionTitle title={t("costTitle", { guests: PARTY_OF })} body={t("costBody", { date })} />
        <CostList />
        <Link
          href="/compare"
          className="inline-flex min-h-11 items-center self-start rounded-sm font-semibold text-brand-700 text-lg underline decoration-2 underline-offset-4 hover:no-underline"
        >
          {t("costLink")}
        </Link>
      </div>
    </section>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  return publicPageMetadata({
    path: "/",
    title: { absolute: t("metaTitle") },
    shareTitle: t("metaTitle"),
    description: SITE.description,
    siteName: SITE.name,
    imageAlt: getServerTranslator()("og.landingAlt"),
  });
}

/** What the site is, for search engines. The landing page is the only page with it. */
async function StructuredData() {
  const t = await getTranslations("landing");
  const json = serializeJsonLd(
    landingStructuredData({ url: absoluteUrl("/"), appDescription: t("appDescription") }),
  );
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD built from our own constants, with < and > escaped by serializeJsonLd
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}

export default async function LandingPage() {
  return (
    <NextIntlClientProvider messages={await clientMessages(LANDING_NAMESPACES)}>
      <StructuredData />
      <PublicPage>
        <Hero />
        <Looks />
        <Demo />
        <Features />
        <Costs />
        <Promises />
        <Faq />
        <LastCall />
      </PublicPage>
    </NextIntlClientProvider>
  );
}
