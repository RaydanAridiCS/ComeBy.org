import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PublicPage, publicContainer } from "@/components/layout/public-page";
import { Button } from "@/components/ui/button";
import { COMPARISON_IDS, COMPARISONS, isComparisonId } from "@/config/comparisons";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import {
  appText,
  FinePrint,
  MissingList,
  PickLists,
  SideBySide,
} from "@/features/marketing/components/comparison";
import { JsonLd } from "@/features/marketing/components/json-ld";
import { LastCall } from "@/features/marketing/components/last-call";
import { COMPARISON_LOOKS, previewAlt } from "@/features/marketing/page-previews";
import { breadcrumbs } from "@/features/marketing/structured-data";
import { absoluteUrl } from "@/lib/share";
import { cn } from "@/lib/utils";
import { PosterPair } from "@/themes/poster-pair";

type Props = { params: Promise<{ app: string }> };

export function generateStaticParams() {
  return COMPARISON_IDS.map((app) => ({ app }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { app } = await params;
  if (!isComparisonId(app)) notFound();
  const t = await getTranslations("compare");
  const title = t("appMetaTitle", { name: COMPARISONS[app].name });
  const path = `/compare/${app}` as const;
  return publicPageMetadata({
    path,
    title: { absolute: title },
    shareTitle: title,
    description: appText(t, app, "verdict"),
    siteName: SITE.name,
    imageAlt: previewAlt(path),
  });
}

/** Comeby and one other app: when to pick which, what we know about it, and what we lack. */
export default async function CompareAppPage({ params }: Props) {
  const { app } = await params;
  if (!isComparisonId(app)) notFound();
  const t = await getTranslations("compare");
  const { name } = COMPARISONS[app];
  const [behind, , front] = COMPARISON_LOOKS[app];
  const others = COMPARISON_IDS.filter((id) => id !== app);
  const linkClass =
    "inline-flex min-h-11 items-center rounded-sm font-semibold text-brand-700 text-lg underline decoration-2 underline-offset-4 hover:no-underline";
  return (
    <PublicPage>
      <JsonLd
        data={breadcrumbs([
          { name: SITE.name, url: absoluteUrl("/") },
          { name: t("overview"), url: absoluteUrl("/compare") },
          { name: t("appTitle", { name }), url: absoluteUrl(`/compare/${app}`) },
        ])}
      />
      <section className="always-light overflow-hidden bg-block text-block-foreground">
        <div
          className={cn(
            publicContainer,
            "grid gap-x-14 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_24rem]",
          )}
        >
          <div className="flex flex-col items-start gap-8 py-14 md:py-20 lg:min-h-[30rem]">
            <h1 className="heading animate-settle text-display">{t("appTitle", { name })}</h1>
            <p className="max-w-2xl text-pretty text-xl">{appText(t, app, "verdict")}</p>
            <Button asChild size="lg" variant="onBlock">
              <Link href="/signup">{t("cta")}</Link>
            </Button>
          </div>
          <div className="mt-14 -mb-40 hidden lg:block">
            <PosterPair theme={front} behind={behind} />
          </div>
        </div>
      </section>
      <section className={cn(publicContainer, "py-20 md:py-28")}>
        <PickLists id={app} />
      </section>
      <section className="border-t">
        <div className={cn(publicContainer, "flex flex-col gap-10 py-20 md:py-28")}>
          <h2 className="heading text-title">{t("tableTitle")}</h2>
          <SideBySide id={app} />
          <p className="text-muted-foreground">{t("tableLeftOut")}</p>
        </div>
      </section>
      <section className="border-t">
        <div
          className={cn(
            publicContainer,
            "grid gap-x-14 gap-y-8 py-20 md:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
          )}
        >
          <h2 className="heading text-title">{t("missingTitle")}</h2>
          <div className="flex flex-col gap-12">
            <MissingList />
            <FinePrint ids={[app]} />
            <nav aria-labelledby="compare-others">
              <h2 id="compare-others" className="font-semibold text-lg">
                {t("othersTitle")}
              </h2>
              <ul className="mt-1 flex flex-wrap gap-x-8">
                {others.map((id) => (
                  <li key={id}>
                    <Link href={`/compare/${id}`} className={linkClass}>
                      {COMPARISONS[id].name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/compare" className={linkClass}>
                    {t("overview")}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>
      </section>
      <LastCall />
    </PublicPage>
  );
}
