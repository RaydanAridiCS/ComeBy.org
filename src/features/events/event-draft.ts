import { FIELD_LIMITS, LIMITS } from "@/config/limits";
import { isThemeId, type ThemeId } from "./schema";

/**
 * The invite a visitor starts on a public page, kept in this browser until they have an
 * account. Nothing is sent to the server: the new-event form reads it after sign-up, and it is
 * removed once an event is created, or ignored after a day.
 */
export type EventDraft = { title: string; theme: ThemeId; description?: string };

const STORAGE_KEY = "comeby:event-draft";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function saveEventDraft(draft: EventDraft): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // Storage is blocked or full: the form simply opens empty.
  }
}

/** The saved draft, or null when there is none, it is too old, or it isn't one of ours. */
export function readEventDraft(): EventDraft | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof stored !== "object" || stored === null) return null;
    const { title, theme, description, savedAt } = stored as Record<string, unknown>;
    const age = typeof savedAt === "number" ? Date.now() - savedAt : Number.POSITIVE_INFINITY;
    if (typeof title !== "string" || !isThemeId(theme) || age < 0 || age > MAX_AGE_MS) {
      clearEventDraft();
      return null;
    }
    return {
      title: title.slice(0, FIELD_LIMITS.titleMaxLength),
      theme,
      ...(typeof description === "string"
        ? { description: description.slice(0, LIMITS.descriptionMaxLength) }
        : {}),
    };
  } catch {
    return null;
  }
}

export function clearEventDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}
