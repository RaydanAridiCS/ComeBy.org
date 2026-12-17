import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { createInvite, expect, signUpHost, test } from "./support";

test.use({ reducedMotion: "reduce" });

/** Serious and critical WCAG problems on the page as it is now, light and dark. */
async function expectAccessible(page: Page, label: string) {
  // A toast sits over the header for a few seconds; what's under it is checked without it.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 10_000 });
  // From the top, as a visitor arrives: scrolled down, the sticky bar covers what's under it.
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    const serious = results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map(
        (violation) =>
          `${label} (${colorScheme}): ${violation.id} at ${violation.nodes
            .slice(0, 3)
            .map(
              (node) =>
                `${node.target.join(" ")} ${node.html.slice(0, 120)} ${node.failureSummary ?? ""}`,
            )
            .join(", ")}`,
      );
    expect(serious).toEqual([]);
  }
}

/** Turns the wall on, which first needs the guest list to show names. */
async function turnOnComments(page: Page, eventId: string) {
  await page.goto(`/dashboard/events/${eventId}/edit`);
  await page.locator("summary").filter({ hasText: "Privacy" }).click();
  const wall = page.getByRole("switch", { name: "Comments wall" });
  await expect(wall).toBeDisabled();
  await page.getByRole("radio", { name: "Names of who's going" }).click();
  await wall.click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/events/${eventId}$`));
}

test("guests who answered talk on the wall, and the host keeps it tidy", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Board games at Mia's");
  await turnOnComments(page, eventId);
  const hostCard = page.getByRole("region", { name: /^Comments/ });
  await expect(hostCard.getByText("No comments yet.")).toBeVisible();

  // Someone who hasn't answered reads, but can't write.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(inviteHref);
  const visitorWall = visitor.getByRole("region", { name: /^Comments/ });
  await expect(visitorWall.getByText("Answer the invite to post here.")).toBeVisible();
  await expect(visitorWall.getByLabel("Add a comment")).toHaveCount(0);

  // A guest answers, then asks something.
  const ana = await (await browser.newContext()).newPage();
  await ana.goto(inviteHref);
  await ana.getByRole("radio", { name: "Going" }).click();
  await ana.getByLabel("Your name").fill("Ana");
  await ana.getByRole("button", { name: "Send response" }).click();
  await expect(ana.getByText("You're in!")).toBeVisible();
  const anaWall = ana.getByRole("region", { name: /^Comments/ });
  await anaWall.getByRole("button", { name: "Post" }).click();
  await expect(anaWall.getByText("Write something first.")).toBeVisible();
  await anaWall
    .getByLabel("Add a comment")
    .fill("Should I bring Catan?\nI have the expansion too.");
  await expect(anaWall.getByText("253 characters left")).toBeVisible();
  await anaWall.getByRole("button", { name: "Post" }).click();
  await expect(anaWall.getByText("Should I bring Catan?")).toBeVisible();
  await expect(anaWall.getByLabel("Add a comment")).toHaveValue("");
  await expectAccessible(ana, "invite with a comment");

  // The host sees it live and answers.
  await expect(hostCard.getByText("Should I bring Catan?")).toBeVisible();
  await hostCard
    .getByLabel("Write on the wall")
    .fill("Yes please! Parking is behind the building.");
  await hostCard.getByRole("button", { name: "Post" }).click();
  await expect(hostCard.getByText("Parking is behind the building.")).toBeVisible();
  await expectAccessible(page, "event page with comments");

  await visitor.reload();
  const hostComment = visitorWall.getByRole("listitem").first();
  await expect(hostComment).toContainText("Lina");
  await expect(hostComment).toContainText("Host");
  await expect(visitorWall.getByRole("listitem").nth(1)).toContainText("Ana");

  // A stranger reports Ana's comment. One report doesn't hide it.
  await visitorWall.getByRole("button", { name: "Report Ana's comment" }).click();
  await visitorWall.getByRole("button", { name: "Report", exact: true }).click();
  await expect(visitorWall.getByText("Thanks. We'll take a look.")).toBeVisible();

  // The host hides it: it's gone from the invite, and back once shown again.
  await hostCard.getByRole("button", { name: "Hide Ana's comment" }).click();
  await expect(page.getByText("Comment hidden")).toBeVisible();
  await expect(hostCard.getByText("Hidden by you")).toBeVisible();
  await visitor.reload();
  await expect(visitorWall.getByText("Should I bring Catan?")).toHaveCount(0);
  await hostCard.getByRole("button", { name: "Show Ana's comment again" }).click();
  await expect(hostCard.getByText("Hidden by you")).toHaveCount(0);
  await visitor.reload();
  await expect(visitorWall.getByText("Should I bring Catan?")).toBeVisible();

  // Ana deletes her own comment, and posts another; deleting her response takes that one too.
  await ana.reload();
  await anaWall.getByRole("button", { name: "Delete your comment" }).click();
  await anaWall.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(anaWall.getByText("Should I bring Catan?")).toHaveCount(0);
  await expect(anaWall.getByRole("heading", { name: /^Comments/ })).toBeFocused();
  await anaWall.getByLabel("Add a comment").fill("Bringing snacks instead.");
  await anaWall.getByRole("button", { name: "Post" }).click();
  await expect(anaWall.getByText("Bringing snacks instead.")).toBeVisible();
  await ana.getByRole("button", { name: "Delete my response" }).click();
  await expect(ana.getByText("anything you wrote on the invite's wall")).toBeVisible();
  await ana.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(ana.getByText("Your response was deleted")).toBeVisible();
  await visitor.reload();
  await expect(visitorWall.getByText("Bringing snacks instead.")).toHaveCount(0);
  await expect(visitorWall.getByRole("listitem")).toHaveCount(1);

  // The host deletes their own comment.
  await page.reload();
  await hostCard.getByRole("button", { name: "Delete Lina's comment" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Comment deleted")).toBeVisible();
  await expect(hostCard.getByText("No comments yet.")).toBeVisible();
});

test("an invite without names shows no wall, even with comments switched on before", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Quiet dinner");
  await turnOnComments(page, eventId);
  await page.goto(`/dashboard/events/${eventId}/edit`);
  await page.locator("summary").filter({ hasText: "Privacy" }).click();
  await page.getByRole("radio", { name: "Only the number going" }).click();
  await expect(page.getByRole("switch", { name: "Comments wall" })).not.toBeChecked();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/events/${eventId}$`));
  await expect(page.getByRole("region", { name: /^Comments/ })).toHaveCount(0);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(inviteHref);
  await expect(guest.getByRole("radio", { name: "Going" })).toBeVisible();
  await expect(guest.getByRole("region", { name: /^Comments/ })).toHaveCount(0);
});
