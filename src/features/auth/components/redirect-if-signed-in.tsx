import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { safeNext } from "../safe-next";

/**
 * On the sign-in and sign-up pages: a host who is already signed in goes on to `next`, or to
 * `fallback`, instead of seeing a form they don't need. Reads the session, so it renders
 * inside the page's <Suspense>, next to the form.
 */
export async function RedirectIfSignedIn({
  fallback,
  searchParams,
}: {
  fallback: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) return null;
  const { next } = await searchParams;
  redirect(safeNext(typeof next === "string" ? next : undefined, fallback));
}
