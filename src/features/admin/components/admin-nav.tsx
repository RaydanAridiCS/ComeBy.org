"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

const PAGES = [
  { href: "/admin", label: "overviewTitle" },
  { href: "/admin/hosts", label: "hostsTitle" },
  { href: "/admin/events", label: "eventsTitle" },
  { href: "/admin/moderation", label: "title" },
] as const;

/** The links between the admin pages. */
export function AdminNav() {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <nav aria-label={t("pages")} className="-mx-3 flex overflow-x-auto">
      {PAGES.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          // An event's own page still belongs to "Events".
          aria-current={
            pathname === href
              ? "page"
              : href !== "/admin" && pathname.startsWith(`${href}/`)
                ? "true"
                : undefined
          }
          className="inline-flex min-h-11 shrink-0 items-center border-transparent border-b-2 px-3 font-medium text-muted-foreground text-sm hover:text-foreground aria-[current]:border-foreground aria-[current]:text-foreground"
        >
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}
