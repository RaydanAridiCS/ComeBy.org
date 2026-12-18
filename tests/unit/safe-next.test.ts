import { describe, expect, it } from "vitest";
import { firstRunNext, safeNext } from "@/features/auth/safe-next";

describe("safeNext", () => {
  it("keeps paths inside the app, with their query and hash", () => {
    expect(safeNext("/dashboard/events/new")).toBe("/dashboard/events/new");
    expect(safeNext("/dashboard/settings?tab=push#alerts")).toBe(
      "/dashboard/settings?tab=push#alerts",
    );
  });

  it("falls back when nothing usable was asked for", () => {
    expect(safeNext(undefined)).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
    expect(safeNext("")).toBe("/dashboard");
    expect(safeNext("dashboard")).toBe("/dashboard");
    expect(firstRunNext(undefined)).toBe("/dashboard/start");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r\n/evil.example",
    "javascript:alert(1)",
  ])("refuses %j, which a browser could take to another site", (value) => {
    expect(safeNext(value)).toBe("/dashboard");
  });
});
