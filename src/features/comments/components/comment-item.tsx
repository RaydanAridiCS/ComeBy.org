"use client";

import { Flag, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { useServerCall } from "@/lib/use-server-call";
import { deleteMyCommentAction, reportCommentAction } from "../actions";
import { inviteErrorClass } from "./comment-composer";

export type CommentItemProps = {
  eventId: string;
  id: string;
  name: string;
  byHost: boolean;
  /** Already formatted in the event's time zone. */
  when: string;
  dateTime: string;
  body: string;
  /** Avatar colours from the theme: background, text. */
  tone: readonly [string, string];
  mine: boolean;
  /** Where focus goes once this comment is gone. */
  headingId: string;
};

const smallButton =
  "invite-focus inline-flex min-h-11 items-center rounded-full px-2 font-semibold text-sm";

/**
 * One comment on the wall. The guest who wrote it can delete it; anyone else can report it.
 * Both ask once more, in place, before doing it.
 */
export function CommentItem(props: CommentItemProps) {
  const { eventId, id, name, byHost, when, dateTime, body, tone, mine, headingId } = props;
  const t = useTranslations("comments");
  const call = useServerCall();
  const [step, setStep] = useState<"idle" | "confirm" | "reported">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Into the question when it opens, back to the button when it's dismissed.
  useEffect(() => {
    if (step === "confirm") confirmButton.current?.focus();
    else if (step === "idle" && wasOpen.current) trigger.current?.focus();
    wasOpen.current = step === "confirm";
  }, [step]);

  const confirm = () => {
    setError(null);
    startTransition(async () => {
      const result = await call(() =>
        mine ? deleteMyCommentAction({ eventId, commentId: id }) : reportCommentAction(id),
      );
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      if (mine) {
        document.getElementById(headingId)?.focus();
      } else {
        wasOpen.current = false;
        setStep("reported");
      }
    });
  };

  return (
    <li className="flex gap-3">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-full font-bold text-sm"
        style={{ background: tone[0], color: tone[1] }}
        aria-hidden="true"
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
            <span className="break-words font-semibold">{name}</span>
            {byHost ? (
              <span className="font-semibold text-(--invite-accent-ink) text-xs">{t("host")}</span>
            ) : null}
            <time dateTime={dateTime} className="text-invite-muted text-xs">
              {when}
            </time>
          </p>
          {step === "idle" ? (
            <button
              ref={trigger}
              type="button"
              onClick={() => setStep("confirm")}
              aria-label={mine ? t("deleteLabel") : t("reportLabel", { name })}
              // A 44 px target that takes no more room than the line beside it.
              className="invite-focus -my-3 -me-3 flex size-11 shrink-0 items-center justify-center rounded-full text-invite-muted transition hover:text-(--invite-fg)"
            >
              {mine ? (
                <Trash2 className="size-4" aria-hidden="true" />
              ) : (
                <Flag className="size-4" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
        <p className="whitespace-pre-line break-words">{body}</p>
        {step === "confirm" ? (
          <div className="invite-chip mt-1 flex flex-col gap-1 rounded-2xl px-3 py-2">
            <p className="text-sm">{mine ? t("deleteConfirm") : t("reportConfirm")}</p>
            {error ? (
              <p role="alert" className={inviteErrorClass}>
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-1">
              <button
                ref={confirmButton}
                type="button"
                onClick={confirm}
                disabled={pending}
                aria-busy={pending || undefined}
                className={`${smallButton} text-(--invite-accent-ink)`}
              >
                {mine ? t("delete") : t("report")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep("idle");
                }}
                className={`${smallButton} text-invite-muted`}
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : null}
        {step === "reported" ? (
          <output className="block text-invite-muted text-xs">{t("reported")}</output>
        ) : null}
      </div>
    </li>
  );
}
