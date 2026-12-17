"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { Spinner } from "@/components/ui/spinner";
import { FIELD_LIMITS } from "@/config/limits";
import { invitePrimaryButton } from "@/features/rsvp/components/invite-buttons";
import { useServerCall } from "@/lib/use-server-call";
import { postCommentAction } from "../actions";

const fieldClass =
  "invite-input min-h-24 w-full resize-none rounded-2xl border px-4 py-3 text-base outline-none transition-[border-color,box-shadow]";
export const inviteErrorClass = "text-[color-mix(in_oklab,#e5484d_75%,var(--invite-fg))] text-sm";

/** Where a guest who answered writes on the wall. Ctrl or Cmd + Enter posts too. */
export function CommentComposer({ eventId }: { eventId: string }) {
  const t = useTranslations("comments");
  const call = useServerCall();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const left = FIELD_LIMITS.commentMaxLength - body.length;

  const send = () => {
    if (pending) return;
    if (body.trim() === "") {
      setError(t("errorEmpty"));
      field.current?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await call(() => postCommentAction({ eventId, body }));
      if (!result.ok) {
        setError(result.error.fieldErrors?.body ?? result.error.message);
        field.current?.focus();
        return;
      }
      setBody("");
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor={`${id}-body`} className="font-semibold text-sm">
        {t("label")}
      </label>
      <textarea
        ref={field}
        id={`${id}-body`}
        rows={2}
        value={body}
        maxLength={FIELD_LIMITS.commentMaxLength}
        placeholder={t("placeholder")}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error ${id}-count` : `${id}-count`}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            send();
          }
        }}
        className={fieldClass}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className={inviteErrorClass}>
          {error}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <p id={`${id}-count`} className="text-invite-muted text-xs tabular-nums">
          {t("charactersLeft", { count: left })}
        </p>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={invitePrimaryButton}
        >
          {pending ? <Spinner className="size-4" /> : null}
          {t("post")}
        </button>
      </div>
    </form>
  );
}
