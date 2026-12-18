"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { rsvpConfirmation, rsvpDeleted } from "@/emails/templates";
import { eventState } from "@/features/events/state";
import { eventCalendarFile } from "@/lib/calendar";
import { formatEventWhen } from "@/lib/dates";
import type { ActionResult } from "@/lib/result";
import { absoluteUrl, eventUrl } from "@/lib/share";
import { runAction } from "@/server/actions/run-action";
import { AppError } from "@/server/errors";
import { jobQueue } from "@/server/jobs/queue";
import { hmac } from "@/server/security/crypto";
import { networkFingerprint } from "@/server/security/request-info";
import { verifyTurnstileToken } from "@/server/security/turnstile";
import { reportService, repositories, rsvpService } from "@/server/services";
import { queueFollowUpEmail } from "@/server/services/email.service";
import { locationLabel } from "@/server/services/notification.service";
import { formatCredential } from "@/server/services/rsvp.service";
import { eventCacheTag } from "../events/queries";
import { clearRsvpCredential, deviceId, readRsvpCredential, writeRsvpCredential } from "./cookies";
import { type RsvpOutcome, reportSchema, submitRsvpSchema } from "./schema";

export async function submitRsvpAction(
  input: unknown,
): Promise<ActionResult<{ status: RsvpOutcome; created: boolean; emailed: boolean }>> {
  return runAction("submitRsvp", async () => {
    const { eventId, values, turnstileToken } = submitRsvpSchema.parse(input);
    if (!(await verifyTurnstileToken(turnstileToken))) throw new AppError("bot_check_failed");

    const credential = await readRsvpCredential(eventId);
    const networkKey = await networkFingerprint();
    const deviceKey = hmac(`${await deviceId()}:${networkKey}`);
    const previous = credential ? await rsvpService.findByCredential(eventId, credential) : null;

    const result = await rsvpService.submit({ eventId, values, credential, deviceKey, networkKey });
    await writeRsvpCredential(eventId, result.credential);

    // Email a confirmation with a private edit link when the guest leaves (or changes) an email,
    // a few times per response and day at most.
    const email = result.rsvp.email;
    const shouldEmail =
      Boolean(email) &&
      (result.created || previous?.email !== email) &&
      (await rsvpService.mayEmailConfirmation(eventId, result.rsvp.id));
    let emailed = false;
    if (email && shouldEmail) {
      const event = await repositories.events.findById(eventId);
      if (event) {
        emailed = await queueFollowUpEmail(
          jobQueue,
          email,
          rsvpConfirmation({
            guestName: result.rsvp.name,
            eventTitle: event.title,
            status: result.rsvp.status,
            when: formatEventWhen(event.startsAt, event.endsAt, event.timezone),
            where: locationLabel(event),
            editUrl: absoluteUrl(`/r/${formatCredential(result.credential)}`),
            theme: event.theme,
            // Only for an event that's still on; the template drops it for "Can't go".
            calendar:
              eventState(event, new Date()) === "live"
                ? eventCalendarFile(event, eventUrl(event.slug))
                : undefined,
          }),
        );
      }
    }

    refresh();
    return { status: result.rsvp.status, created: result.created, emailed };
  });
}

/** A guest deletes their own response, then gets a short confirmation email if they left one. */
export async function deleteMyResponseAction(eventId: string): Promise<ActionResult> {
  return runAction("deleteMyResponse", async () => {
    const id = z.uuid().parse(eventId);
    const credential = await readRsvpCredential(id);
    const { email } = await rsvpService.deleteByGuest({ eventId: id, credential });
    await clearRsvpCredential(id);

    const event = await repositories.events.findById(id);
    if (email && event) {
      await queueFollowUpEmail(jobQueue, email, rsvpDeleted({ eventTitle: event.title }));
    }
    updateTag(eventCacheTag(id));
    refresh();
    return undefined;
  });
}

export async function reportEventAction(input: unknown): Promise<ActionResult> {
  return runAction("reportEvent", async () => {
    const { eventId, reason, details } = reportSchema.parse(input);
    await reportService.report({
      eventId,
      reason,
      details,
      reporterHash: await networkFingerprint(),
    });
    // The event may have just been hidden; make the invite page reflect it right away.
    updateTag(eventCacheTag(eventId));
    return undefined;
  });
}
