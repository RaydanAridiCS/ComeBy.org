"use client";

import { Check, HelpCircle, Hourglass, type LucideIcon, Pencil, Plus, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  Controller,
  type DefaultValues,
  type FieldPath,
  type Resolver,
  useForm,
  useWatch,
} from "react-hook-form";
import type { Country } from "react-phone-number-input";
import { fieldA11y } from "@/components/forms/field-a11y";
import { useFocusFirstInvalid } from "@/components/forms/use-focus-first-invalid";
import { useRovingRadio } from "@/components/forms/use-roving-radio";
import { useTranslateError } from "@/components/forms/use-translate-error";
import { useTurnstile } from "@/components/forms/use-turnstile";
import { Spinner } from "@/components/ui/spinner";
import { LIMITS } from "@/config/limits";
import type { CustomQuestion } from "@/db/schema";
import { useServerCall } from "@/lib/use-server-call";
import { cn } from "@/lib/utils";
import { submitRsvpAction } from "../actions";
import type { RsvpFormInput, RsvpOutcome, RsvpStatusValue } from "../schema";
import { GuestDataControls } from "./guest-data-controls";
import { invitePrimaryButton, inviteSecondaryButton } from "./invite-buttons";
import { RsvpJumpBar } from "./rsvp-jump-bar";
import { RsvpTicket, ticketStampClass } from "./rsvp-ticket";

export type RsvpEventSettings = {
  eventId: string;
  title: string;
  hostName: string;
  /** The event's day and time, for the bar that points to the form. */
  dateLabel: string;
  /** The host lists going guests by name on the invite. */
  namesShown: boolean;
  phoneMode: "required" | "optional" | "hidden";
  allowMessage: boolean;
  allowPlusOnes: boolean;
  maxPlusOnes: number;
  /** Spots still free; `"some"` when the host hides the number, null without a limit. */
  spotsLeft: number | "some" | null;
  questions: CustomQuestion[];
  /** The theme's confetti colours for the "You're in!" burst. */
  confettiColors: string[];
};

/** What the guest sent, and what it turned into (a "going" may have to wait for a spot). */
type SavedResponse = { values: RsvpFormInput; outcome: RsvpOutcome };

const EMPTY_RESPONSE: DefaultValues<RsvpFormInput> = {
  status: undefined,
  name: "",
  phone: "",
  email: "",
  message: "",
  plusOnes: 0,
  answers: {},
};

type Props = {
  settings: RsvpEventSettings;
  existing: SavedResponse | null;
  turnstileSiteKey: string | undefined;
  /** Rendered with the success message and the "your response" summary (add-to-calendar). */
  afterSuccess?: ReactNode;
};

const inputClass =
  "invite-input h-12 w-full rounded-2xl border px-4 text-base outline-none transition-[border-color,box-shadow]";

/*
 * The heavy parts of the form load on demand, so the invite paints fast on slow
 * phones: the phone field and bot check once the guest picks a status,
 * validation (zod) on the first check, and the celebration after a response.
 */
const PhoneInput = dynamic(() => import("react-phone-number-input/input"), {
  ssr: false,
  loading: () => <span className={`${inputClass} block`} aria-hidden="true" />,
});
const Turnstile = dynamic(
  () => import("@/components/forms/turnstile").then((module) => module.Turnstile),
  {
    ssr: false,
  },
);
// The success moment is the only part that needs the animation library.
const RsvpSuccess = dynamic(() => import("./rsvp-success").then((module) => module.RsvpSuccess), {
  ssr: false,
});

const lazyResolver: Resolver<RsvpFormInput> = async (values, context, options) => {
  const [{ zodResolver }, { rsvpFormSchema }] = await Promise.all([
    import("@hookform/resolvers/zod"),
    import("../schema"),
  ]);
  return zodResolver(rsvpFormSchema)(values, context, options);
};
const errorClass = "text-[color-mix(in_oklab,#e5484d_75%,var(--invite-fg))] text-sm";
const STATUS_ICONS: Record<RsvpOutcome, LucideIcon> = {
  going: Check,
  maybe: HelpCircle,
  not_going: X,
  waitlisted: Hourglass,
};

/** Best guess of the guest's country for phone formatting, from the browser language. */
function guessCountry(): Country | undefined {
  if (typeof navigator === "undefined") return undefined;
  for (const language of navigator.languages ?? [navigator.language]) {
    const region = language.split("-")[1]?.toUpperCase();
    if (region && /^[A-Z]{2}$/.test(region)) return region as Country;
  }
  return undefined;
}

function Label({
  htmlFor,
  id,
  children,
  optional,
}: {
  htmlFor?: string;
  id?: string;
  children: ReactNode;
  optional?: string;
}) {
  const className = "font-semibold text-sm";
  const content = (
    <>
      {children}
      {optional ? <span className="ms-1 font-normal text-invite-muted">({optional})</span> : null}
    </>
  );
  return htmlFor ? (
    <label htmlFor={htmlFor} id={id} className={className}>
      {content}
    </label>
  ) : (
    <p id={id} className={className}>
      {content}
    </p>
  );
}

/** A field's error. `role="alert"` makes a screen reader say it when it appears. */
function ErrorText({ id, children }: { id: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className={errorClass}>
      {children}
    </p>
  );
}

/** Whether the calendar is worth offering: not to someone who can't come or has no spot yet. */
function mayCome(outcome: RsvpOutcome) {
  return outcome === "going" || outcome === "maybe";
}

/** The radio a roving group lets Tab reach: the chosen one, or the first. */
function focusableOption(group: HTMLElement | null) {
  return group?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]') ?? null;
}

/** The guest's response form: tap a status, type a name, done. */
export function RsvpForm({ settings, existing, turnstileSiteKey, afterSuccess }: Props) {
  const t = useTranslations("rsvp");
  const call = useServerCall();
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const plusLabelId = useId();
  const plusErrorId = useId();
  const [pending, startTransition] = useTransition();
  const [view, setView] = useState<"form" | "summary" | "done" | "deleted">(
    existing ? "summary" : "form",
  );
  const [submitted, setSubmitted] = useState<{ status: RsvpOutcome; emailed: boolean } | null>(
    null,
  );
  // The response as the server has it: from an earlier visit, or the one just sent.
  const [saved, setSaved] = useState<SavedResponse | null>(existing);
  const [formError, setFormError] = useState<string | null>(null);
  const turnstile = useTurnstile(turnstileSiteKey);
  const [country] = useState(guessCountry);
  // The optional fields start closed, unless an earlier answer filled one in.
  const [moreOpen, setMoreOpen] = useState(() => {
    const earlier = existing?.values;
    return Boolean(
      earlier &&
        (earlier.message ||
          earlier.email ||
          (settings.phoneMode === "optional" && earlier.phone) ||
          settings.questions.some(
            (question) => !question.required && earlier.answers?.[question.id],
          )),
    );
  });

  const form = useForm<RsvpFormInput>({
    resolver: lazyResolver,
    defaultValues: existing?.values ?? EMPTY_RESPONSE,
    // Focus is handled below, so it also works for the phone field and for server errors.
    shouldFocusError: false,
  });
  const { control, register, formState, setError, setValue } = form;
  const { errors } = formState;
  const formRef = useRef<HTMLFormElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  // Where focus goes once the next view has rendered.
  const focusNext = useRef<"picker" | "change" | null>(null);
  const focusFirstInvalid = useFocusFirstInvalid(formRef);
  const nameField = fieldA11y("rsvp-name", { invalid: Boolean(errors.name) });
  const phoneField = fieldA11y("rsvp-phone", { invalid: Boolean(errors.phone) });
  const emailField = fieldA11y("rsvp-email", { invalid: Boolean(errors.email), hint: true });
  const status = useWatch({ control, name: "status" });
  const plusOnes = useWatch({ control, name: "plusOnes" }) ?? 0;

  // With a guest limit: what "going" means for this guest right now. The server decides for
  // real when they send it; this only lets the form say what to expect.
  const { spotsLeft } = settings;
  const waiting = saved?.outcome === "waitlisted";
  const held = saved?.outcome === "going" ? 1 + (saved.values.plusOnes ?? 0) : 0;
  const full = spotsLeft === 0 && held === 0;
  const wanted = 1 + (settings.allowPlusOnes ? plusOnes : 0);
  // A guest who has a spot hears it before sending, too, when the people they add don't fit.
  const tooMany =
    typeof spotsLeft === "number" && (spotsLeft > 0 || held > 0) && wanted > spotsLeft + held;
  const willWait = status === "going" && held === 0 && (full || tooMany);

  const statusLabel = (value: RsvpOutcome) =>
    value === "going"
      ? t("going")
      : value === "maybe"
        ? t("maybe")
        : value === "waitlisted"
          ? waiting
            ? t("onWaitlist")
            : t("joinWaitlist")
          : t("notGoing");
  /** The first button stands for the waitlist while the event is full. */
  const choice = (value: RsvpStatusValue): RsvpOutcome =>
    value === "going" && full ? "waitlisted" : value;
  const statusValues: RsvpStatusValue[] = ["going", "maybe", "not_going"];
  const selectStatus = (value: RsvpStatusValue) =>
    setValue("status", value, { shouldValidate: true });
  const statusRadio = useRovingRadio(statusValues, status, selectStatus);

  /** The picker's focusable option: the chosen answer, or the first one. */
  const pickerOption = () => focusableOption(pickerRef.current);

  // After each render: if a view change asked for focus, the new view is on screen now.
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    if (target === "picker") focusableOption(pickerRef.current)?.focus();
    if (target === "change") changeRef.current?.focus();
  });

  const showForm = () => {
    focusNext.current = "picker";
    setView("form");
  };
  /** Back to the summary without sending anything: the form forgets any edits. */
  const keepAnswer = () => {
    if (saved) form.reset(saved.values);
    setFormError(null);
    focusNext.current = "change";
    setView("summary");
  };
  /** From the bar at the bottom: bring the form into view and put focus on the answers. */
  const jumpToForm = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    formRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    pickerOption()?.focus({ preventScroll: true });
  };

  const plusOneOptions = Array.from(
    { length: Math.min(settings.maxPlusOnes, LIMITS.maxPlusOnesPerGuest) + 1 },
    (_, count) => count,
  );
  const selectPlusOnes = (count: number) => {
    setValue("plusOnes", count);
    form.clearErrors("plusOnes");
  };
  const plusRadio = useRovingRadio(plusOneOptions, plusOnes, selectPlusOnes);

  /**
   * The phone field turns an unfinished number into an empty value. When the guest typed
   * digits and the value is empty, say so instead of quietly sending no number.
   */
  const flagUnfinishedPhone = () => {
    const input = document.getElementById(phoneField.control.id);
    const typed = input instanceof HTMLInputElement && /\d/.test(input.value);
    if (!typed || form.getValues("phone")) return false;
    setError("phone", { message: "rsvp.phoneInvalid" });
    return true;
  };

  const submit = form.handleSubmit(
    (values) => {
      if (flagUnfinishedPhone()) {
        focusFirstInvalid();
        return;
      }
      send(values);
    },
    () => {
      flagUnfinishedPhone();
      focusFirstInvalid();
    },
  );
  const onSubmit = (event: FormEvent<HTMLFormElement>) => submit(event);

  const send = (values: RsvpFormInput) => {
    setFormError(null);
    startTransition(async () => {
      const turnstileToken = (await turnstile.take()) ?? undefined;
      const result = await call(() =>
        submitRsvpAction({ eventId: settings.eventId, values, turnstileToken }),
      );
      if (!result.ok) {
        for (const [path, message] of Object.entries(result.error.fieldErrors ?? {})) {
          setError(path.replace(/^values\./, "") as FieldPath<RsvpFormInput>, { message });
        }
        setFormError(result.error.message);
        focusFirstInvalid();
        return;
      }
      const outcome = result.data.status;
      setSubmitted({ status: outcome, emailed: result.data.emailed });
      setSaved({ values, outcome });
      form.reset(values);
      setView("done");
    });
  };

  const onDeleted = () => {
    form.reset(EMPTY_RESPONSE);
    setSubmitted(null);
    setSaved(null);
    setView("deleted");
  };

  const declining = status === "not_going";
  // Someone who can't come isn't asked the host's questions (the server ignores them too).
  const questions = declining ? [] : settings.questions;
  const requiredQuestions = questions.filter((question) => question.required);
  const optionalQuestions = questions.filter((question) => !question.required);

  function renderPhone() {
    return (
      <div className="flex flex-col gap-1.5">
        <Label
          htmlFor={phoneField.control.id}
          optional={
            settings.phoneMode === "optional" ? tCommon("optional").toLowerCase() : undefined
          }
        >
          {t("phone")}
        </Label>
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <PhoneInput
              {...phoneField.control}
              autoComplete="tel"
              className={inputClass}
              // Without a known country the field takes international numbers
              // ("+…"); the formatting props only apply with a country.
              {...(country ? { defaultCountry: country } : {})}
              value={field.value || undefined}
              onChange={(value) => field.onChange(value ?? "")}
              onBlur={field.onBlur}
            />
          )}
        />
        <ErrorText id={phoneField.errorId}>{translateError(errors.phone?.message)}</ErrorText>
      </div>
    );
  }

  function renderQuestion(question: CustomQuestion) {
    const error = (errors.answers as Record<string, { message?: string }> | undefined)?.[
      question.id
    ];
    const answerField = fieldA11y(`rsvp-q-${question.id}`, {
      invalid: Boolean(error),
    });
    return (
      <div key={question.id} className="flex flex-col gap-1.5">
        <Label
          htmlFor={answerField.control.id}
          optional={question.required ? undefined : tCommon("optional").toLowerCase()}
        >
          {question.label}
        </Label>
        {question.type === "choice" ? (
          <select
            {...answerField.control}
            className={cn(inputClass, "appearance-auto")}
            {...register(`answers.${question.id}`)}
          >
            <option value="">{t("choose")}</option>
            {(question.choices ?? []).map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...answerField.control}
            className={inputClass}
            maxLength={300}
            {...register(`answers.${question.id}`)}
          />
        )}
        <ErrorText id={answerField.errorId}>{translateError(error?.message)}</ErrorText>
      </div>
    );
  }

  function renderEmail() {
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={emailField.control.id} optional={tCommon("optional").toLowerCase()}>
          {t("email")}
        </Label>
        <input
          {...emailField.control}
          type="email"
          autoComplete="email"
          inputMode="email"
          className={inputClass}
          {...register("email")}
        />
        {/* The error sits right under the field; the longer hint comes after it. */}
        <ErrorText id={emailField.errorId}>{translateError(errors.email?.message)}</ErrorText>
        <p id={emailField.hintId} className="text-invite-muted text-xs leading-relaxed">
          {willWait ? t("emailHintWaitlist") : t("emailHint")}
        </p>
      </div>
    );
  }

  let content: ReactNode;

  if (view === "deleted") {
    content = (
      <div key="deleted" className="flex animate-pop flex-col items-center gap-4 text-center">
        <p className="invite-heading text-xl">{t("deletedTitle")}</p>
        <p className="text-invite-muted text-sm">{t("deletedBody")}</p>
        <button type="button" className={invitePrimaryButton} onClick={showForm}>
          {t("respondAgain")}
        </button>
      </div>
    );
  } else if (view === "done" && submitted) {
    content = (
      <RsvpSuccess
        status={submitted.status}
        emailed={submitted.emailed}
        hasEmail={Boolean(saved?.values.email)}
        hostName={settings.hostName}
        ticket={{
          title: settings.title,
          date: settings.dateLabel,
          name: saved?.values.name ?? "",
          plusOnes: saved?.values.plusOnes ?? 0,
        }}
        confettiColors={settings.confettiColors}
        afterSuccess={mayCome(submitted.status) ? afterSuccess : null}
        onChange={showForm}
      />
    );
  } else if (view === "summary" && saved) {
    const Icon = STATUS_ICONS[saved.outcome];
    content = (
      <div key="summary" className="flex animate-pop flex-col items-center gap-4 text-center">
        {saved.outcome === "going" ? (
          <RsvpTicket
            title={settings.title}
            date={settings.dateLabel}
            name={saved.values.name}
            plusOnes={saved.values.plusOnes ?? 0}
            stamp={
              <span className={ticketStampClass} aria-hidden="true">
                {statusLabel("going")}
              </span>
            }
          />
        ) : (
          <span
            className="invite-chip flex size-14 items-center justify-center rounded-full text-(--invite-accent-ink)"
            aria-hidden="true"
          >
            <Icon className="size-6" />
          </span>
        )}
        <div className="flex flex-col gap-1">
          <h2 className="font-semibold text-lg">
            {waiting
              ? t("doneWaitlistTitle")
              : t("yourResponse", { status: statusLabel(saved.outcome) })}
          </h2>
          <p className="text-invite-muted text-sm">
            {waiting
              ? saved.values.email
                ? t("waitlistBodyEmail")
                : t("waitlistBody")
              : t("doneBody", { host: settings.hostName })}{" "}
            {saved.values.email ? t("changeHintEmail") : t("changeHint")}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            ref={changeRef}
            type="button"
            className={inviteSecondaryButton}
            onClick={showForm}
          >
            <Pencil className="size-4" aria-hidden="true" />
            {t("changeResponse")}
          </button>
          {mayCome(saved.outcome) ? afterSuccess : null}
        </div>
      </div>
    );
  } else {
    const going = status === "going";
    const changing = saved !== null;
    content = (
      <form
        key="form"
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        className="flex scroll-mt-4 flex-col gap-5"
      >
        <div className="flex flex-col gap-1.5 text-center">
          <h2 className="invite-heading text-[1.75rem] leading-tight">
            {changing ? t("changeTitle") : t("title")}
          </h2>
          {full ? <p className="text-invite-muted text-pretty">{t("fullNote")}</p> : null}
        </div>
        <div
          ref={pickerRef}
          role="radiogroup"
          aria-label={changing ? t("changeTitle") : t("title")}
          className="grid grid-cols-3 gap-2"
        >
          {statusValues.map((value, index) => {
            const selected = status === value;
            const Icon = STATUS_ICONS[choice(value)];
            return (
              // biome-ignore lint/a11y/useSemanticElements: large tappable buttons beat tiny native radios on phones
              <button
                key={value}
                ref={(element) => {
                  statusRadio.refs.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={statusRadio.tabIndex(value, index)}
                onClick={() => selectStatus(value)}
                onKeyDown={(event) => statusRadio.onKeyDown(event, index)}
                className={cn(
                  "invite-focus flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 font-semibold text-[0.9375rem] leading-tight transition-[background-color,color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.94]",
                  selected
                    ? "scale-[1.03] bg-invite-accent text-invite-accent-fg shadow-md"
                    : "invite-chip hover:brightness-[0.97]",
                )}
              >
                <span
                  key={selected ? "on" : "off"}
                  className={cn("flex", selected && "animate-pop")}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {statusLabel(choice(value))}
              </button>
            );
          })}
        </div>

        {status ? (
          <div key="fields" className="animate-rise">
            <div className="flex flex-col gap-4 pt-1 pb-1">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={nameField.control.id}>{t("name")}</Label>
                <input
                  {...nameField.control}
                  autoComplete="name"
                  className={inputClass}
                  placeholder={t("namePlaceholder")}
                  {...register("name")}
                />
                <ErrorText id={nameField.errorId}>{translateError(errors.name?.message)}</ErrorText>
              </div>

              {settings.phoneMode === "required" ? renderPhone() : null}

              {going && settings.allowPlusOnes ? (
                <div className="flex flex-col gap-2">
                  <Label id={plusLabelId}>{t("plusOnes")}</Label>
                  <div
                    role="radiogroup"
                    aria-labelledby={plusLabelId}
                    aria-describedby={errors.plusOnes ? plusErrorId : undefined}
                    aria-invalid={errors.plusOnes ? true : undefined}
                    // Where focus goes when the server says there's no room for that many.
                    tabIndex={-1}
                    className="flex flex-wrap gap-2"
                  >
                    {plusOneOptions.map((count, index) => {
                      const selected = plusOnes === count;
                      return (
                        // biome-ignore lint/a11y/useSemanticElements: chip buttons are faster to tap than a select
                        <button
                          key={count}
                          ref={(element) => {
                            plusRadio.refs.current[index] = element;
                          }}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          tabIndex={plusRadio.tabIndex(count, index)}
                          onClick={() => selectPlusOnes(count)}
                          onKeyDown={(event) => plusRadio.onKeyDown(event, index)}
                          className={cn(
                            "invite-focus h-11 min-w-11 rounded-full px-4 font-semibold text-sm transition-[background-color,color,transform] duration-200 active:scale-95",
                            selected
                              ? "bg-invite-accent text-invite-accent-fg shadow-sm"
                              : "invite-chip hover:brightness-[0.97]",
                          )}
                        >
                          {count === 0 ? t("plusOnesNone") : t("plusOnesCount", { count })}
                        </button>
                      );
                    })}
                  </div>
                  {tooMany && !errors.plusOnes ? (
                    <output className="block text-sm">
                      {held > 0
                        ? t("notEnoughSpots", { count: spotsLeft })
                        : t("tooManyForSpots", { count: spotsLeft })}
                    </output>
                  ) : null}
                  <ErrorText id={plusErrorId}>{translateError(errors.plusOnes?.message)}</ErrorText>
                </div>
              ) : null}

              {willWait ? renderEmail() : null}

              {requiredQuestions.map(renderQuestion)}

              <details
                open={moreOpen}
                onToggle={(event) => setMoreOpen(event.currentTarget.open)}
                className="group flex flex-col [&_summary::-webkit-details-marker]:hidden"
              >
                <summary className="invite-focus invite-chip flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 font-semibold text-(--invite-accent-ink) text-sm transition hover:brightness-95">
                  <Plus
                    className="size-4 shrink-0 transition-transform group-open:rotate-45"
                    aria-hidden="true"
                  />
                  {t("more")}
                </summary>
                <div className="flex flex-col gap-4 pt-4">
                  {settings.phoneMode === "optional" ? renderPhone() : null}
                  {optionalQuestions.map(renderQuestion)}
                  {settings.allowMessage ? (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="rsvp-message" optional={tCommon("optional").toLowerCase()}>
                        {t("message")}
                      </Label>
                      <textarea
                        id="rsvp-message"
                        rows={2}
                        maxLength={LIMITS.guestMessageMaxLength}
                        className={cn(inputClass, "h-auto min-h-20 resize-none py-3")}
                        placeholder={
                          status === "going"
                            ? t("messagePlaceholderGoing")
                            : status === "maybe"
                              ? t("messagePlaceholderMaybe")
                              : t("messagePlaceholderNotGoing")
                        }
                        {...register("message")}
                      />
                    </div>
                  ) : null}
                  {/* Someone about to wait for a spot is asked for it above, out in the open. */}
                  {willWait ? null : renderEmail()}
                </div>
              </details>

              <Turnstile {...turnstile.widget} />

              {formError ? (
                <p
                  role="alert"
                  className={cn(
                    errorClass,
                    "rounded-2xl bg-[color-mix(in_oklab,#e5484d_12%,transparent)] px-4 py-3",
                  )}
                >
                  {formError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={pending}
                className="invite-focus flex h-14 items-center justify-center gap-2 rounded-2xl bg-invite-accent font-semibold text-base text-invite-accent-fg shadow-lg transition-[filter,opacity,transform] duration-200 hover:brightness-105 active:scale-[0.98] disabled:opacity-70"
              >
                {pending ? <Spinner /> : null}
                {pending
                  ? t("submitting")
                  : willWait && !waiting
                    ? t("submitWaitlist")
                    : changing
                      ? t("update")
                      : t("submit")}
              </button>
              {changing ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={keepAnswer}
                  className={cn(inviteSecondaryButton, "self-center disabled:opacity-70")}
                >
                  {t("keepAnswer")}
                </button>
              ) : null}
              <p className="text-center text-invite-muted text-xs">
                {settings.namesShown ? t("privacyNoteNames") : t("privacyNote")}
              </p>
            </div>
          </div>
        ) : null}
      </form>
    );
  }

  return (
    <>
      {content}
      {/* Only for someone who hasn't answered yet: a guest who has knows where the form is. */}
      {view === "form" && !saved ? (
        <RsvpJumpBar target={pickerRef} dateLabel={settings.dateLabel} onJump={jumpToForm} />
      ) : null}
      {saved && view !== "deleted" ? (
        <GuestDataControls eventId={settings.eventId} onDeleted={onDeleted} />
      ) : null}
    </>
  );
}
