/**
 * Who is watching which event, in this process. Pure (no database), so it is unit-tested.
 * Each open dashboard stream subscribes with a callback; a change to an event calls every
 * callback for that event once.
 */
export type ChangeRegistry = {
  subscribe(eventId: string, onChange: () => void): () => void;
  dispatch(eventId: string): void;
  /** Calls every subscriber, for every event (after a reconnect, when changes may have been missed). */
  dispatchAll(): void;
  /** Open subscriptions, in total and for one event. */
  count(eventId?: string): number;
};

export function createChangeRegistry(): ChangeRegistry {
  const byEvent = new Map<string, Set<() => void>>();

  return {
    subscribe(eventId, onChange) {
      let set = byEvent.get(eventId);
      if (!set) {
        set = new Set();
        byEvent.set(eventId, set);
      }
      // A fresh function per subscription, so the same callback can subscribe twice safely.
      const entry = () => onChange();
      set.add(entry);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        const current = byEvent.get(eventId);
        current?.delete(entry);
        if (current?.size === 0) byEvent.delete(eventId);
      };
    },

    dispatch(eventId) {
      // Copy first: a callback may unsubscribe while we loop.
      for (const listener of [...(byEvent.get(eventId) ?? [])]) {
        try {
          listener();
        } catch {
          // One broken stream must not stop the others.
        }
      }
    },

    dispatchAll() {
      for (const eventId of [...byEvent.keys()]) this.dispatch(eventId);
    },

    count(eventId) {
      if (eventId) return byEvent.get(eventId)?.size ?? 0;
      let total = 0;
      for (const set of byEvent.values()) total += set.size;
      return total;
    },
  };
}
