"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog, outcomeOf } from "@/components/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_LIMITS } from "@/config/limits";
import {
  deleteCommentAction,
  postHostCommentAction,
  setCommentHiddenAction,
} from "@/features/comments/actions";
import { formatTimestamp } from "@/lib/dates";
import { useServerCall } from "@/lib/use-server-call";
import type { DashboardComment, DashboardData } from "../dto";

/** The host writes on their own wall. */
function HostComposer({ eventId }: { eventId: string }) {
  const t = useTranslations("eventDashboard");
  const tComments = useTranslations("comments");
  const call = useServerCall();
  const queryClient = useQueryClient();
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = () => {
    if (pending) return;
    if (body.trim() === "") {
      setError(tComments("errorEmpty"));
      field.current?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await call(() => postHostCommentAction({ eventId, body }));
      if (!result.ok) {
        setError(result.error.fieldErrors?.body ?? result.error.message);
        field.current?.focus();
        return;
      }
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["event-dashboard", eventId] });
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
      <label htmlFor={`${id}-body`} className="font-medium text-sm">
        {t("commentsWrite")}
      </label>
      <Textarea
        ref={field}
        id={`${id}-body`}
        rows={2}
        value={body}
        maxLength={FIELD_LIMITS.commentMaxLength}
        placeholder={t("commentsPlaceholder")}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error ${id}-count` : `${id}-count`}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            send();
          }
        }}
        className="min-h-20 resize-none"
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <p id={`${id}-count`} className="text-muted-foreground text-xs tabular-nums">
          {tComments("charactersLeft", { count: FIELD_LIMITS.commentMaxLength - body.length })}
        </p>
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending || undefined}>
          {pending ? <Spinner /> : null}
          {tComments("post")}
        </Button>
      </div>
    </form>
  );
}

function CommentRow({
  comment,
  data,
  headingRef,
}: {
  comment: DashboardComment;
  data: DashboardData;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const t = useTranslations("eventDashboard");
  const tComments = useTranslations("comments");
  const call = useServerCall();
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const eventId = data.event.id;
  const refetch = () =>
    void queryClient.invalidateQueries({ queryKey: ["event-dashboard", eventId] });

  const toggle = (hidden: boolean) =>
    startTransition(async () => {
      const result = await call(() =>
        setCommentHiddenAction({ eventId, commentId: comment.id, hidden }),
      );
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(hidden ? t("commentHidden") : t("commentShown"));
      refetch();
    });

  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="break-words font-semibold">{comment.name}</span>
        {comment.byHost ? (
          <span className="text-muted-foreground text-xs">{t("commentYou")}</span>
        ) : null}
        <time dateTime={comment.createdAt} className="text-muted-foreground text-xs">
          {formatTimestamp(new Date(comment.createdAt), data.event.timezone)}
        </time>
        {comment.hiddenBy === "host" ? (
          <Badge variant="secondary">
            <EyeOff aria-hidden="true" />
            {t("commentHiddenByYou")}
          </Badge>
        ) : comment.hiddenBy === "reports" ? (
          <Badge variant="destructive">
            <EyeOff aria-hidden="true" />
            {t("commentHiddenByReports")}
          </Badge>
        ) : null}
      </div>
      <p
        className={`whitespace-pre-line break-words ${comment.hiddenBy ? "text-muted-foreground" : ""}`}
      >
        {comment.body}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {comment.hiddenBy === "reports" ? null : comment.hiddenBy === "host" ? (
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => toggle(false)}
            aria-label={t("commentShowLabel", { name: comment.name })}
          >
            <Eye aria-hidden="true" />
            {t("commentShow")}
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => toggle(true)}
            aria-label={t("commentHideLabel", { name: comment.name })}
          >
            <EyeOff aria-hidden="true" />
            {t("commentHide")}
          </Button>
        )}
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              size="sm"
              aria-label={t("commentDeleteLabel", { name: comment.name })}
            >
              <Trash2 aria-hidden="true" />
              {tComments("delete")}
            </Button>
          }
          variant="destructive"
          title={t("commentDeleteTitle")}
          description={t("commentDeleteBody")}
          confirmLabel={tComments("delete")}
          returnFocusTo={() => headingRef.current}
          onConfirm={async () => {
            const outcome = outcomeOf(
              await call(() => deleteCommentAction({ eventId, commentId: comment.id })),
            );
            if (outcome.ok) {
              toast.success(t("commentDeleted"));
              refetch();
            }
            return outcome;
          }}
        />
      </div>
    </li>
  );
}

/**
 * The invite's wall from the host's side: everything posted, hidden comments included, with
 * a place to write. Only there when the wall is on or still has something on it.
 */
export function CommentsCard({ data }: { data: DashboardData }) {
  const t = useTranslations("eventDashboard");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const { event, comments } = data;
  if (!event.commentsOn && comments.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-3xl border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 ref={headingRef} id={headingId} tabIndex={-1} className="heading text-xl outline-none">
          {t("commentsTitle")}{" "}
          <span className="font-normal text-base text-muted-foreground">{comments.length}</span>
        </h2>
        <p className="text-muted-foreground text-sm">
          {event.commentsOn ? t("commentsBody") : t("commentsOffBody")}
        </p>
      </div>
      {event.commentsOpen ? <HostComposer eventId={event.id} /> : null}
      {comments.length > 0 ? (
        <ul className="flex flex-col divide-y">
          {comments.map((comment) => (
            <CommentRow key={comment.id} comment={comment} data={data} headingRef={headingRef} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">{t("commentsEmpty")}</p>
      )}
    </section>
  );
}
