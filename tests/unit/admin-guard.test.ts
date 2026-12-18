import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Every admin page and action checks for itself who is asking: a layout doesn't run again when
 * someone moves between pages, and an action can be called without any page. This test is here
 * because forgetting the check shows nothing wrong to the person who forgot it.
 */

const ROOT = path.join(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const GUARD = "await requireAdmin()";

const routes = readdirSync(path.join(ROOT, "src/app/admin"), { recursive: true, encoding: "utf8" })
  .map((file) => `src/app/admin/${file.replaceAll("\\", "/")}`)
  .filter((file) => /\/(page|route)\.tsx?$/.test(file));

describe("admin pages", () => {
  it("are all found by this test", () => {
    expect(routes).toEqual(
      expect.arrayContaining([
        "src/app/admin/page.tsx",
        "src/app/admin/hosts/page.tsx",
        "src/app/admin/events/page.tsx",
        "src/app/admin/moderation/page.tsx",
        "src/app/admin/hosts/[id]/page.tsx",
        "src/app/admin/events/[id]/page.tsx",
      ]),
    );
  });

  it.each(routes)("%s checks for an admin before it reads anything", (file) => {
    const source = read(file);
    const guard = source.indexOf(GUARD);
    expect(guard).toBeGreaterThan(-1);
    expect(source.search(/adminService\.\w+\(/)).toBeGreaterThan(guard);
  });

  it.each(routes)("%s doesn't give itself away in the tab title", (file) => {
    expect(read(file)).toMatch(/export const generateMetadata = \(\) => adminMetadata\(/);
  });
});

describe("admin actions", () => {
  const actions = read("src/features/admin/actions.ts").split("export async function ").slice(1);

  it.each(
    actions.map((source) => [source.slice(0, source.indexOf("(")), source]),
  )("%s checks for an admin before it does anything", (_name, source) => {
    const guard = source.indexOf(GUARD);
    expect(guard).toBeGreaterThan(-1);
    expect(source.search(/adminService\.\w+\(/)).toBeGreaterThan(guard);
  });
});
