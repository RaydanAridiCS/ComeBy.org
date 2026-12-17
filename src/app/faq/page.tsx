import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PublicPage, publicContainer } from "@/components/layout/public-page";
import { LIMITS } from "@/config/limits";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { JsonLd } from "@/features/marketing/components/json-ld";
import { LastCall } from "@/features/marketing/components/last-call";
import { previewAlt } from "@/features/marketing/page-previews";
import { breadcrumbs, questionsPage } from "@/features/marketing/structured-data";
import type { Messages } from "@/i18n/config";
import { absoluteUrl } from "@/lib/share";
import { cn } from "@/lib/utils";

type ItemKey = keyof Messages["faq"]["items"];

/** Our own numbers, for the answers that mention one. */
const VALUES = {
  events: LIMITS.activeEventsPerHost,
  responses: LIMITS.responsesPerEvent,
  plusOnes: LIMITS.maxPlusOnesPerGuest,
  days: LIMITS.guestDataRetentionDays,
  photo: LIMITS.coverImageMaxBytes / (1024 * 1024),
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("faq");
  return publicPageMetadata({
    path: "/faq",
    title: { absolute: t("metaTitle") },
    shareTitle: t("metaTitle"),
    description: t("metaDescription"),
    siteName: SITE.name,
    imageAlt: previewAlt("/faq"),
  });
}

/** Every question with its answer in the open. The six on the landing page are here too. */
export default async function FaqPage() {
  const t = await getTranslations();
  const landing = (key: "Free" | "App" | "Send" | "See" | "Change" | "Code") => ({
    q: t(`landing.faq${key}Q`),
    a: t(`landing.faq${key}A`, VALUES),
  });
  const items = (...keys: ItemKey[]) =>
    keys.map((key) => ({ q: t(`faq.items.${key}.q`), a: t(`faq.items.${key}.a`, VALUES) }));

  const groups = [
    {
      id: "making",
      title: t("faq.groupMaking"),
      items: [
        landing("Free"),
        landing("Send"),
        ...items("edit", "photo", "link", "plusOnes", "limit", "comments"),
        landing("See"),
        ...items("alerts", "cancel"),
      ],
    },
    {
      id: "guests",
      title: t("faq.groupGuests"),
      items: [landing("App"), landing("Change"), ...items("email", "delete", "lost", "bad")],
    },
    {
      id: "data",
      title: t("faq.groupData"),
      items: [...items("keep", "search", "ads", "leave"), landing("Code")],
    },
  ];

  return (
    <PublicPage>
      <JsonLd data={questionsPage(groups.flatMap((group) => group.items))} />
      <JsonLd
        data={breadcrumbs([
          { name: SITE.name, url: absoluteUrl("/") },
          { name: t("faq.title"), url: absoluteUrl("/faq") },
        ])}
      />
      <header className={cn(publicContainer, "pt-12 md:pt-20")}>
        <h1 className="heading animate-settle text-display">{t("faq.title")}</h1>
      </header>
      {groups.map((group) => (
        <section
          key={group.id}
          aria-labelledby={group.id}
          className={cn(
            publicContainer,
            "grid gap-x-14 gap-y-8 pt-16 md:pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
          )}
        >
          <h2
            id={group.id}
            className="heading scroll-mt-24 text-headline lg:sticky lg:top-24 lg:self-start"
          >
            {group.title}
          </h2>
          <dl className="border-t">
            {group.items.map((item) => (
              <div key={item.q} className="flex flex-col gap-2 border-b py-6 md:py-7">
                <dt className="font-semibold text-xl">{item.q}</dt>
                <dd className="max-w-2xl text-lg text-muted-foreground">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p className={cn(publicContainer, "py-16 text-lg md:py-24")}>
        {t.rich("faq.askUs", {
          email: SITE.contactEmail,
          link: (chunks) => (
            <a
              href={`mailto:${SITE.contactEmail}`}
              className="font-semibold text-brand-700 underline decoration-2 underline-offset-4 hover:no-underline"
            >
              {chunks}
            </a>
          ),
        })}
      </p>
      <LastCall />
    </PublicPage>
  );
}
