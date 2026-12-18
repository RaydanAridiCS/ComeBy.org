import { describe, expect, it } from "vitest";
import { newEventDefaults } from "@/features/events/form-values";
import { eventFormSchema } from "@/features/events/schema";
import { rsvpFormSchema } from "@/features/rsvp/schema";

const valid = {
  ...newEventDefaults("Lina"),
  title: "Picnic",
  startsAt: "2026-11-05T16:00",
  timezone: "Europe/London",
};

describe("event form schema", () => {
  it("accepts a minimal event", () => {
    expect(eventFormSchema.safeParse(valid).success).toBe(true);
  });

  it("requires the end to be after the start", () => {
    const result = eventFormSchema.safeParse({ ...valid, endsAt: "2026-11-05T15:00" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("eventForm.errorEndBeforeStart");
  });

  it("requires the RSVP deadline to be before the start", () => {
    const result = eventFormSchema.safeParse({ ...valid, rsvpDeadline: "2026-11-06T10:00" });
    expect(result.error?.issues[0]?.message).toBe("eventForm.errorDeadlineAfterStart");
  });

  it("rejects reserved event links", () => {
    const result = eventFormSchema.safeParse({ ...valid, slug: "login" });
    expect(result.error?.issues[0]?.message).toBe("eventForm.slugReserved");
  });

  it("lowercases custom links", () => {
    expect(eventFormSchema.parse({ ...valid, slug: "Linas-BDay" }).slug).toBe("linas-bday");
  });

  it("allows at most 3 custom questions", () => {
    const question = {
      id: "q",
      label: "Food?",
      type: "text" as const,
      required: false,
      choices: [],
    };
    const result = eventFormSchema.safeParse({
      ...valid,
      customQuestions: [question, question, question, question],
    });
    expect(result.success).toBe(false);
  });

  it("needs two choices for multiple-choice questions", () => {
    const result = eventFormSchema.safeParse({
      ...valid,
      customQuestions: [
        { id: "q", label: "Day?", type: "choice", required: true, choices: ["Sat"] },
      ],
    });
    expect(result.error?.issues[0]?.message).toBe("eventForm.errorChoicesNeeded");
  });

  it("requires a link for online events", () => {
    const result = eventFormSchema.safeParse({ ...valid, locationType: "online", onlineUrl: "" });
    expect(result.success).toBe(false);
  });

  it("refuses a link longer than any real one", () => {
    const long = `https://meet.example.com/${"a".repeat(2100)}`;
    const result = eventFormSchema.safeParse({ ...valid, locationType: "online", onlineUrl: long });
    expect(result.error?.issues[0]?.message).toBe("eventForm.errorInvalidUrl");
  });
});

describe("RSVP form schema", () => {
  it("requires a name", () => {
    const result = rsvpFormSchema.safeParse({ status: "going", name: "  " });
    expect(result.error?.issues[0]?.message).toBe("rsvp.nameRequired");
  });

  it("limits +1s and message length", () => {
    expect(rsvpFormSchema.safeParse({ status: "going", name: "Omar", plusOnes: 6 }).success).toBe(
      false,
    );
    expect(
      rsvpFormSchema.safeParse({ status: "going", name: "Omar", message: "x".repeat(301) }).success,
    ).toBe(false);
  });

  it("refuses an email longer than an address can be", () => {
    const email = `${"a".repeat(250)}@example.com`;
    const result = rsvpFormSchema.safeParse({ status: "going", name: "Omar", email });
    expect(result.success).toBe(false);
  });

  it("takes no more answers than an event can have questions", () => {
    const answers = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`q${i}`, "yes"]));
    const result = rsvpFormSchema.safeParse({ status: "going", name: "Omar", answers });
    expect(result.error?.issues[0]?.message).toBe("errors.validation");
    expect(
      rsvpFormSchema.safeParse({ status: "going", name: "Omar", answers: { q1: "yes" } }).success,
    ).toBe(true);
  });
});
