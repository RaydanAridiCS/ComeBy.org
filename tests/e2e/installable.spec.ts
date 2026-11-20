import type { Page } from "@playwright/test";
import { createInvite, expect, signUpHost, test } from "./support";

/*
 * The installable app (P10): the worker is a host's alone, it caches nothing, a failed page
 * load shows the offline page, and the install offer appears only once there's an event.
 */

/** Waits until the service worker is active and controls this page. */
async function waitForWorker(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
    );
  });
}

/** Pretends Chromium decided the app is installable (headless Chromium never does). */
async function fakeInstallPrompt(page: Page) {
  await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(event);
  });
}

test("hosts get the worker and the offline page; guests get no worker", async ({
  page,
  context,
  browser,
}) => {
  await signUpHost(page);
  const { inviteHref } = await createInvite(page, "Picnic");
  await page.goto("/dashboard");
  await waitForWorker(page);
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toMatch(
    /\/sw\.js$/,
  );

  // Offline, a page load shows the offline page instead of the browser's error.
  await context.setOffline(true);
  await page.goto("/dashboard/settings").catch(() => {});
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await expect(page.locator("main#main")).toHaveCount(1);

  // Back online, "Try again" loads the page that failed.
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();

  // Nothing was stored: no cache at all.
  expect(await page.evaluate(() => caches.keys())).toEqual([]);

  // A guest opening the invite never gets a worker.
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(inviteHref);
  await guest.waitForLoadState("networkidle");
  expect(await guest.evaluate(() => navigator.serviceWorker.getRegistrations())).toHaveLength(0);
  await guestContext.close();
});

test("the install offer waits for the first event and stays dismissed", async ({ page }) => {
  await signUpHost(page);
  // No events yet: the list is the empty state, with no offer.
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  await fakeInstallPrompt(page);
  await expect(page.getByRole("heading", { name: "Add Comeby to your home screen" })).toHaveCount(
    0,
  );

  await createInvite(page, "Picnic");
  await page.goto("/dashboard");
  await page.waitForLoadState("networkidle");
  await fakeInstallPrompt(page);
  const offer = page.getByRole("region", { name: "Add Comeby to your home screen" });
  await expect(offer).toBeVisible();
  await expect(offer.getByRole("button", { name: "Install" })).toBeVisible();
  await offer.getByRole("button", { name: "Not now" }).click();
  await expect(offer).toHaveCount(0);

  await page.reload();
  await page.waitForLoadState("networkidle");
  await fakeInstallPrompt(page);
  await expect(offer).toHaveCount(0);
  // Settings still offers it.
  await page.goto("/dashboard/settings");
  await page.waitForLoadState("networkidle");
  await fakeInstallPrompt(page);
  await expect(page.getByRole("button", { name: "Install" })).toBeVisible();
});

test("the manifest describes an installable app", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: "/dashboard",
    start_url: "/dashboard",
    display: "standalone",
  });
  expect(manifest.shortcuts.map((s: { url: string }) => s.url)).toEqual([
    "/dashboard/events/new",
    "/dashboard",
  ]);
  for (const file of [...manifest.icons, ...manifest.screenshots]) {
    expect((await request.get(file.src)).ok(), file.src).toBe(true);
  }
});
