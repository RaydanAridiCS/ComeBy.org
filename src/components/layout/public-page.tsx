import type { ReactNode } from "react";
import { bricolage } from "@/app/brand-font";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

/** The width every public page shares with its header and footer. */
export const publicContainer = "mx-auto w-full max-w-7xl px-4 sm:px-6";

/** The frame of the public pages: brand font, header, main and footer. */
export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <div className={`${bricolage.variable} contents`}>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 overflow-x-clip">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
