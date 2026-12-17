"use client";

import { Check, HelpCircle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ThemeBackdrop, ThemeHeroArt } from "@/themes/decorations";
import { THEME_TOKENS, themeStyle } from "@/themes/index";
import { useMaker } from "../maker-store";

type Answer = "going" | "maybe" | "notGoing";

const ANSWERS: { value: Answer; icon: typeof Check; badge: "success" | "warning" | "secondary" }[] =
  [
    { value: "going", icon: Check, badge: "success" },
    { value: "maybe", icon: HelpCircle, badge: "warning" },
    { value: "notGoing", icon: X, badge: "secondary" },
  ];

/** The people already on the list. The numbers are counted from these, never written down. */
const GUESTS: { key: "guest1" | "guest2" | "guest3" | "guest4"; answer: Answer }[] = [
  { key: "guest1", answer: "going" },
  { key: "guest2", answer: "maybe" },
  { key: "guest3", answer: "going" },
  { key: "guest4", answer: "notGoing" },
];

const badgeOf = (answer: Answer) =>
  ANSWERS.find((option) => option.value === answer)?.badge ?? "secondary";

/**
 * The product in one move: tap an answer on the guest's side and the host's list changes.
 * It shows the visitor's own event name and look when they have started one. Nothing is sent.
 */
export function LiveDemo() {
  const t = useTranslations();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const theme = useMaker((state) => state.picked) ?? "confetti";
  const typed = useDeferredValue(useMaker((state) => state.title).trim());
  const title = typed || t(`themes.${theme}.sampleTitle`);
  const count = (value: Answer) =>
    GUESTS.filter((guest) => guest.answer === value).length + (answer === value ? 1 : 0);

  return (
    <div className="grid items-stretch gap-x-6 gap-y-10 lg:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-4">
        <h3 className="heading text-xl">{t("landing.demoGuestTitle")}</h3>
        <div
          className="invite-page relative isolate flex flex-1 items-center justify-center overflow-hidden rounded-3xl p-5 sm:p-10"
          style={themeStyle(theme)}
        >
          <ThemeBackdrop theme={theme} />
          <div
            data-surface={THEME_TOKENS[theme].surface}
            className="invite-card relative w-full max-w-sm overflow-hidden rounded-3xl"
          >
            <ThemeHeroArt
              theme={theme}
              date={{ day: "7", month: "Nov", weekday: "Saturday" }}
              className="aspect-[20/8] w-full"
            />
            <div className="flex flex-col gap-4 p-5">
              <p className="invite-heading line-clamp-2 pb-[0.14em] text-[1.75rem] leading-[1.05]">
                {title}
              </p>
              <fieldset>
                <legend className="mb-2.5 font-semibold">{t("rsvp.title")}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {ANSWERS.map(({ value, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={answer === value}
                      onClick={() => setAnswer(value)}
                      className={cn(
                        "invite-focus press flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 font-semibold text-[0.9375rem]",
                        answer === value
                          ? "bg-invite-accent text-invite-accent-fg"
                          : "invite-chip hover:brightness-[0.97]",
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                      {t(`rsvp.${value}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
        </div>
      </section>

      <section className="flex min-w-0 flex-col gap-4">
        <h3 className="heading text-xl">{t("landing.demoHostTitle")}</h3>
        <div className="flex flex-1 flex-col overflow-hidden rounded-3xl border bg-card">
          <dl className="grid grid-cols-3 divide-x border-b rtl:divide-x-reverse">
            {ANSWERS.map(({ value }) => (
              <div key={value} className="flex flex-col gap-1 px-4 py-4 sm:px-6 sm:py-5">
                <dt className="font-medium text-muted-foreground text-sm">{t(`rsvp.${value}`)}</dt>
                <dd className="heading text-5xl leading-none tabular-nums sm:text-6xl">
                  <AnimatedNumber value={count(value)} />
                </dd>
              </div>
            ))}
          </dl>
          <ul className="flex flex-col divide-y px-4 sm:px-6">
            <li className="flex min-h-16 items-center gap-3 py-3">
              {answer ? (
                <span key={answer} className="flex min-w-0 flex-1 animate-rise items-center gap-3">
                  <span className="font-semibold">{t("landing.demoYou")}</span>
                  <Badge variant={badgeOf(answer)}>{t(`rsvp.${answer}`)}</Badge>
                  <span className="ms-auto text-muted-foreground text-sm">
                    {t("landing.demoJustNow")}
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground">{t("landing.demoWaiting")}</span>
              )}
            </li>
            {GUESTS.map((guest) => (
              <li key={guest.key} className="flex min-h-16 flex-wrap items-center gap-x-3 py-3">
                <span className="font-semibold">{t(`landing.demo.${guest.key}.name`)}</span>
                <Badge variant={badgeOf(guest.answer)}>{t(`rsvp.${guest.answer}`)}</Badge>
                <span className="min-w-0 text-muted-foreground">
                  {t(`landing.demo.${guest.key}.message`)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <output className="sr-only">
          {answer
            ? t("landing.demoStatus", { answer: t(`rsvp.${answer}`), count: count("going") })
            : ""}
        </output>
      </section>
    </div>
  );
}
