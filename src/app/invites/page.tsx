import type { Metadata } from "next";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { PublicPage, publicContainer } from "@/components/layout/public-page";
import { OCCASION_IDS, OCCASIONS } from "@/config/occasions";
import { publicPageMetadata } from "@/config/seo";
import { SITE } from "@/config/site";
import { LastCall } from "@/features/marketing/components/last-call";
import { previewAlt } from "@/features/marketing/page-previews";
import { cn } from "@/lib/utils";
import { InviteMini } from "@/themes/invite-mini";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("occasions");
  return publicPageMetadata({
    path: "/invites",
    title: { absolute: t("metaTitle") },
    shareTitle: t("metaTitle"),
    description: t("metaDescription"),
    siteName: SITE.name,
    imageAlt: previewAlt("/invites"),
  });
}

const focusRing = "rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-ring";

/** The occasions, each as a poster in a look that suits it. */
export default function InvitesPage() {
  const t = useTranslations("occasions");
  return (
    <PublicPage>
      <header className={cn(publicContainer, "flex flex-col gap-6 pt-12 pb-12 md:pt-20 md:pb-16")}>
        <h1 className="heading max-w-5xl animate-settle text-display">{t("title")}</h1>
        <p className="max-w-2xl text-muted-foreground text-xl">{t("body")}</p>
      </header>
      <ul
        className={cn(
          publicContainer,
          "grid gap-x-8 gap-y-12 pb-20 sm:grid-cols-2 md:pb-28 lg:grid-cols-3",
        )}
      >
        {OCCASION_IDS.map((id) => (
          <li key={id}>
            <Link href={`/invites/${id}`} className={cn("group block", focusRing)}>
              <InviteMini
                theme={OCCASIONS[id].looks[0]}
                title={t(`items.${id}.sample`)}
                className="aspect-[4/5] w-full rounded-2xl border"
              />
              <span className="heading mt-4 block text-headline underline decoration-2 decoration-transparent underline-offset-4 group-hover:decoration-current">
                {t(`items.${id}.name`)}
              </span>
            </Link>
          </li>
        ))}
        <li>
          <Link
            href="/signup"
            className={cn(
              "flex aspect-[4/5] items-end bg-block p-7 text-block-foreground",
              focusRing,
            )}
          >
            <span className="heading text-title">{t("make")}</span>
          </Link>
        </li>
      </ul>
      <LastCall />
    </PublicPage>
  );
}
