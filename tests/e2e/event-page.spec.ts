import { createInvite, expect, respondAsGuest, signUpHost, test } from "./support";

/*
 * The host's event page (P18): sharing within the first screen, the QR code behind "More",
 * numbers that read the same on the list and the page, and an activity feed that only says
 * what the response list can't.
 */

test("sharing sits under the title, and the numbers agree with the list", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Rooftop dinner");
  const guestContext = await browser.newContext();
  await respondAsGuest(await guestContext.newPage(), inviteHref, { name: "Omar" });
  await guestContext.close();

  await page.goto(`/dashboard/events/${eventId}`);
  // Within the first screen, on a phone too.
  await expect(page.getByRole("button", { name: /^Copy link/ })).toBeInViewport();
  await expect(page.getByRole("link", { name: "WhatsApp", exact: true })).toBeInViewport();

  await page.getByRole("button", { name: "More ways to share" }).click();
  await page.getByRole("menuitem", { name: "QR code" }).click();
  const qr = page.getByRole("dialog", { name: "Scan to open the invite" });
  await expect(qr.getByRole("img", { name: "QR code for this invite" })).toBeVisible();
  await expect(qr.getByRole("link", { name: "Download" })).toHaveAttribute("download", /qr\.png$/);
  await page.keyboard.press("Escape");
  await expect(qr).toBeHidden();

  // The response is in the list; the activity doesn't repeat it, and no meter shows at 1 of 200.
  await expect(page.getByRole("button", { name: "Remove Omar's response" })).toBeVisible();
  await expect(page.getByText("Omar responded Going")).toHaveCount(0);
  await expect(page.getByText(/responses used/)).toHaveCount(0);

  // The list says "going" for the same thing the page calls "Going".
  await page.goto("/dashboard");
  await expect(page.getByText("1 going", { exact: true })).toBeVisible();
  // One event of ten is far from the limit: no meters on the list, but always in Settings.
  await expect(page.getByText("Active events")).toHaveCount(0);
  await page.goto("/dashboard/settings");
  await expect(page.getByRole("heading", { name: "Free plan" })).toBeVisible();
  await expect(page.getByText("Active events")).toBeVisible();
});

test("a changed answer shows in the activity; a plain response doesn't", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Board games");
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await respondAsGuest(guest, inviteHref, { name: "Mia" });
  await guest.getByRole("button", { name: "Change my response" }).click();
  await guest.getByRole("radio", { name: "Maybe" }).click();
  await guest.getByRole("button", { name: "Update response" }).click();
  await expect(guest.getByText(/Got it, maybe!/)).toBeVisible();
  await guestContext.close();

  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Mia changed from Going to Maybe")).toBeVisible();
  await expect(page.getByText("Mia responded Going")).toHaveCount(0);
});
