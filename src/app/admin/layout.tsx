import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Toaster } from "@/components/ui/sonner";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { ADMIN_NAMESPACES, clientMessages } from "@/i18n/client-messages";
import { isAdmin } from "@/server/auth/admin-policy";
import { getCurrentUser } from "@/server/auth/session";
import { bricolage } from "../brand-font";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Hides the links from everyone else. The pages guard themselves: a layout can't do that for them. */
async function NavForAdmins() {
  return isAdmin(await getCurrentUser()) ? <AdminNav /> : null;
}

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const t = await getTranslations("admin");
  return (
    <NextIntlClientProvider messages={await clientMessages(ADMIN_NAMESPACES)}>
      <div className={`${bricolage.variable} flex min-h-dvh flex-1 flex-col bg-muted/30`}>
        <header className="border-b bg-background pt-(--safe-top)">
          <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
            <Logo href="/dashboard" />
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center rounded-lg font-medium text-muted-foreground text-sm hover:text-foreground"
            >
              {t("backToDashboard")}
            </Link>
          </div>
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <Suspense fallback={<div className="h-11" />}>
              <NavForAdmins />
            </Suspense>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-4xl flex-1 px-4 pt-8 pb-16 sm:px-6 sm:pt-10"
        >
          {children}
        </main>
      </div>
      <Toaster position="top-center" richColors />
    </NextIntlClientProvider>
  );
}
