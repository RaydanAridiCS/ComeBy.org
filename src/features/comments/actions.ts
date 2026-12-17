"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/result";
import { runAction } from "@/server/actions/run-action";
import { requireUser } from "@/server/auth/session";
import { networkFingerprint } from "@/server/security/request-info";
import { commentService } from "@/server/services";
import { readRsvpCredential } from "../rsvp/cookies";
import { commentTargetSchema, hideCommentSchema, postCommentSchema } from "./schema";

/** A guest who answered posts on the wall, proven by their private credential cookie. */
export async function postCommentAction(input: unknown): Promise<ActionResult> {
  return runAction("postComment", async () => {
    const { eventId, body } = postCommentSchema.parse(input);
    const credential = await readRsvpCredential(eventId);
    await commentService.postAsGuest({ eventId, credential, body });
    refresh();
    return undefined;
  });
}

/** A guest deletes one of their own comments. */
export async function deleteMyCommentAction(input: unknown): Promise<ActionResult> {
  return runAction("deleteMyComment", async () => {
    const { eventId, commentId } = commentTargetSchema.parse(input);
    const credential = await readRsvpCredential(eventId);
    await commentService.deleteOwn({ eventId, credential, commentId });
    refresh();
    return undefined;
  });
}

/** Anyone with the link reports a comment. The page isn't refreshed: the "thanks" stays. */
export async function reportCommentAction(commentId: unknown): Promise<ActionResult> {
  return runAction("reportComment", async () => {
    await commentService.report({
      commentId: z.uuid().parse(commentId),
      reporterHash: await networkFingerprint(),
    });
    return undefined;
  });
}

/** The host posts on their own event's wall. */
export async function postHostCommentAction(input: unknown): Promise<ActionResult> {
  return runAction("postHostComment", async () => {
    const user = await requireUser();
    const { eventId, body } = postCommentSchema.parse(input);
    await commentService.postAsHost({ hostId: user.id, eventId, body });
    refresh();
    return undefined;
  });
}

/** The host hides a comment from the invite, or shows it again. */
export async function setCommentHiddenAction(input: unknown): Promise<ActionResult> {
  return runAction("setCommentHidden", async () => {
    const user = await requireUser();
    const { eventId, commentId, hidden } = hideCommentSchema.parse(input);
    await commentService.setHiddenByHost(user.id, eventId, commentId, hidden);
    refresh();
    return undefined;
  });
}

/** The host deletes any comment on their event. */
export async function deleteCommentAction(input: unknown): Promise<ActionResult> {
  return runAction("deleteComment", async () => {
    const user = await requireUser();
    const { eventId, commentId } = commentTargetSchema.parse(input);
    await commentService.deleteByHost(user.id, eventId, commentId);
    refresh();
    return undefined;
  });
}
