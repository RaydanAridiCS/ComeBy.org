import { createInvite, expect, signUpHost, test, withDatabase } from "./support";

/** Collects anything the browser reports as blocked by the Content-Security-Policy. */
function watchForCspViolations(page: import("@playwright/test").Page) {
  const violations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (/content security policy|refused to (load|execute|connect|frame|apply)/i.test(text)) {
      violations.push(text);
    }
  });
  page.on("pageerror", (error) => {
    if (/content security policy/i.test(error.message)) violations.push(error.message);
  });
  return violations;
}

test("every response carries a Content-Security-Policy and the other security headers", async ({
  request,
}) => {
  const response = await request.get("/");
  const csp =
    response.headers()["content-security-policy"] ??
    response.headers()["content-security-policy-report-only"];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");
  expect(response.headers()["cross-origin-opener-policy"]).toBe("same-origin");
  expect(csp).toContain("report-uri /api/csp-report");

  // Private data can't be loaded by another site; pages and images still can (mail, previews).
  const api = await request.get("/api/health");
  expect(api.headers()["cross-origin-resource-policy"]).toBe("same-origin");
  expect(response.headers()["cross-origin-resource-policy"]).toBeUndefined();
});

test("www. redirects to the one address the site lives at", async ({ request, baseURL }) => {
  const url = new URL(baseURL ?? "http://localhost:3000");
  const response = await request.get("/login?next=/dashboard", {
    headers: { host: `www.${url.host}` },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(308);
  expect(decodeURIComponent(response.headers().location ?? "")).toBe(
    `${url.origin}/login?next=/dashboard`,
  );
});

test("public and auth pages run without CSP violations", async ({ page }) => {
  const violations = watchForCspViolations(page);
  for (const path of ["/", "/signup", "/login", "/forgot-password", "/privacy", "/terms"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(violations).toEqual([]);
});

test("the dashboard, event form and invite page run without CSP violations", async ({
  page,
  browser,
}) => {
  const violations = watchForCspViolations(page);
  await signUpHost(page);
  const { inviteHref } = await createInvite(page);
  await page.goto("/dashboard");
  await page.goto("/dashboard/settings");

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const guestViolations = watchForCspViolations(guest);
  await guest.goto(inviteHref);
  await guest.waitForLoadState("networkidle");
  await guestContext.close();

  expect([...violations, ...guestViolations]).toEqual([]);
});

test("robots.txt and the sitemap advertise the public pages and nothing else", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(robots).toContain("Disallow: /r/");
  expect(robots).toContain("User-Agent: GPTBot");
  for (const path of ["/privacy", "/faq", "/compare/evite", "/invites/birthday"]) {
    expect(sitemap).toContain(`${path}</loc>`);
  }
  expect(sitemap).toContain("<lastmod>");
  expect(sitemap).not.toContain("/signup");
});

test("the admin pages look like they don't exist to everyone else", async ({ page }) => {
  const paths = ["/admin", "/admin/hosts", "/admin/events", "/admin/moderation"];
  const expectNothing = async (email?: string, own: string[] = []) => {
    for (const path of [...paths, ...own]) {
      const response = await page.goto(path);
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Admin pages" })).toHaveCount(0);
      // The tab title must not name the page either.
      await expect(page).toHaveTitle(/Page not found/);
      // Nothing of the lists may sit in the page's source, not even their own address.
      if (email) expect(await response?.text()).not.toContain(email);
      expect(response?.headers()["cross-origin-resource-policy"]).toBe("same-origin");
    }
  };

  // Signed out.
  await expectNothing();

  // Signed in, but not an admin.
  const { email } = await signUpHost(page);
  // Not even the admin pages about themselves.
  const { eventId } = await createInvite(page, "Book club");
  const [me] = await withDatabase((sql) => sql`SELECT id FROM "user" WHERE email = ${email}`);
  await expectNothing(email, [`/admin/events/${eventId}`, `/admin/hosts/${me?.id}`]);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Lina", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Admin" })).toHaveCount(0);
});

test("creating events in a burst is rate-limited with a friendly message", async ({ page }) => {
  await signUpHost(page);
  for (let i = 0; i < 5; i++) await createInvite(page, `Burst ${i}`);

  await page.goto("/dashboard/events/new");
  await page.getByLabel("Event name").fill("One too many");
  await page.getByLabel("Starts").fill("2030-01-10T16:00");
  await page.getByLabel("Place name").fill("Somewhere");
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(
    page.getByText("You've created 5 events in the last hour. Take a short break, then try again."),
  ).toBeVisible();
});
