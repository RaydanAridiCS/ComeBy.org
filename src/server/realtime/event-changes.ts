import "server-only";

import { listenForEventChanges } from "@/db/event-changes";
import { logger } from "@/lib/logger";
import { type ChangeRegistry, createChangeRegistry } from "./registry";

/*
 * One `LISTEN` connection per process, shared by every open dashboard (ADR 0020). It starts
 * with the first subscriber and then stays open; with no dashboards open there are no
 * subscribers and only this one idle connection.
 */

const globalForRealtime = globalThis as unknown as {
  comebyChanges?: { registry: ChangeRegistry; listening: Promise<void> | null };
};

globalForRealtime.comebyChanges ??= { registry: createChangeRegistry(), listening: null };
const hub = globalForRealtime.comebyChanges;

function ensureListening(): Promise<void> {
  hub.listening ??= listenForEventChanges(
    (eventId) => hub.registry.dispatch(eventId),
    // Also runs after postgres.js reconnects: anything sent meanwhile was lost, so every open
    // dashboard refetches once.
    () => hub.registry.dispatchAll(),
  ).then(
    () => {
      logger.info("Realtime: listening for event changes");
    },
    (error: unknown) => {
      // Let the next subscriber try again; until then dashboards fall back to polling.
      hub.listening = null;
      throw error;
    },
  );
  return hub.listening;
}

/** Calls `onChange` whenever `eventId` changes. Returns the unsubscribe function. */
export async function subscribeToEventChanges(
  eventId: string,
  onChange: () => void,
): Promise<() => void> {
  await ensureListening();
  const unsubscribe = hub.registry.subscribe(eventId, onChange);
  logger.debug({ subscribers: hub.registry.count() }, "Realtime: dashboard stream opened");
  return () => {
    unsubscribe();
    logger.debug({ subscribers: hub.registry.count() }, "Realtime: dashboard stream closed");
  };
}

/** Open dashboard streams in this process (for logs and checks). */
export function realtimeSubscriberCount(): number {
  return hub.registry.count();
}
