import "server-only";

import { sqlClient } from "./client";
import { EVENT_CHANGES_CHANNEL } from "./event-changes-channel";

/**
 * Listens on the event-changes channel with one dedicated connection. postgres.js keeps it
 * up: if the connection drops it reconnects and listens again by itself, calling `onListen`
 * each time (so callers can refetch anything they might have missed).
 */
export async function listenForEventChanges(
  onChange: (eventId: string) => void,
  onListen: () => void,
): Promise<{ stop: () => Promise<void> }> {
  const { unlisten } = await sqlClient.listen(EVENT_CHANGES_CHANNEL, onChange, onListen);
  return { stop: unlisten };
}
