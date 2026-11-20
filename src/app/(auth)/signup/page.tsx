import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { env } from "@/env";
import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthFormSkeleton } from "@/features/auth/components/auth-form-skeleton";
import { RedirectIfSignedIn } from "@/features/auth/components/redirect-if-signed-in";
import { SignupForm } from "@/features/auth/components/signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("signUp") };
}

export default async function SignupPage({
  searchParams,
}: Pick<PageProps<"/signup">, "searchParams">) {
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("signUpTitle")} subtitle={t("signUpSubtitle")}>
      <Suspense fallback={<AuthFormSkeleton fields={3} hint />}>
        {/* "Create a free invite" on the landing page leads here: a signed-in host goes
            straight to the new-event form. */}
        <RedirectIfSignedIn fallback="/dashboard/events/new" searchParams={searchParams} />
        <SignupForm turnstileSiteKey={env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
      </Suspense>
    </AuthCard>
  );
}
