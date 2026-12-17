import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The app is flat colour, solid borders and big type (docs/design.md). The invite themes are
 * the decoration, so they are the only place where these effects are allowed. This test is here
 * because the effects creep back one component at a time.
 */

const ROOT = path.join(import.meta.dirname, "../..");

/** Invites and what is drawn on them. Everything else is the app. */
const INVITE_FILES = [
  "src/themes/",
  "src/features/rsvp/",
  "src/features/events/components/invite-preview.tsx",
  "src/app/[slug]/page.tsx",
  "src/app/[slug]/preview.png/",
];
/** Where the invite-only shadows are defined. */
const DEFINES_SHADOWS = ["src/app/globals.css"];

const files = readdirSync(path.join(ROOT, "src"), { recursive: true, encoding: "utf8" })
  .map((file) => `src/${file.replaceAll("\\", "/")}`)
  .filter((file) => /\.(tsx?|css)$/.test(file));
const appFiles = files.filter((file) => !INVITE_FILES.some((prefix) => file.startsWith(prefix)));

function offenders(pattern: RegExp, among: string[]): string[] {
  return among.flatMap((file) =>
    readFileSync(path.join(ROOT, file), "utf8")
      .split("\n")
      .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}`] : [])),
  );
}

describe("the app's look", () => {
  it.each([
    ["gradients", /gradient\(|bg-(?:linear|radial|conic|gradient)-/],
    ["blur and grain", /backdrop-(?:blur|filter)|\bblur\(|\bblur-|feTurbulence|mix-blend-/],
    ["small capital labels", /\buppercase\b|text-transform/],
    ["things that float about", /animate-(?:float|bounce)/],
    ["serif or italic headings", /(?<!not-)\bitalic\b(?!")|font-serif\b(?!:)/],
  ])("has no %s", (_name, pattern) => {
    const allowed = ["src/app/fonts.ts"]; // Loads the serif that invite themes use.
    expect(
      offenders(pattern, appFiles).filter((hit) => !allowed.includes(hit.split(":")[0] ?? "")),
    ).toEqual([]);
  });

  it("has one shadow, for floating things", () => {
    const among = appFiles.filter((file) => !DEFINES_SHADOWS.includes(file));
    expect(offenders(/\bshadow-(?!float\b|none\b)[\w[]/, among)).toEqual([]);
  });

  it("gets dark mode from the colour variables, never from dark variants", () => {
    expect(
      offenders(
        /\bdark:[\w[-]/,
        files.filter((file) => file.endsWith(".tsx")),
      ),
    ).toEqual([]);
  });
});
