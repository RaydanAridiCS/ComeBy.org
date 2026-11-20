import type { Browser } from "@playwright/test";
import { createInvite, expect, respondAsGuest, signUpHost, test } from "./support";

/*
 * The realtime dashboard (P11, ADR 0020): a signal over server-sent events makes a new
 * response appear at once; without the stream the page polls and says so; it is honest
 * when it can't reach the server or the session has ended.
 */

async function guestResponds(browser: Browser, inviteHref: string, name: string) {
  const context = await browser.newContext();
  await respondAsGuest(await context.newPage(), inviteHref, { name });
  await context.close();
}

test("a new response appears without waiting for the next poll", async ({ page, browser }) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Rooftop dinner");
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Updates live")).toBeVisible();

  await guestResponds(browser, inviteHref, "Rami");
  // Well under the 15-second poll.
  await expect(page.getByRole("button", { name: "Remove Rami's response" })).toBeVisible({
    timeout: 5000,
  });
});

test("without the stream it polls, and says so", async ({ page, browser }) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Board games");
  await page.route("**/api/events/*/stream", (route) => route.abort());
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Updates every 15 s")).toBeVisible();
  await expect(page.getByText("Updates live")).toHaveCount(0);

  await guestResponds(browser, inviteHref, "Mia");
  await expect(page.getByRole("button", { name: "Remove Mia's response" })).toBeVisible({
    timeout: 20_000,
  });
});

test("offline it says it can't reach the server, and recovers", async ({ page, context }) => {
  await signUpHost(page);
  const { eventId } = await createInvite(page, "Picnic");
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Updates live")).toBeVisible();

  await context.setOffline(true);
  await expect(page.getByText(/Can't reach the server · last updated/)).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByText("Updates live")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/Can't reach the server/)).toHaveCount(0);
});

test("a signed-out session stops updating and says so", async ({ page, context, browser }) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Karaoke");
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Updates live")).toBeVisible();

  // The session ends (as if signed out elsewhere); the next refresh is refused.
  await context.clearCookies();
  await guestResponds(browser, inviteHref, "Omar");
  await expect(page.getByText("You're signed out")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("link", { name: "Sign in again" })).toHaveAttribute(
    "href",
    `/login?next=${encodeURIComponent(`/dashboard/events/${eventId}`)}`,
  );
  await expect(page.getByRole("button", { name: "Remove Omar's response" })).toHaveCount(0);
});
