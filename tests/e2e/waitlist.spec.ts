import { waitForEmail } from "./mailpit";
import { createInvite, expect, signUpHost, test, uniqueEmail } from "./support";

test("a full event puts guests on a waitlist, and a spot that opens goes to the first", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Rooftop dinner");

  // The host limits the event to two people.
  await page.goto(`/dashboard/events/${eventId}/edit`);
  await page.getByText("Link, deadline & guest limit").click();
  await page.getByRole("switch", { name: "Limit how many people can come" }).click();
  await page.getByLabel("Most people who can come").fill("2");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/events/${eventId}$`));
  await expect(page.getByText("0 of 2 spots taken")).toBeVisible();

  // Ana takes both spots: she brings no one, the limit counts people, and maybe doesn't count.
  const ana = await (await browser.newContext()).newPage();
  await ana.goto(inviteHref);
  await expect(ana.getByText("2 spots left")).toBeVisible();
  await ana.getByRole("radio", { name: "Going" }).click();
  await ana.getByLabel("Your name").fill("Ana");
  await ana.getByRole("button", { name: "Send response" }).click();
  await expect(ana.getByText("You're in!")).toBeVisible();

  const sami = await (await browser.newContext()).newPage();
  await sami.goto(inviteHref);
  await sami.getByRole("radio", { name: "Going" }).click();
  await sami.getByLabel("Your name").fill("Sami");
  await sami.getByRole("button", { name: "Send response" }).click();
  await expect(sami.getByText("You're in!")).toBeVisible();

  // Ben finds it full, and is asked for an email out in the open before joining.
  const benEmail = uniqueEmail("ben");
  const ben = await (await browser.newContext()).newPage();
  await ben.goto(inviteHref);
  await expect(ben.getByText("This event is full, but there's a waitlist.")).toBeVisible();
  await ben.getByRole("radio", { name: "Join waitlist" }).click();
  await ben.getByLabel("Your name").fill("Ben");
  await expect(ben.getByText("We'll write when you have a spot.")).toBeVisible();
  await ben.getByLabel("Email for updates").fill(benEmail);
  await ben.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(ben.getByRole("heading", { name: "You're on the waitlist" })).toBeVisible();
  await waitForEmail(benEmail, "You're on the waitlist for Rooftop dinner");
  await ben.reload();
  await expect(ben.getByRole("heading", { name: "You're on the waitlist" })).toBeVisible();

  // Cleo joins after him, without an email.
  const cleo = await (await browser.newContext()).newPage();
  await cleo.goto(inviteHref);
  await cleo.getByRole("radio", { name: "Join waitlist" }).click();
  await cleo.getByLabel("Your name").fill("Cleo");
  await cleo.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(cleo.getByText("Open this invite again to see if you have a spot")).toBeVisible();

  // The host sees who's waiting, in order.
  await page.reload();
  await expect(page.getByText("2 of 2 spots taken")).toBeVisible();
  const waitlist = page.getByRole("region", { name: /^Waitlist/ });
  await expect(waitlist.getByText("Number 1 on the waitlist")).toBeVisible();
  await expect(waitlist.getByRole("listitem").first()).toContainText("Ben");
  await expect(waitlist.getByRole("listitem").nth(1)).toContainText("No email");

  // Ana drops out: Ben gets her spot and hears about it.
  await page.getByRole("button", { name: "Remove Ana's response" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("The first person on the waitlist who fits gets the spot");
  await confirm.getByRole("button", { name: "Remove response" }).click();
  await expect(page.getByText("Response removed")).toBeVisible();
  const promoted = await waitForEmail(benEmail, "You have a spot at Rooftop dinner");
  expect(promoted.Attachments?.some((file) => file.FileName.endsWith(".ics"))).toBe(true);
  await page.reload();
  await expect(waitlist.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByText("Ben moved up from the waitlist")).toBeVisible();
  await ben.reload();
  await expect(ben.getByText("Your response: Going")).toBeVisible();

  // The host lets Cleo in anyway, over the limit.
  await waitlist.getByRole("button", { name: "Let Cleo in" }).click();
  await expect(confirm).toContainText("They left no email, so tell them yourself.");
  await expect(confirm).toContainText("That's 1 person over your limit of 2.");
  await confirm.getByRole("button", { name: "Let in" }).click();
  await expect(page.getByText("Cleo has a spot")).toBeVisible();
  await expect(waitlist).toBeHidden();
  await expect(page.getByText("1 over your limit")).toBeVisible();
});

test("a guest who is going can't bring more people than fit, and keeps their spot", async ({
  page,
  browser,
}) => {
  await signUpHost(page);
  const { eventId, inviteHref } = await createInvite(page, "Boat trip");
  await page.goto(`/dashboard/events/${eventId}/edit`);
  await page.getByText("What guests are asked").click();
  await page.getByRole("switch", { name: "Let guests bring others (+1s)" }).click();
  await page.getByText("Link, deadline & guest limit").click();
  await page.getByRole("switch", { name: "Limit how many people can come" }).click();
  await page.getByLabel("Most people who can come").fill("2");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("0 of 2 spots taken")).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(inviteHref);
  await guest.getByRole("radio", { name: "Going" }).click();
  await guest.getByLabel("Your name").fill("Omar");
  await guest.getByRole("button", { name: "Send response" }).click();
  await expect(guest.getByText("You're in!")).toBeVisible();

  // Someone else takes the last spot while Omar thinks about bringing his brother.
  const other = await (await browser.newContext()).newPage();
  await other.goto(inviteHref);
  await other.getByRole("radio", { name: "Going" }).click();
  await other.getByLabel("Your name").fill("Mia");
  await other.getByRole("button", { name: "Send response" }).click();
  await expect(other.getByText("You're in!")).toBeVisible();

  await guest.getByRole("button", { name: "Change my response" }).click();
  await guest.getByRole("radio", { name: "+1 person" }).click();
  await guest.getByRole("button", { name: "Update response" }).click();
  await expect(
    guest.getByText("There's no room for more people. Your answer stays as it was."),
  ).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("Your response: Going")).toBeVisible();
  await page.reload();
  await expect(page.getByText("2 of 2 spots taken")).toBeVisible();
});
