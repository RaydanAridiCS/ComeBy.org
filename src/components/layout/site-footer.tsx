import Link from "next/link";
import { useTranslations } from "next-intl";
import { AppearanceSwitch } from "@/components/appearance/appearance-switch";
import { Logo } from "@/components/brand/logo";
import { COMPARISON_IDS, COMPARISONS } from "@/config/comparisons";
import { OCCASION_IDS } from "@/config/occasions";
import { SITE } from "@/config/site";

const footerLinkClass =
  "inline-flex min-h-11 min-w-11 items-center rounded text-muted-foreground text-sm transition-colors hover:text-foreground sm:min-h-0";

export function SiteFooter() {
  const t = useTranslations();
  const columns = [
    {
      title: t("landing.footerProduct"),
      links: [
        { href: "/how-it-works", label: t("nav.howItWorks") },
        { href: "/#themes", label: t("nav.themes") },
        { href: "/faq", label: t("nav.faq") },
        { href: "/signup", label: t("nav.createInvite") },
      ],
    },
    {
      title: t("nav.invitesFor"),
      links: OCCASION_IDS.map((id) => ({
        href: `/invites/${id}`,
        label: t(`occasions.items.${id}.name`),
      })),
    },
    {
      title: t("landing.footerCompare"),
      links: COMPARISON_IDS.map((id) => ({
        href: `/compare/${id}`,
        label: COMPARISONS[id].name,
      })),
    },
    {
      title: t("landing.footerProject"),
      links: [
        { href: SITE.repositoryUrl, label: t("nav.github"), external: true },
        { href: "/privacy", label: t("nav.privacy") },
        { href: "/terms", label: t("nav.terms") },
      ],
    },
  ];

  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="col-span-2 flex flex-col gap-3 lg:col-span-1">
          <Logo className="self-start text-foreground" />
          <p className="max-w-xs text-muted-foreground text-sm">{t("common.tagline")}</p>
        </div>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title} className="flex flex-col gap-3">
            <p className="font-semibold text-sm">{column.title}</p>
            {/* On phones each link is a 44 px row; from sm up they sit closer, as text. */}
            <ul className="flex flex-col sm:gap-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  {"external" in link ? (
                    <a href={link.href} rel="noopener" className={footerLinkClass}>
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href} className={footerLinkClass}>
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 pt-5 pb-[calc(1.25rem+var(--safe-bottom))] sm:px-6">
          <p className="text-muted-foreground text-sm">{t("landing.footerLicense")}</p>
          <AppearanceSwitch />
        </div>
      </div>
    </footer>
  );
}
