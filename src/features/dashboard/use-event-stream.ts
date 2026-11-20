"use client";

import { useEffect, useRef, useState } from "react";

/*
 * Listens to `/api/events/[id]/stream` (ADR 0020) and calls `onSignal` whenever the event
 * changed, so the page refetches its data. The stream carries no data itself.
 *
 * - The server ends each stream after a few minutes; EventSource reconnects by itself.
 * - If the stream can't be opened (blocked, proxy trouble, no database listener) or keeps
 *   failing, the state becomes "down" and the page polls instead; the stream is tried again
 *   a minute later.
 * - Closed while the tab is hidden; on return it reopens and refetches once.
 */

export type StreamState = "connecting" | "open" | "down";

/** Errors in a row, without a successful open, before giving up and polling. */
const MAX_FAILURES = 3;
const RETRY_STREAM_MS = 60_000;

export function useEventStream(eventId: string, onSignal: () => void): StreamState {
  const [state, setState] = useState<StreamState>("connecting");
  const signal = useRef(onSignal);
  signal.current = onSignal;

  useEffect(() => {
    if (typeof EventSource === "undefined") {
      setState("down");
      return;
    }
    let source: EventSource | null = null;
    let failures = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;

    const close = () => {
      source?.close();
      source = null;
      if (retry) clearTimeout(retry);
      retry = null;
    };

    const open = () => {
      close();
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      const current = new EventSource(`/api/events/${eventId}/stream`);
      source = current;
      current.addEventListener("ready", () => {
        failures = 0;
        setState("open");
        // Anything that changed while (re)connecting is fetched now.
        signal.current();
      });
      current.addEventListener("change", () => signal.current());
      current.onerror = () => {
        failures += 1;
        // CONNECTING after an error is EventSource retrying on its own (the normal end of a
        // stream's lifetime). CLOSED means it gave up: a refusal such as 401 or 429.
        if (current.readyState === EventSource.CLOSED || failures >= MAX_FAILURES) {
          close();
          setState("down");
          signal.current();
          retry = setTimeout(open, RETRY_STREAM_MS);
        }
      };
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") return close();
      open();
      signal.current();
    };
    const onOnline = () => {
      open();
      signal.current();
    };
    const onOffline = () => {
      close();
      setState("down");
      // Fails at once, so the page says it can't reach the server.
      signal.current();
    };

    open();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      close();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [eventId]);

  return state;
}
