import type { CSSProperties, ReactNode } from "react";
import { publicContainer } from "@/components/layout/public-page";
import { cn } from "@/lib/utils";
import { InviteMaker, MakerPoster } from "./invite-maker";

const second = { "--i": 1 } as CSSProperties;

/**
 * The top of the landing page and the occasion pages: a working invite maker, not a picture of
 * one. The cobalt area is the same in both modes. Needs a MakerProvider around it.
 */
export function MakerHero({ title, intro }: { title: ReactNode; intro?: string }) {
  return (
    <section className="always-light overflow-hidden bg-block text-block-foreground">
      <div
        className={cn(
          publicContainer,
          "grid gap-x-14 gap-y-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pt-16 xl:grid-cols-[minmax(0,1fr)_27rem]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-9 lg:gap-12 lg:pb-16">
          <div className="flex flex-col gap-6">
            {/* Moves in without fading: it's the page's largest text (see animate-settle). */}
            <h1 className="heading animate-settle text-display">{title}</h1>
            {intro ? <p className="max-w-xl text-pretty text-xl">{intro}</p> : null}
          </div>
          <div className="animate-settle" style={second}>
            <InviteMaker />
          </div>
        </div>
        {/* Runs off the bottom edge, like a poster that is larger than its wall. */}
        <div className="-mb-28 lg:-mb-32">
          <MakerPoster />
        </div>
      </div>
    </section>
  );
}
