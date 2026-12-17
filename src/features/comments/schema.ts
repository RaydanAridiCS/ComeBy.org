import { z } from "zod";
import { FIELD_LIMITS } from "@/config/limits";

/** The text of a comment. The service tidies it again (line breaks) and checks it once more. */
export const commentBodySchema = z
  .string()
  .trim()
  .min(1, { message: "comments.errorEmpty" })
  .max(FIELD_LIMITS.commentMaxLength, { message: "comments.errorTooLong" });

export const postCommentSchema = z.object({ eventId: z.uuid(), body: commentBodySchema });

export const commentTargetSchema = z.object({ eventId: z.uuid(), commentId: z.uuid() });

export const hideCommentSchema = commentTargetSchema.extend({ hidden: z.boolean() });
