"use client";

import { useEffect, useState } from "react";
import { type EventDraft, readEventDraft } from "./event-draft";

/** The invite started on the landing page, once the page has loaded (the server can't see it). */
export function useEventDraft(): EventDraft | null {
  const [draft, setDraft] = useState<EventDraft | null>(null);
  useEffect(() => setDraft(readEventDraft()), []);
  return draft;
}
