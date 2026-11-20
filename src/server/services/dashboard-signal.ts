import { logger } from "@/lib/logger";
import type { Repositories } from "../repositories/interfaces";

/**
 * Tells this event's open dashboards to refetch (ADR 0020). Call it after the change has
 * committed. A failure only costs the host a few seconds (the page also polls when its stream
 * is down), so it is logged and never fails the action that made the change.
 */
export async function signalDashboards(repos: Repositories, eventId: string): Promise<void> {
  try {
    await repos.events.notifyChanged(eventId);
  } catch (error) {
    logger.warn({ err: error, eventId }, "Could not signal open dashboards");
  }
}
