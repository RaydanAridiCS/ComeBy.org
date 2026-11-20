import { Plus } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { EntranceMemory } from "@/components/motion/entrance-memory";
import { GuardedLink, NavigationGuardProvider } from "@/components/navigation/navigation-guard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { QueryProvider } from "@/features/dashboard/components/query-provider";
import { UserMenu } from "@/features/dashboard/components/user-menu";
import { ServiceWorkerRegistrar } from "@/features/pwa/service-worker-registrar";
import { clientMessages, DASHBOARD_NAMESPACES } from "@/i18n/client-messages";
import { feedbackHref } from "@/lib/feedback";
import { bricolage } from "../brand-font";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const t = await getTranslations("nav");
  return (
    <NextIntlClientProvider messages={await clientMessages(DASHBOARD_NAMESPACES)}>
      <QueryProvider>
        <NavigationGuardProvider>
          <div
            className={`${bricolage.variable} flex min-h-dvh flex-1 flex-col bg-[radial-gradient(80%_40%_at_50%_0%,var(--brand-50),transparent_70%)]`}
          >
            <header className="sticky top-0 z-40 bg-[linear-gradient(var(--background)_var(--safe-top),transparent_var(--safe-top))] px-3 pt-[calc(0.75rem+var(--safe-top))] [view-transition-name:site-header] sm:px-4">
              <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background ps-4 pe-2 shadow-sm">
                <div className="flex items-center gap-6">
                  <Logo href="/dashboard" link={GuardedLink} />
                  <nav aria-label={t("mainNav")} className="hidden items-center gap-1 sm:flex">
                    <GuardedLink
                      href="/dashboard"
                      className="rounded-lg px-3 py-2 font-medium text-muted-foreground text-sm press hover:bg-muted hover:text-foreground"
                    >
                      {t("myEvents")}
                    </GuardedLink>
                    <GuardedLink
                      href="/dashboard/settings"
                      className="rounded-lg px-3 py-2 font-medium text-muted-foreground text-sm press hover:bg-muted hover:text-foreground"
                    >
                      {t("settings")}
                    </GuardedLink>
                  </nav>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button asChild size="sm" className="min-w-11">
                    <GuardedLink href="/dashboard/events/new">
                      <Plus aria-hidden="true" />
                      <span className="sr-only sm:not-sr-only">{t("newEvent")}</span>
                    </GuardedLink>
                  </Button>
                  <Suspense fallback={<Skeleton className="size-11 rounded-full sm:size-10" />}>
                    <UserMenu />
                  </Suspense>
                </div>
              </div>
            </header>
            <main
              id="main"
              tabIndex={-1}
              className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-16 sm:px-6 sm:pt-10"
            >
              {children}
            </main>
            <footer className="px-4 pb-[calc(1.5rem+var(--safe-bottom))] sm:px-6">
              <p className="mx-auto max-w-6xl border-t pt-5 text-muted-foreground text-sm">
                {t.rich("feedbackFooter", {
                  link: (chunks) => (
                    <a
                      href={feedbackHref(t("feedbackSubject"), t("feedbackBody"))}
                      // Inline padding makes a 44 px target on phones without spacing out the lines.
                      className="py-3 font-medium text-brand-700 underline underline-offset-4 hover:text-brand-800 sm:py-0"
                    >
                      {chunks}
                    </a>
                  ),
                })}
              </p>
            </footer>
          </div>
        </NavigationGuardProvider>
      </QueryProvider>
      <Toaster position="top-center" richColors belowHeader />
      <EntranceMemory />
      {/* Hosts only: an invite page never registers a worker. */}
      <ServiceWorkerRegistrar />
    </NextIntlClientProvider>
  );
}
