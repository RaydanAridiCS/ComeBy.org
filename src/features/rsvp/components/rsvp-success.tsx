"use client";

import { Check, HelpCircle, Hourglass, Pencil } from "lucide-react";
import { domAnimation, LazyMotion, MotionConfig, m } from "motion/react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { EASE_OUT, SPRING_PRESS } from "@/lib/motion";
import type { RsvpOutcome } from "../schema";
import { Celebration } from "./celebration";
import { inviteSecondaryButton } from "./invite-buttons";
import { RsvpTicket, ticketStampClass } from "./rsvp-ticket";

/**
 * The moment after a guest responds: a ticket that gets stamped for "going", a plain thank-you
 * otherwise. Loaded on demand (it's the only part of the invite that needs the animation library).
 */
export function RsvpSuccess({
  status,
  emailed,
  hasEmail,
  hostName,
  ticket,
  confettiColors,
  afterSuccess,
  onChange,
}: {
  status: RsvpOutcome;
  emailed: boolean;
  /** Whether we can write to them when they get a spot. */
  hasEmail: boolean;
  hostName: string;
  ticket: { title: string; date: string; name: string; plusOnes: number };
  confettiColors: string[];
  afterSuccess?: ReactNode;
  onChange: () => void;
}) {
  const t = useTranslations("rsvp");
  const title =
    status === "going"
      ? t("doneGoingTitle")
      : status === "maybe"
        ? t("doneMaybeTitle")
        : status === "waitlisted"
          ? t("doneWaitlistTitle")
          : t("doneNotGoingTitle", { host: hostName });
  // A plain check for "can't go" too: they did the host a favour by saying so.
  const Icon = status === "maybe" ? HelpCircle : status === "waitlisted" ? Hourglass : Check;
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The form was taller than this, so the page may have jumped: bring the result into view
  // and move focus to it, which also has a screen reader read it out.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rootRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <m.div
          ref={rootRef}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
          className="relative flex flex-col items-center gap-4 py-4 text-center"
        >
          {status === "going" ? <Celebration colors={confettiColors} /> : null}
          {status === "going" ? (
            <m.div
              initial={{ y: 28, rotate: 5 }}
              animate={{ y: 0, rotate: -1.5 }}
              transition={SPRING_PRESS}
              className="flex w-full justify-center"
            >
              <RsvpTicket
                {...ticket}
                stamp={
                  // Lands like a rubber stamp: large, then down hard.
                  <m.span
                    initial={{ scale: 2.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.22, delay: 0.35, ease: "easeIn" }}
                    className={ticketStampClass}
                    aria-hidden="true"
                  >
                    {t("going")}
                  </m.span>
                }
              />
            </m.div>
          ) : (
            <m.span
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ ...SPRING_PRESS, delay: 0.05 }}
              className="invite-chip relative flex size-18 items-center justify-center rounded-full text-(--invite-accent-ink)"
              aria-hidden="true"
            >
              <Icon className="size-8" />
            </m.span>
          )}
          <div className="flex flex-col gap-1.5">
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="invite-heading text-[1.75rem] leading-tight outline-none"
            >
              {title}
            </h2>
            <p className="text-invite-muted">
              {status !== "waitlisted"
                ? t("doneBody", { host: hostName })
                : hasEmail
                  ? t("waitlistBodyEmail")
                  : t("waitlistBody")}
            </p>
            <p className="text-invite-muted text-sm">
              {emailed ? t("editLinkSent") : t("changeHint")}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className={inviteSecondaryButton} onClick={onChange}>
              <Pencil className="size-4" aria-hidden="true" />
              {t("changeResponse")}
            </button>
            {afterSuccess}
          </div>
        </m.div>
      </MotionConfig>
    </LazyMotion>
  );
}
