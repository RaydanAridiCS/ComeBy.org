import type { Browser } from "@playwright/test";
import { waitForEmail } from "./mailpit";
import { createInvite, expect, signUpHost, test, withDatabase } from "./support";

/**
 * Needs the app started with ADMIN_EMAILS=<E2E_ADMIN_EMAIL>, for example:
 *   ADMIN_EMAILS=e2e-admin@example.com pnpm start
 *   E2E_ADMIN_EMAIL=e2e-admin@example.com pnpm run test:e2e
 * CI does both. Without E2E_ADMIN_EMAIL these tests are skipped.
 */
const adminEmail = process.env.E2E_ADMIN_EMAIL;
// Mailpit keeps old emails between runs, so titles are unique to this run.
const run = Math.random().toString(36).slice(2, 7);

test.skip(!adminEmail, "E2E_ADMIN_EMAIL is not set");
// One shared admin address, so these tests take turns (the mobile project skips them).
test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await withDatabase((sql) => sql`DELETE FROM "user" WHERE email = ${adminEmail ?? ""}`);
});

/** Different visitors report the event. The third report hides it automatically. */
async function report(browser: Browser, inviteHref: string, visitors = 3) {
  for (let i = 0; i < visitors; i++) {
    // Reports count once per network, so each reporter gets their own address.
    const context = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": `10.99.${i}.${Math.floor(Math.random() * 250) + 1}` },
    });
    const visitor = await context.newPage();
    await visitor.goto(inviteHref);
    // The dialog loads on demand, so retry the click until the page has hydrated.
    await expect(async () => {
      await visitor.getByRole("button", { name: "Report this event" }).click();
      await expect(visitor.getByRole("dialog")).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await visitor.getByRole("radio", { name: "Scam or phishing" }).click();
    await visitor.getByLabel("Details (optional)").fill("Asks everyone to send money first");
    await visitor.getByRole("button", { name: "Send report" }).click();
    // The report that hides the event re-renders the page into the "under review" view.
    // `first()`: the hidden page's title is also read out by Next's route announcer.
    await expect(
      visitor.getByText(/Thanks\. We'll take a look\.|This event is under review/).first(),
    ).toBeVisible();
    await context.close();
  }
}

test("the admin opens a host and an event, hides it, and deletes the event and the account", async ({
  page,
  browser,
}) => {
  await signUpHost(page, { email: adminEmail ?? "" });
  const hostContext = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `10.97.0.${Math.floor(Math.random() * 250) + 1}` },
  });
  const host = await hostContext.newPage();
  const { email } = await signUpHost(host, { name: "Maya" });
  const brunch = await createInvite(host, `Rooftop brunch ${run}`);
  const picnic = await createInvite(host, `River picnic ${run}`);
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(brunch.inviteHref);
  await guest.getByRole("radio", { name: "Going" }).click();
  await guest.getByLabel("Your name").fill("Sami Guest");
  await guest.getByRole("button", { name: "Send response" }).click();
  await expect(guest.getByText("You're in!")).toBeVisible();

  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Lina", exact: true }).click();
  await page.getByRole("menuitem", { name: "Admin" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText(/new in the last 7 days/).first()).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin pages" });

  // The host, and from there their event.
  await nav.getByRole("link", { name: "Hosts" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: email })).toContainText("2 events");
  await page
    .getByRole("listitem")
    .filter({ hasText: email })
    .getByRole("link", { name: "Maya" })
    .click();
  await expect(page.getByRole("heading", { name: "Maya" })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/hosts\/.+/);
  const row = page.getByRole("listitem").filter({ hasText: `Rooftop brunch ${run}` });
  await expect(row).toContainText("1 going · 0 maybe · 0 can't go");
  await row.getByRole("link", { name: `Rooftop brunch ${run}` }).click();
  await expect(page.getByRole("heading", { name: `Rooftop brunch ${run}` })).toBeVisible();
  // By role, because Next.js keeps the page before this one in the document, hidden.
  await expect(page.getByRole("article").getByText("Hosted by Maya")).toBeVisible();
  // The guest is counted, never named.
  expect(await page.content()).not.toContain("Sami Guest");

  // Hide it, and show it again.
  await page.getByRole("button", { name: "Hide" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Hide" }).click();
  await expect(page.getByText("Event hidden.")).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "This event is under review" })).toBeVisible();
  await page.getByRole("button", { name: "Show again" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Show again" }).click();
  await expect(page.getByText("Event restored.")).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: `Rooftop brunch ${run}` })).toBeVisible();

  // Delete the event: back to the list, and the link is dead.
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toContainText("has 1 response.");
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/admin\/events$/);
  await expect(page.getByRole("heading", { name: "Events" })).toBeVisible();
  await expect(page.getByRole("link", { name: `River picnic ${run}` })).toBeVisible();
  await expect(page.getByRole("link", { name: `Rooftop brunch ${run}` })).toHaveCount(0);
  await guest.goto(brunch.inviteHref);
  await expect(guest.getByRole("heading", { name: "Invite not found" })).toBeVisible();

  // Delete the account: signed out, gone from the list, and the other invite with it.
  await nav.getByRole("link", { name: "Hosts" }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: email })
    .getByRole("link", { name: "Maya" })
    .click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("heading", { name: "Delete Maya's account?" })).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL(/\/admin\/hosts$/);
  await expect(page.getByRole("heading", { name: "Hosts" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: email })).toHaveCount(0);
  await guest.goto(picnic.inviteHref);
  await expect(guest.getByRole("heading", { name: "Invite not found" })).toBeVisible();
  await host.goto("/dashboard");
  await expect(host).toHaveURL(/\/login/);

  // Every step is on record, and the admin's own account offers neither button.
  await nav.getByRole("link", { name: "Moderation" }).click();
  const log = page.getByRole("region", { name: "Recent actions" });
  await expect(log.getByText(`hid "Rooftop brunch ${run}"`)).toBeVisible();
  await expect(log.getByText(`deleted the account of ${email}`)).toBeVisible();
  await nav.getByRole("link", { name: "Hosts" }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: adminEmail ?? "" })
    .getByRole("link")
    .click();
  await expect(page.getByText("This is an admin account")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete account" })).toHaveCount(0);
  await guestContext.close();
  await hostContext.close();
});

test("a reported event is hidden, the admin is told, and can restore it", async ({
  page,
  browser,
}) => {
  await signUpHost(page, { email: adminEmail ?? "" });
  const { eventId, inviteHref } = await createInvite(page, `Totally legit giveaway ${run}`);

  await report(browser, inviteHref);

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(inviteHref);
  await expect(guest.getByRole("heading", { name: "This event is under review" })).toBeVisible();
  // A proper page: its own tab title and a way out.
  await expect(guest).toHaveTitle(/This event is under review/);
  await expect(guest.getByRole("link", { name: "Go home" })).toBeVisible();

  // The host is told what happened and who to write to, and nothing offers to share it.
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Your invite is hidden while we take a look")).toBeVisible();
  await expect(page.getByRole("link", { name: "hello@comeby.org" })).toBeVisible();
  await expect(page.getByRole("img", { name: "QR code for this invite" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveCount(0);
  await expect(page.getByText("Updates live")).toHaveCount(0);

  // The operator gets an email about it.
  const alert = await waitForEmail(
    adminEmail ?? "",
    `Event hidden after reports: Totally legit giveaway ${run}`,
  );
  expect(alert.Text).toContain(`Totally legit giveaway ${run}`);

  await page.goto("/admin/moderation");
  await expect(page.getByRole("heading", { name: "Moderation" })).toBeVisible();
  const card = page.getByRole("listitem").filter({ hasText: `Totally legit giveaway ${run}` });
  await expect(card.getByText("Hidden")).toBeVisible();
  await expect(card.getByText("Asks everyone to send money first").first()).toBeVisible();
  await card.getByRole("button", { name: "Restore" }).click();
  await page.getByRole("button", { name: "Restore" }).last().click();
  await expect(page.getByText("Event restored.")).toBeVisible();
  await expect(page.getByText(`restored "Totally legit giveaway ${run}"`)).toBeVisible();

  await guest.reload();
  await expect(guest.getByRole("heading", { name: `Totally legit giveaway ${run}` })).toBeVisible();
  await guestContext.close();
});

test("an admin deletes a reported event for good", async ({ page, browser }) => {
  await signUpHost(page, { email: adminEmail ?? "" });
  const { inviteHref } = await createInvite(page, `Phishing party ${run}`);
  await report(browser, inviteHref);

  await page.goto("/admin/moderation");
  const card = page.getByRole("listitem").filter({ hasText: `Phishing party ${run}` });
  await card.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete" }).last().click();
  await expect(page.getByText("Event deleted.")).toBeVisible();
  await expect(page.getByText(`deleted "Phishing party ${run}"`)).toBeVisible();

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(inviteHref);
  await expect(guest.getByRole("heading", { name: "Invite not found" })).toBeVisible();
  await guestContext.close();
});

test("an admin suspends a host and lets them back in", async ({ page, browser }) => {
  await signUpHost(page, { email: adminEmail ?? "" });
  const hostContext = await browser.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `10.98.0.${Math.floor(Math.random() * 250) + 1}` },
  });
  const host = await hostContext.newPage();
  const { email } = await signUpHost(host, { name: "Rami" });
  const reported = await createInvite(host, `Free concert tickets ${run}`);
  const other = await createInvite(host, `Quiet dinner ${run}`);
  // One report is enough to reach the queue; the invite itself is still up.
  await report(browser, reported.inviteHref, 1);

  await page.goto("/admin/moderation");
  const card = page.getByRole("listitem").filter({ hasText: `Free concert tickets ${run}` });
  await expect(card.getByText("Visible")).toBeVisible();
  await card.getByRole("button", { name: "Suspend host" }).click();
  await expect(page.getByRole("heading", { name: "Suspend Rami?" })).toBeVisible();
  await page.getByRole("button", { name: "Suspend host" }).last().click();
  await expect(page.getByText("Host suspended.")).toBeVisible();
  await expect(card.getByText("Host suspended")).toBeVisible();
  await expect(card.getByRole("button", { name: "Suspend host" })).toHaveCount(0);

  // Both invites are under review, also the one nobody reported.
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  for (const { inviteHref } of [reported, other]) {
    await guest.goto(inviteHref);
    await expect(guest.getByRole("heading", { name: "This event is under review" })).toBeVisible();
  }

  // The host is signed out everywhere, and told why when they try again.
  await host.goto("/dashboard");
  await expect(host).toHaveURL(/\/login/);
  const signIn = async () => {
    await host.getByLabel("Email").fill(email);
    await host.getByLabel("Password").fill("correct-horse-battery");
    await host.getByRole("button", { name: "Sign in", exact: true }).click();
  };
  await host.waitForLoadState("networkidle");
  await signIn();
  await expect(host.getByText(/This account is suspended.*hello@comeby\.org/)).toBeVisible();

  const suspended = page.getByRole("region", { name: "Suspended hosts" });
  await suspended
    .getByRole("listitem")
    .filter({ hasText: email })
    .getByRole("button", { name: "Lift suspension" })
    .click();
  await expect(page.getByRole("heading", { name: "Let Rami back in?" })).toBeVisible();
  await page.getByRole("button", { name: "Lift suspension" }).last().click();
  await expect(page.getByText("Suspension lifted.")).toBeVisible();
  await expect(suspended.getByText(email)).toHaveCount(0);
  await expect(page.getByText(`lifted the suspension of ${email}`)).toBeVisible();

  await signIn();
  await expect(host).toHaveURL(/\/dashboard$/);
  await guest.goto(other.inviteHref);
  await expect(guest.getByRole("heading", { name: `Quiet dinner ${run}` })).toBeVisible();
  await guestContext.close();
  await hostContext.close();
});

test("three reports hide a comment until an admin shows it again or deletes it", async ({
  page,
  browser,
}) => {
  await signUpHost(page, { email: adminEmail ?? "" });
  const { eventId, inviteHref } = await createInvite(page, `Movie night ${run}`);
  await page.goto(`/dashboard/events/${eventId}/edit`);
  await page.locator("summary").filter({ hasText: "Privacy" }).click();
  await page.getByRole("radio", { name: "Names of who's going" }).click();
  await page.getByRole("switch", { name: "Comments wall" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/events/${eventId}$`));

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(inviteHref);
  await guest.getByRole("radio", { name: "Going" }).click();
  await guest.getByLabel("Your name").fill("Sami");
  await guest.getByRole("button", { name: "Send response" }).click();
  await expect(guest.getByText("You're in!")).toBeVisible();
  await guest.getByLabel("Add a comment").fill(`Cheap watches at my shop ${run}`);
  await guest.getByRole("button", { name: "Post" }).click();
  await expect(guest.getByText(`Cheap watches at my shop ${run}`)).toBeVisible();

  for (let i = 0; i < 3; i++) {
    const context = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": `10.98.${i}.${Math.floor(Math.random() * 250) + 1}` },
    });
    const visitor = await context.newPage();
    await visitor.goto(inviteHref);
    await visitor.getByRole("button", { name: "Report Sami's comment" }).click();
    await visitor.getByRole("button", { name: "Report", exact: true }).click();
    await expect(visitor.getByText("Thanks. We'll take a look.")).toBeVisible();
    await context.close();
  }
  await guest.reload();
  await expect(guest.getByText(`Cheap watches at my shop ${run}`)).toHaveCount(0);

  // The host can't show it again, only delete it; the operator decides.
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByText("Hidden after reports")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show Sami's comment again" })).toHaveCount(0);

  await page.goto("/admin/moderation");
  const hidden = page.getByRole("region", { name: "Hidden comments" });
  const item = hidden.getByRole("listitem").filter({ hasText: `Cheap watches at my shop ${run}` });
  await expect(item).toContainText("Sami");
  await expect(item).toContainText(`Movie night ${run}`);
  await item.getByRole("button", { name: "Show again" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Show again" }).click();
  await expect(page.getByText("Comment shown again")).toBeVisible();
  await expect(item).toHaveCount(0);
  await guest.reload();
  await expect(guest.getByText(`Cheap watches at my shop ${run}`)).toBeVisible();
  await expect(page.getByText(`showed a comment on "Movie night ${run}" again`)).toBeVisible();
  await guestContext.close();
});
