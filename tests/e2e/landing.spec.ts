import { createInvite, expect, signUpHost, test } from "./support";

test("the name and look from the landing page are in the new-event form after sign-up", async ({
  page,
}) => {
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("What are you planning?").fill("Rami's rooftop dinner");
  await page.getByRole("radio", { name: "Midnight" }).check();
  await page.getByRole("button", { name: "Make this invite" }).click();
  await expect(page).toHaveURL(/\/signup$/);
  // The draft stays in this browser: nothing typed left it.
  expect(sent.filter((request) => request.includes("rooftop"))).toEqual([]);
  // The sign-up page says the invite is waiting (on phones above the form, not beside it).
  await expect(
    page.getByText("We kept your invite.").filter({ visible: true }).first(),
  ).toBeVisible();

  await signUpHost(page);
  await expect(page.getByLabel("Event name")).toHaveValue("Rami's rooftop dinner");
  await expect(page.getByRole("radio", { name: /Midnight/ })).toBeChecked();

  // Once an event exists the draft is gone, so the next form starts empty.
  await createInvite(page, "Rami's rooftop dinner");
  await page.goto("/dashboard/events/new");
  await expect(page.getByLabel("Event name")).toHaveValue("");
});

test("the wall and the live demo show the visitor's own invite", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("What are you planning?").fill("Padel on Friday");

  await page.getByRole("button", { name: "Try the Wild look" }).click();
  await expect(page.getByRole("radio", { name: "Wild" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Wild" })).toBeFocused();

  const demo = page.locator("#how-it-works");
  await expect(demo.getByText("Padel on Friday")).toBeVisible();
  const going = demo.locator("dl > div").filter({ hasText: "Going" }).locator("dd");
  await expect(going).toHaveText("2");
  await demo.getByRole("button", { name: "Going", exact: true }).click();
  await expect(going).toHaveText("3");
  await demo.getByRole("button", { name: "Can't go" }).click();
  await expect(going).toHaveText("2");
});
