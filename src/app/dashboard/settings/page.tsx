import {
  BellRing,
  Download,
  Gauge,
  KeyRound,
  type LucideIcon,
  MonitorSmartphone,
  Smartphone,
  SunMoon,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { type CSSProperties, type ReactNode, Suspense } from "react";
import { AppearanceSwitch } from "@/components/appearance/appearance-switch";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LIMITS } from "@/config/limits";
import { UsageMeters, usageMeters } from "@/features/dashboard/components/event-list";
import { InstallSettings } from "@/features/pwa/install-offer";
import { DeleteAccount } from "@/features/settings/components/delete-account";
import { EmailAlertSettings } from "@/features/settings/components/notification-settings";
import { PasswordSettings } from "@/features/settings/components/password-settings";
import { ProfileSettings } from "@/features/settings/components/profile-settings";
import { PushSettings } from "@/features/settings/components/push-settings";
import {
  type SessionRow,
  SessionsSettings,
} from "@/features/settings/components/sessions-settings";
import { SettingsNav, type SettingsSection } from "@/features/settings/components/settings-nav";
import { describeUserAgent } from "@/lib/user-agent";
import { cn } from "@/lib/utils";
import { auth } from "@/server/auth/auth";
import { requireUser } from "@/server/auth/session";
import { eventService, repositories } from "@/server/services";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("title") };
}

/**
 * One settings section. Its id is what the section nav links to; the scroll margin keeps its
 * heading clear of the sticky header (and, on phones, the row of section chips).
 */
function Card({
  id,
  index,
  icon: Icon,
  title,
  body,
  tone = "default",
  children,
}: {
  id: SettingsSection;
  index: number;
  icon: LucideIcon;
  title: string;
  body?: string;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "flex animate-rise scroll-mt-[calc(9.5rem+var(--safe-top))] flex-col gap-5 rounded-3xl border bg-card p-5 sm:p-6 lg:scroll-mt-[calc(6rem+var(--safe-top))]",
        tone === "danger" && "border-danger/25",
      )}
      // The same stagger as the event list, capped so the last cards don't wait.
      style={{ "--i": Math.min(index, 4) } as CSSProperties}
    >
      <div className="flex items-start gap-3.5">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-2xl",
            tone === "danger" ? "bg-danger-soft text-danger-ink" : "bg-brand-50 text-brand-700",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-0.5">
          {/* Focused (not tabbable) when the section nav jumps here. */}
          <h2 id={`${id}-title`} tabIndex={-1} className="heading text-lg outline-none">
            {title}
          </h2>
          {body ? <p className="text-muted-foreground text-sm">{body}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

async function SettingsContent() {
  const user = await requireUser("/dashboard/settings");
  const requestHeaders = await headers();
  const [settings, t, tDashboard, usage, accounts, activeSessions, current] = await Promise.all([
    repositories.userSettings.get(user.id),
    getTranslations("settings"),
    getTranslations("dashboard"),
    eventService.usage(user.id),
    auth.api.listUserAccounts({ headers: requestHeaders }),
    auth.api.listSessions({ headers: requestHeaders }),
    auth.api.getSession({ headers: requestHeaders }),
  ]);
  const hasPassword = accounts.some((account) => account.providerId === "credential");
  const sessions: SessionRow[] = activeSessions
    .map((session) => {
      const { browser, os } = describeUserAgent(session.userAgent);
      return {
        id: session.id,
        browser,
        os,
        mobile: os === "iOS" || os === "Android",
        lastActive: session.updatedAt.toISOString(),
        current: session.token === current?.session.token,
      };
    })
    .sort(
      (a, b) => Number(b.current) - Number(a.current) || b.lastActive.localeCompare(a.lastActive),
    );
  return (
    <>
      <Card
        id="profile"
        index={0}
        icon={UserRound}
        title={t("profileTitle")}
        body={t("profileBody")}
      >
        <ProfileSettings name={user.name} email={user.email} canChangeEmail={hasPassword} />
      </Card>
      <Card
        id="password"
        index={1}
        icon={KeyRound}
        title={t("securityTitle")}
        body={t("securityBody")}
      >
        {hasPassword ? (
          <PasswordSettings />
        ) : (
          <p className="text-muted-foreground text-sm">{t("googlePasswordHint")}</p>
        )}
      </Card>
      <Card
        id="sessions"
        index={2}
        icon={MonitorSmartphone}
        title={t("sessionsTitle")}
        body={t("sessionsBody")}
      >
        <SessionsSettings sessions={sessions} />
      </Card>
      <Card
        id="notifications"
        index={3}
        icon={BellRing}
        title={t("notificationsTitle")}
        body={t("notificationsBody")}
      >
        <EmailAlertSettings initial={settings.emailAlerts} />
        <div className="border-t pt-5">
          <PushSettings />
        </div>
      </Card>
      <Card
        id="appearance"
        index={4}
        icon={SunMoon}
        title={t("appearanceTitle")}
        body={t("appearanceBody")}
      >
        <AppearanceSwitch />
      </Card>
      <Card id="app" index={5} icon={Smartphone} title={t("appTitle")} body={t("appBody")}>
        <InstallSettings />
      </Card>
      <Card id="plan" index={6} icon={Gauge} title={t("planTitle")} body={t("planBody")}>
        <UsageMeters meters={usageMeters(usage, tDashboard)} label={t("planTitle")} />
        <p className="text-muted-foreground text-sm">
          {t("planResponses", { max: LIMITS.responsesPerEvent })}
        </p>
      </Card>
      <Card id="data" index={7} icon={Download} title={t("dataTitle")} body={t("dataBody")}>
        <Button asChild variant="outline" size="sm" className="self-start">
          <a href="/api/account/export" download>
            {t("dataButton")}
          </a>
        </Button>
      </Card>
      <Card
        id="delete"
        index={8}
        icon={TriangleAlert}
        title={t("dangerTitle")}
        body={t("dangerBody")}
        tone="danger"
      >
        <DeleteAccount />
      </Card>
    </>
  );
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  return (
    <PageTransition>
      {/* Phones: title, a row of section chips, the sections. Wide screens: the section list
          on the left, sticky, beside the title and the sections. */}
      <div className="mx-auto flex max-w-2xl flex-col gap-6 lg:grid lg:max-w-5xl lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-10">
        <h1 className="heading animate-rise text-title lg:col-start-2 lg:row-start-1">
          {t("title")}
        </h1>
        <SettingsNav />
        <Suspense
          fallback={
            <div className="flex flex-col gap-6 lg:col-start-2" aria-hidden="true">
              <Skeleton className="h-64 rounded-3xl" />
              <Skeleton className="h-64 rounded-3xl" />
              <Skeleton className="h-48 rounded-3xl" />
              <Skeleton className="h-80 rounded-3xl" />
              <Skeleton className="h-36 rounded-3xl" />
            </div>
          }
        >
          <div className="flex min-w-0 flex-col gap-6 lg:col-start-2">
            <SettingsContent />
          </div>
        </Suspense>
      </div>
    </PageTransition>
  );
}
