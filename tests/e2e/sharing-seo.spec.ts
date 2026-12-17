import type { APIRequestContext, Page } from "@playwright/test";
import { INDEXABLE_PATHS } from "@/config/seo";
import { createInvite, expect, signUpHost, test } from "./support";

/*
 * Sharing and SEO basics (P12, L08): the public pages may be indexed and carry a canonical URL,
 * full social tags, a preview image and structured data; everything else is `noindex`; invites
 * stay private and get their own preview with alt text; each event tab says which event it is.
 */

/** The head of a page as a crawler gets it, without running any of its code. */
async function head(request: APIRequestContext, path: string) {
  const html = await (await request.get(path, { headers: { "User-Agent": "Googlebot" } })).text();
  const tag = (pattern: RegExp) => html.match(pattern)?.[1]?.replaceAll("&amp;", "&") ?? null;
  return {
    title: tag(/<title>([^<]*)<\/title>/),
    robots: tag(/<meta name="robots" content="([^"]*)"/),
    description: tag(/<meta name="description" content="([^"]*)"/),
    canonical: tag(/<link rel="canonical" href="([^"]*)"/),
    image: tag(/<meta property="og:image" content="([^"]*)"/),
    structured: [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(
      (match) => JSON.parse(match[1] ?? "") as { "@type"?: string },
    ),
  };
}

test("every public page can be indexed, with a title, a preview and a place of its own", async ({
  request,
}) => {
  const titles = new Set<string | null>();
  for (const path of INDEXABLE_PATHS) {
    const page = await head(request, path);
    expect(page.robots, path).toBe("index, follow");
    expect(new URL(page.canonical ?? "").pathname, path).toBe(path);
    expect(page.description?.length ?? 0, path).toBeGreaterThan(50);
    expect(page.title?.length ?? 99, path).toBeLessThanOrEqual(70);
    titles.add(page.title);
    const image = await request.get(new URL(page.image ?? "").pathname);
    expect(image.headers()["content-type"], path).toBe("image/png");
    if (path.split("/").length > 2) {
      expect(
        page.structured.map((data) => data["@type"]),
        path,
      ).toContain("BreadcrumbList");
    }
  }
  expect(titles.size).toBe(INDEXABLE_PATHS.length);
});

test("everything else asks to be left out of search", async ({ request }) => {
  for (const path of [
    "/signup",
    "/login",
    "/forgot-password",
    "/unsubscribe",
    "/r/invalid",
    "/no-such-invite",
    "/no/such/page",
    "/invites/no-such-occasion",
  ]) {
    expect((await head(request, path)).robots, path).toContain("noindex");
  }
  for (const path of ["/api/health", "/no-such-invite/qr", "/no-such-invite/calendar.ics"]) {
    expect((await request.get(path)).headers()["x-robots-tag"], path).toBe("noindex");
  }
});

test("borrowed words wait in the new-event form after sign-up", async ({ page }) => {
  await page.goto("/invites/picnic-and-hike");
  await page.waitForLoadState("networkidle");
  const sample = page.getByRole("listitem").filter({ hasText: "Sunday picnic" });
  await sample.getByRole("button", { name: "Use these words" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await signUpHost(page);
  await expect(page.getByLabel("Event name")).toHaveValue("Sunday picnic");
  await expect(page.getByLabel("Details")).toHaveValue(/big oak by the lake/);
  await expect(page.getByRole("radio", { name: /Sunset/ })).toBeChecked();
});

const meta = (page: Page, key: string) =>
  page.locator(`meta[property="${key}"], meta[name="${key}"]`).first().getAttribute("content");

test("the landing page has a preview card, a canonical URL and valid JSON-LD", async ({
  page,
  request,
}) => {
  await page.goto("/");
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(/\/$|:\d+$/);
  const image = await meta(page, "og:image");
  expect(image).toContain("/opengraph-image");
  expect(await meta(page, "twitter:image")).toContain("/opengraph-image");
  expect(await meta(page, "og:image:alt")).toContain("Comeby");

  const imageResponse = await request.get(new URL(image ?? "").pathname);
  expect(imageResponse.ok()).toBe(true);
  expect(imageResponse.headers()["content-type"]).toBe("image/png");

  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts).toHaveCount(1);
  const data = JSON.parse((await scripts.textContent()) ?? "");
  expect(data["@context"]).toBe("https://schema.org");
  expect(data["@graph"].map((node: { "@type": string }) => node["@type"])).toEqual([
    "WebSite",
    "Organization",
    "SoftwareApplication",
  ]);
});

test("privacy and terms have their own canonical URL and the site preview", async ({ page }) => {
  for (const path of ["/privacy", "/terms"]) {
    await page.goto(path);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(
      new RegExp(`${path}$`),
    );
    expect(await meta(page, "og:image")).toContain("/opengraph-image");
    expect(await meta(page, "twitter:title")).toContain("Comeby");
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  }
});

test("a comparison names its sources and leads to the others", async ({ page }) => {
  await page.goto("/compare");
  await page.getByRole("link", { name: "Comeby or Evite?" }).click();
  await expect(page).toHaveURL(/\/compare\/evite$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Comeby or Evite?");
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(
    /\/compare\/evite$/,
  );
  expect(await meta(page, "og:title")).toContain("Evite alternative");

  // Every row about the other app links to that company's own page.
  const rows = page.getByRole("table").locator("tbody tr");
  const sources = page.getByRole("table").getByRole("link", { name: /^Source: / });
  await expect(sources).toHaveCount(await rows.count());
  for (const link of await sources.all()) {
    expect(new URL((await link.getAttribute("href")) ?? "").hostname).toMatch(/(^|\.)evite\.com$/);
  }
  await expect(
    page.getByText(/We read their pages on \w+ \d+, \d{4}/).filter({ visible: true }),
  ).toHaveCount(1);

  await page.getByRole("main").getByRole("link", { name: "Luma" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Comeby or Luma?");
});

test("a comparison that doesn't exist is an ordinary missing page", async ({ page }) => {
  await page.goto("/compare/no-such-app");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(await meta(page, "robots")).toContain("noindex");
});

test("an invite stays private, with its own preview image and alt text", async ({
  page,
  request,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Rooftop dinner");

  // The host's tab names the event.
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page).toHaveTitle(/^Rooftop dinner · Comeby$/);

  await page.goto(inviteHref);
  expect(await meta(page, "robots")).toContain("noindex");
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  const image = await meta(page, "og:image");
  expect(image).toContain(`${inviteHref}/preview.png`);
  expect(await meta(page, "og:image:alt")).toBe("Invitation to Rooftop dinner");
  const response = await request.get(new URL(image ?? "").pathname);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("/favicon.ico is an icon", async ({ request }) => {
  const response = await request.get("/favicon.ico");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("icon");
});
