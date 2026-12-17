import { createInvite, expect, signUpHost, test } from "./support";

/* Light and dark: the device decides until the person does, and invites never change. */

const pageColor = "getComputedStyle(document.body).backgroundColor";
const isDark = "document.documentElement.dataset.theme === 'dark'";

test.describe("on a dark device", () => {
  test.use({ colorScheme: "dark" });

  test("the app is dark from the first paint, and a choice sticks", async ({ page }) => {
    // Nothing but the document itself may be needed: scripts in files are blocked here.
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/login");
    expect(await page.evaluate(isDark)).toBe(true);
    const dark = await page.evaluate(pageColor);
    await page.unroute("**/_next/static/**/*.js");

    await page.goto("/privacy");
    await page.getByRole("radio", { name: "Light" }).check();
    expect(await page.evaluate(isDark)).toBe(false);
    expect(await page.evaluate(pageColor)).not.toBe(dark);

    await page.goto("/login");
    expect(await page.evaluate(isDark)).toBe(false);

    await page.goto("/privacy");
    await page.getByRole("radio", { name: "Device" }).check();
    expect(await page.evaluate(isDark)).toBe(true);
  });
});

test("an invite looks the same on a dark device", async ({ page, browser }) => {
  await signUpHost(page);
  const { inviteHref } = await createInvite(page);
  const look = async (colorScheme: "light" | "dark") => {
    const context = await browser.newContext({ colorScheme });
    const guest = await context.newPage();
    await guest.goto(inviteHref);
    await guest.waitForLoadState("networkidle");
    const styles = await guest.evaluate(() => {
      const of = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const { color, backgroundColor, borderColor } = getComputedStyle(element);
        return { color, backgroundColor, borderColor };
      };
      return [of(".invite-page"), of(".invite-card"), of(".invite-input"), of("h1"), of("body")];
    });
    // A dialog is drawn outside the invite, so it needs the whole document to be light.
    await guest.getByRole("button", { name: "Report this event" }).click();
    const dialog = await guest
      .getByRole("dialog")
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    await context.close();
    return [...styles, dialog];
  };
  expect(await look("dark")).toEqual(await look("light"));
});

test("the menu in the dashboard switches the app to dark", async ({ page }) => {
  await signUpHost(page);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Lina", exact: false }).first().click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  expect(await page.evaluate(isDark)).toBe(true);
  await page.reload();
  expect(await page.evaluate(isDark)).toBe(true);
});
