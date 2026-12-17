import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { formatTimestamp } from "@/lib/dates";
import type { EventRecord } from "@/server/repositories/types";
import { commentService } from "@/server/services";
import { avatarTone, THEME_TOKENS } from "@/themes";
import { readRsvpCredential } from "../../rsvp/cookies";
import { CommentComposer } from "./comment-composer";
import { CommentItem } from "./comment-item";

const HEADING_ID = "comments-heading";

/**
 * The invite's wall: short notes from guests who answered, and from the host. Everyone with
 * the link reads it. Reads the guest's cookie and fresh comments, so it renders per request.
 */
export async function CommentWall({ event }: { event: EventRecord }) {
  const guest = await readRsvpCredential(event.id);
  await connection();
  const wall = await commentService.wall(event, guest);
  if (!wall) return null;
  const t = await getTranslations("comments");
  const theme = THEME_TOKENS[event.theme];

  return (
    <section
      data-surface={theme.surface}
      aria-labelledby={HEADING_ID}
      className="invite-card flex animate-rise flex-col gap-5 rounded-3xl p-5 [--i:1] sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2
          id={HEADING_ID}
          tabIndex={-1}
          className="flex items-baseline gap-2 font-semibold text-lg outline-none"
        >
          {t("title")}
          {wall.comments.length > 0 ? (
            <span className="font-normal text-invite-muted text-sm">{wall.comments.length}</span>
          ) : null}
        </h2>
        {wall.open && !wall.canPost ? (
          <p className="text-invite-muted text-sm">{t("answerFirst")}</p>
        ) : null}
      </div>
      {wall.canPost ? <CommentComposer eventId={event.id} /> : null}
      {wall.comments.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {wall.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              eventId={event.id}
              id={comment.id}
              name={comment.name}
              byHost={comment.byHost}
              when={formatTimestamp(comment.createdAt, event.timezone)}
              dateTime={comment.createdAt.toISOString()}
              body={comment.body}
              tone={avatarTone(theme, comment.name)}
              mine={comment.mine}
              headingId={HEADING_ID}
            />
          ))}
        </ul>
      ) : (
        <p className="text-invite-muted text-sm">{t("empty")}</p>
      )}
    </section>
  );
}
