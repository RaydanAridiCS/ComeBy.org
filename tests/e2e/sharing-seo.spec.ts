import type { Page } from "@playwright/test";
import { createInvite, expect, signUpHost, test } from "./support";

/*
 * Sharing and SEO basics (P12): the public pages carry a canonical URL, full social tags and
 * a preview image; the landing page alone has JSON-LD; invites stay private and get their own
 * preview with alt text; each event tab says which event it is.
 */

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
