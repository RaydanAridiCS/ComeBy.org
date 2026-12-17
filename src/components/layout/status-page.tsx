import type { ReactNode } from "react";
import { bricolageLazy } from "@/app/brand-font-lazy";
import { Logo } from "@/components/brand/logo";

/**
 * A whole-page frame for a `StatusMessage` shown outside the dashboard: the logo and the
 * brand heading font. It uses the font without a preload (`brand-font-lazy.ts`), so the invite page a guest opens never downloads it.
 */
export function StatusPage({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className={`${bricolageLazy.variable} flex flex-1 flex-col items-center justify-center gap-6 px-5 py-20 text-center`}
    >
      <Logo className="mb-6" />
      {children}
    </main>
  );
}
