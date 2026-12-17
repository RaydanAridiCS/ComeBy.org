// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clearEventDraft, readEventDraft, saveEventDraft } from "@/features/events/event-draft";

const KEY = "comeby:event-draft";

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date("2026-12-17T10:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

test("a draft is read back until it is cleared", () => {
  expect(readEventDraft()).toBeNull();
  saveEventDraft({ title: "Lina's 20th", theme: "midnight" });
  expect(readEventDraft()).toEqual({ title: "Lina's 20th", theme: "midnight" });
  expect(readEventDraft()).not.toBeNull();
  clearEventDraft();
  expect(readEventDraft()).toBeNull();
});

test("a draft started from a sample keeps its words, up to the form's limit", () => {
  saveEventDraft({ title: "Sunday picnic", theme: "wild", description: "Bring a blanket." });
  expect(readEventDraft()?.description).toBe("Bring a blanket.");
  saveEventDraft({ title: "Sunday picnic", theme: "wild", description: "x".repeat(5000) });
  expect(readEventDraft()?.description).toHaveLength(2000);
});

test("a draft older than a day is ignored and removed", () => {
  saveEventDraft({ title: "Picnic", theme: "wild" });
  vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
  expect(readEventDraft()).toBeNull();
  expect(localStorage.getItem(KEY)).toBeNull();
});

test.each([
  ["not JSON", "{oops"],
  ["another shape", JSON.stringify(["a"])],
  ["an unknown look", JSON.stringify({ title: "x", theme: "neon", savedAt: 1_797_501_600_000 })],
  ["no date", JSON.stringify({ title: "x", theme: "wild" })],
])("%s is not a draft", (_, stored) => {
  localStorage.setItem(KEY, stored);
  expect(readEventDraft()).toBeNull();
});

test("a title longer than the form allows is cut to fit", () => {
  saveEventDraft({ title: "x".repeat(400), theme: "wild" });
  expect(readEventDraft()?.title).toHaveLength(120);
});
