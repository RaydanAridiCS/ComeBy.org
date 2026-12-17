import { describe, expect, it } from "vitest";
import { COMEBY_PALETTE, EMAIL_COLORS, EMAIL_MIN_CONTRAST, emailPalette } from "@/emails/palette";
import { guestNudge, hostRsvpAlert, rsvpConfirmation } from "@/emails/templates";
import { eventCalendarFile } from "@/lib/calendar";
import { contrastRatio, parseColor } from "@/lib/color";
import { renderEmail } from "@/server/services/email.service";
import { THEME_LIST } from "@/themes";

const ratio = (a: string, b: string) => contrastRatio(parseColor(a), parseColor(b));

describe("emailPalette", () => {
  it.each(THEME_LIST.map((theme) => theme.id))("%s gives readable, light colours", (id) => {
    const palette = emailPalette(id);
    for (const color of Object.values(palette)) expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    // The button label on the button, and the bar, links and button against the white card.
    expect(ratio(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(EMAIL_MIN_CONTRAST);
    expect(ratio(palette.accent, EMAIL_COLORS.card)).toBeGreaterThanOrEqual(EMAIL_MIN_CONTRAST);
    // The "When / Where" block stays a light tint with dark text, even for dark themes.
    expect(ratio(EMAIL_COLORS.text, palette.accentSoft)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(EMAIL_COLORS.muted, palette.accentSoft)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps a theme's accent when white already reads on it, and darkens a neon one", () => {
    expect(emailPalette("sunset").accent).toBe("#d12f5f");
    expect(emailPalette("midnight").accent).toBe("#0b1020");
    expect(emailPalette("midnight").onAccent).toBe("#7cf7d4");
  });
});

const event = {
  id: "0190a6f2-0000-7000-8000-000000000001",
  slug: "rooftop-dinner-abc12",
  title: "Rooftop dinner",
  description: "Bring a jacket.",
  status: "active" as const,
  startsAt: new Date("2026-12-05T18:00:00Z"),
  endsAt: null,
  locationType: "physical" as const,
  locationName: "Kayan",
  locationAddress: "Mar Mikhael, Beirut",
  onlineUrl: null,
};

function confirmation(status: "going" | "maybe" | "not_going") {
  return rsvpConfirmation({
    guestName: "Mia",
    eventTitle: event.title,
    status,
    when: "Sat, Dec 5 · 8:00 PM",
    where: "Kayan, Mar Mikhael, Beirut",
    editUrl: "https://comeby.org/r/abc",
    theme: "sunset",
    calendar: eventCalendarFile(event, "https://comeby.org/rooftop-dinner-abc12"),
  });
}

describe("rsvpConfirmation", () => {
  it.each(["going", "maybe"] as const)("attaches the calendar file for %s", async (status) => {
    const email = await renderEmail(confirmation(status));
    expect(email.attachments).toHaveLength(1);
    const [file] = email.attachments ?? [];
    expect(file?.filename).toBe("rooftop-dinner.ics");
    expect(file?.contentType).toMatch(/^text\/calendar/);
    expect(file?.content).toContain("SUMMARY:Rooftop dinner");
    expect(file?.content).toContain("DTSTART:20261205T180000Z");
    expect(file?.content).toContain("LOCATION:Kayan\\, Mar Mikhael\\, Beirut");
    // The plain-text part says so too.
    expect(email.text).toContain("attached as a calendar file");
  });

  it("attaches nothing to a decline, and doesn't mention a calendar", async () => {
    const email = await renderEmail(confirmation("not_going"));
    expect(email.attachments).toBeUndefined();
    expect(email.text).not.toContain("calendar");
    expect(email.subject).toBe("You can't make it to Rooftop dinner");
  });

  it("reads naturally in the subject", () => {
    expect(confirmation("going").subject).toBe("You're going to Rooftop dinner");
    expect(confirmation("maybe").subject).toBe("You said maybe to Rooftop dinner");
  });

  it("is themed, light, and fits a phone", async () => {
    const { html } = await renderEmail(confirmation("going"));
    expect(html).toContain(emailPalette("sunset").accent);
    expect(html).toContain('name="viewport"');
    expect(html).toContain('name="color-scheme" content="light"');
  });
});

describe("host and account emails", () => {
  it("keep Comeby's colours", async () => {
    const { html } = await renderEmail(
      hostRsvpAlert({
        guestName: "Mia",
        eventTitle: "Rooftop dinner",
        status: "going",
        message: "See you there",
        totals: { going: 1, maybe: 0, notGoing: 0, waitlisted: 0 },
        dashboardUrl: "https://comeby.org/dashboard",
      }),
    );
    expect(html).toContain(COMEBY_PALETTE.accent);
    expect(html).not.toContain(emailPalette("sunset").accent);
  });

  it("word the answer as a sentence", () => {
    const alert = (status: string, from?: string) =>
      hostRsvpAlert({
        guestName: "Mia",
        eventTitle: "Rooftop dinner",
        status,
        ...(from ? { from } : {}),
        message: null,
        totals: { going: 1, maybe: 0, notGoing: 0, waitlisted: 0 },
        dashboardUrl: "https://comeby.org/dashboard",
      }).subject;
    expect(alert("going")).toBe("Mia is going to Rooftop dinner");
    expect(alert("not_going")).toBe("Mia can't make it to Rooftop dinner");
    expect(alert("maybe", "going")).toBe("Mia changed to maybe for Rooftop dinner");
  });

  it("head a changed answer as a change, not a new response", async () => {
    const { text } = await renderEmail(
      hostRsvpAlert({
        guestName: "Mia",
        eventTitle: "Rooftop dinner",
        status: "maybe",
        from: "going",
        message: null,
        totals: { going: 0, maybe: 1, notGoing: 0, waitlisted: 0 },
        dashboardUrl: "https://comeby.org/dashboard",
      }),
    );
    expect(text).toContain("A RESPONSE CHANGED FOR ROOFTOP DINNER");
    expect(text).toContain("Mia changed their answer from going to maybe.");
    expect(text).not.toContain("NEW RESPONSE");
  });
});

describe("guestNudge", () => {
  it("says why the address got it: the host asked", async () => {
    const { text } = await renderEmail(
      guestNudge({
        eventTitle: "Rooftop dinner",
        hostName: "Lina",
        when: "Sat, Dec 5 · 8:00 PM",
        where: null,
        eventUrl: "https://comeby.org/rooftop-dinner-abc12",
        theme: "midnight",
      }),
    );
    expect(text).toContain("because Lina asked us to remind you about Rooftop dinner");
    expect(text).not.toContain("because of activity on comeby.org");
  });
});
