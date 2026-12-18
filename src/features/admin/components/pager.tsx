import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";

/** Newer and older pages of a list. Shows nothing when everything fits on one page. */
export async function Pager({
  path,
  page,
  hasMore,
}: {
  path: "/admin/hosts" | "/admin/events";
  page: number;
  hasMore: boolean;
}) {
  if (page === 1 && !hasMore) return null;
  const t = await getTranslations("admin");
  return (
    <nav aria-label={t("listPages")} className="flex gap-2">
      {page > 1 ? (
        <Button asChild variant="outline" size="sm">
          <Link href={`${path}?page=${page - 1}`}>{t("newer")}</Link>
        </Button>
      ) : null}
      {hasMore ? (
        <Button asChild variant="outline" size="sm">
          <Link href={`${path}?page=${page + 1}`}>{t("older")}</Link>
        </Button>
      ) : null}
    </nav>
  );
}
