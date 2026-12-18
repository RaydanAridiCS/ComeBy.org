import "server-only";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { isAdmin } from "@/server/auth/admin-policy";
import { getCurrentUser } from "@/server/auth/session";

/**
 * The tab title of an admin page. Everyone else gets the not-found page, and the title must
 * not give it away either.
 */
export async function adminMetadata(
  title: "title" | "overviewTitle" | "hostsTitle" | "eventsTitle",
): Promise<Metadata> {
  const t = await getTranslations();
  if (!isAdmin(await getCurrentUser())) return { title: t("notFound.title") };
  return { title: t(`admin.${title}`) };
}
