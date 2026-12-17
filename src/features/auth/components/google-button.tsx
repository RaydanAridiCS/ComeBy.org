"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useTranslateError } from "@/components/forms/use-translate-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { env } from "@/env";
import { authErrorKey, signIn } from "@/lib/auth-client";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

/**
 * "Continue with Google". Hidden unless Google sign-in is configured. `newUserNext` is where an
 * account Google has only just created goes instead of `next`.
 */
export function GoogleButton({ next, newUserNext }: { next: string; newUserNext: string }) {
  const t = useTranslations("auth");
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const { error } = await signIn.social({
            provider: "google",
            callbackURL: next,
            newUserCallbackURL: newUserNext,
            errorCallbackURL: "/login",
          });
          // On success the browser is already leaving for Google; keep the spinner.
          if (!error) return;
          setPending(false);
          setError(translateError(authErrorKey(error)) ?? null);
        }}
      >
        {pending ? <Spinner /> : <GoogleIcon />}
        {t("continueWithGoogle")}
      </Button>
      {error ? (
        <p role="alert" className="text-center text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-3 text-muted-foreground text-sm">
        <span className="h-px flex-1 bg-border" />
        <span>{tCommon("or")}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
    </>
  );
}
