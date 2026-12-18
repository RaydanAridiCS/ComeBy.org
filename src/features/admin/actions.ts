"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { eventCacheTag, slugCacheTag } from "@/features/events/queries";
import type { ActionResult } from "@/lib/result";
import { runAction } from "@/server/actions/run-action";
import { getFileStorage } from "@/server/adapters/storage";
import { requireAdmin } from "@/server/auth/admin";
import type { DeletedEvent, EventAddress } from "@/server/repositories/types";
import { adminService } from "@/server/services";

const eventIdSchema = z.uuid();
const hostIdSchema = z.string().min(1).max(64);
const commentIdSchema = z.uuid();

/** Makes the invite pages of these events show what is true now. */
function refreshEvents(events: EventAddress[]): void {
  for (const { id, slug } of events) {
    updateTag(eventCacheTag(id));
    updateTag(slugCacheTag(slug));
  }
  refresh();
}

async function deleteCovers(events: Pick<DeletedEvent, "coverImageKey">[]): Promise<void> {
  const keys = events.flatMap(({ coverImageKey }) => coverImageKey ?? []);
  if (keys.length === 0) return;
  const storage = await getFileStorage();
  await Promise.all(keys.map((key) => storage.delete(key).catch(() => undefined)));
}

/** Puts an invite "under review". `restoreEventAction` shows it again. */
export async function hideEventAction(eventId: string): Promise<ActionResult> {
  return runAction("hideEvent", async () => {
    const admin = await requireAdmin();
    refreshEvents([await adminService.hide(admin, eventIdSchema.parse(eventId))]);
    return undefined;
  });
}

/** Un-hides an event and clears its reports. */
export async function restoreEventAction(eventId: string): Promise<ActionResult> {
  return runAction("restoreEvent", async () => {
    const admin = await requireAdmin();
    const event = await adminService.restore(admin, eventIdSchema.parse(eventId));
    refreshEvents([event]);
    return undefined;
  });
}

/** Deletes an event, its responses and its cover image. */
export async function deleteEventAsAdminAction(eventId: string): Promise<ActionResult> {
  return runAction("deleteEventAsAdmin", async () => {
    const admin = await requireAdmin();
    const id = eventIdSchema.parse(eventId);
    const { slug, coverImageKey } = await adminService.remove(admin, id);
    await deleteCovers([{ coverImageKey }]);
    refreshEvents([{ id, slug }]);
    return undefined;
  });
}

/** Suspends the host of a reported event: signed out, and all their invites under review. */
export async function suspendHostAction(eventId: string): Promise<ActionResult> {
  return runAction("suspendHost", async () => {
    const admin = await requireAdmin();
    refreshEvents(await adminService.suspendHost(admin, eventIdSchema.parse(eventId)));
    return undefined;
  });
}

/** Suspends a host from their own page, with no event to name. */
export async function suspendHostByIdAction(hostId: string): Promise<ActionResult> {
  return runAction("suspendHostById", async () => {
    const admin = await requireAdmin();
    refreshEvents(await adminService.suspendHostById(admin, hostIdSchema.parse(hostId)));
    return undefined;
  });
}

/** Deletes an account for good, with its events, their responses and their cover images. */
export async function deleteHostAction(hostId: string): Promise<ActionResult> {
  return runAction("deleteHost", async () => {
    const admin = await requireAdmin();
    const events = await adminService.deleteHost(admin, hostIdSchema.parse(hostId));
    await deleteCovers(events);
    refreshEvents(events);
    return undefined;
  });
}

/** Lets a suspended host back in and shows their events again. */
export async function liftSuspensionAction(hostId: string): Promise<ActionResult> {
  return runAction("liftSuspension", async () => {
    const admin = await requireAdmin();
    refreshEvents(await adminService.liftSuspension(admin, hostIdSchema.parse(hostId)));
    return undefined;
  });
}

/** Shows a comment hidden after reports again, and clears its reports. */
export async function restoreCommentAction(commentId: string): Promise<ActionResult> {
  return runAction("restoreComment", async () => {
    const admin = await requireAdmin();
    await adminService.restoreComment(admin, commentIdSchema.parse(commentId));
    refresh();
    return undefined;
  });
}

/** Deletes a reported comment for good. */
export async function deleteCommentAsAdminAction(commentId: string): Promise<ActionResult> {
  return runAction("deleteCommentAsAdmin", async () => {
    const admin = await requireAdmin();
    await adminService.removeComment(admin, commentIdSchema.parse(commentId));
    refresh();
    return undefined;
  });
}
