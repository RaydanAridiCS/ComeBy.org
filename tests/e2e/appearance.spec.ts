import { createInvite, expect, signUpHost, test } from "./support";

/* Light and dark: light until the person picks something else, and invites never change. */

const pageColor = "getComputedStyle(document.body).backgroundColor";
const isDark = "document.documentElement.dataset.theme === 'dark'";

test.describe("on a dark device", () => {
  test.use({ colorScheme: "dark" });

  test("the app is light until dark is picked, and a choice is there from the first paint", async ({
    page,
  }) => {
    await page.goto("/privacy");
    expect(await page.evaluate(isDark)).toBe(false);
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    const light = await page.evaluate(pageColor);

    for (const choice of ["Dark", "Device"]) {
      await page.goto("/privacy");
      await page.getByRole("radio", { name: choice }).check();
      expect(await page.evaluate(isDark)).toBe(true);
      expect(await page.evaluate(pageColor)).not.toBe(light);

      // Nothing but the document itself may be needed: scripts in files are blocked here.
      await page.route("**/_next/static/**/*.js", (route) => route.abort());
      await page.goto("/login");
      expect(await page.evaluate(isDark)).toBe(true);
      await page.unroute("**/_next/static/**/*.js");
    }

    // "Device" means the device: the open page follows when it changes.
    await page.goto("/privacy");
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => page.evaluate(isDark)).toBe(false);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(() => page.evaluate(isDark)).toBe(true);

    await page.getByRole("radio", { name: "Light" }).check();
    expect(await page.evaluate(isDark)).toBe(false);
    await page.goto("/login");
    expect(await page.evaluate(isDark)).toBe(false);
  });
});

test("an invite looks the same on a dark device and for someone who picked dark", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { inviteHref } = await createInvite(page);
  const look = async (colorScheme: "light" | "dark") => {
    const context = await browser.newContext({ colorScheme });
    await context.addInitScript((choice) => {
      localStorage.setItem("comeby:appearance", choice);
    }, colorScheme);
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
