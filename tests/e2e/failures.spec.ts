import { createInvite, expect, signUpHost, test, withDatabase } from "./support";

/*
 * What people see when something breaks around them: the connection, a click handler, or the
 * page's own scripts after a new version went live.
 */

test("a guest who loses their connection keeps what they typed and can send again", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page);
  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(inviteHref);
  await guest.waitForLoadState("networkidle");
  await guest.getByRole("radio", { name: "Going" }).click();
  await guest.getByLabel("Your name").fill("Omar");
  // Validation loads on demand; let it arrive while there is still a connection.
  await guest.waitForLoadState("networkidle");

  await context.setOffline(true);
  await guest.getByRole("button", { name: "Send response" }).click();
  await expect(guest.getByText(/Check your connection/)).toBeVisible();
  await expect(guest.getByLabel("Your name")).toHaveValue("Omar");

  await context.setOffline(false);
  await guest.getByRole("button", { name: "Send response" }).click();
  await expect(guest.getByText(/You're in/)).toBeVisible();
  const rows = await withDatabase((sql) => sql`SELECT name FROM rsvps WHERE event_id = ${eventId}`);
  expect(rows).toHaveLength(1);
  await context.close();
});

test("a host who can't reach the server is told so on the sign-in form", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("lina@example.com");
  await page.getByLabel("Password").fill("correct-horse-battery");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(/Check your connection/)).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("lina@example.com");
  await context.setOffline(false);
});

test("errors outside React reach our own endpoint once, without extension noise", async ({
  page,
}) => {
  const bodies: { name: string; message: string; reference: string }[] = [];
  await page.route("**/api/client-error", async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto("/privacy");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const fail = (error: Error) => setTimeout(() => Promise.reject(error));
    fail(new TypeError("broken handler"));
    fail(new TypeError("broken handler"));
    fail(new TypeError("Failed to fetch"));
    const foreign = new Error("not ours");
    foreign.stack = "Error: not ours\n    at chrome-extension://abc/content.js:1:1";
    fail(foreign);
  });
  await expect.poll(() => bodies.length).toBe(1);
  await page.waitForTimeout(500);
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({ name: "TypeError", message: "broken handler" });
  expect(bodies[0]?.reference).toMatch(/^[0-9A-Z]{6}$/);
});

test("the error endpoints refuse nonsense and oversized bodies", async ({ request }) => {
  const post = (path: string, data: string) =>
    request.post(path, { data, headers: { "content-type": "application/json" } });
  expect((await post("/api/client-error", "not json")).status()).toBe(400);
  expect((await post("/api/client-error", JSON.stringify({ name: "x" }))).status()).toBe(400);
  expect((await post("/api/client-error", "x".repeat(20_000))).status()).toBe(413);
  expect((await post("/api/csp-report", "not json")).status()).toBe(204);
  expect((await post("/api/csp-report", "x".repeat(30_000))).status()).toBe(413);
});
