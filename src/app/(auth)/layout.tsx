import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { AuthPanel, DraftNotice } from "@/features/auth/components/auth-panel";
import { AUTH_NAMESPACES, clientMessages } from "@/i18n/client-messages";
import { bricolage } from "../brand-font";

/** Split layout: brand panel on large screens, a clean single column on phones. */
export default async function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <NextIntlClientProvider messages={await clientMessages(AUTH_NAMESPACES)}>
      <AuthShell>{children}</AuthShell>
    </NextIntlClientProvider>
  );
}

function AuthShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  return (
    <div className={`${bricolage.variable} grid min-h-dvh flex-1 lg:grid-cols-2`}>
      <aside className="relative isolate hidden h-dvh lg:sticky lg:top-0 flex-col gap-12 overflow-hidden bg-block p-10 text-block-foreground lg:flex xl:p-14">
        <Logo tone="inverse" />
        <AuthPanel />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-3 px-5 pt-[calc(1.25rem+var(--safe-top))] sm:px-8 sm:pt-[calc(1.75rem+var(--safe-top))]">
          <Logo className="lg:invisible" />
          <Link
            href="/"
            className="relative hit-area inline-flex items-center gap-1.5 rounded-lg py-1 font-medium text-muted-foreground text-sm transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {t("auth.backHome")}
          </Link>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="flex flex-1 items-start justify-center px-5 pt-10 pb-16 sm:items-center sm:pt-6"
        >
          <div className="w-full max-w-sm animate-rise">
            <DraftNotice />
            {children}
          </div>
        </main>
        <footer className="flex justify-center gap-3 px-5 pb-[calc(0.75rem+var(--safe-bottom))] text-muted-foreground text-xs">
          <Link
            href="/privacy"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-2 hover:text-foreground"
          >
            {t("nav.privacy")}
          </Link>
          <Link
            href="/terms"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-2 hover:text-foreground"
          >
            {t("nav.terms")}
          </Link>
        </footer>
      </div>
    </div>
  );
}
