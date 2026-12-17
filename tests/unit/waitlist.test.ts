import { beforeEach, describe, expect, it } from "vitest";
import { type RsvpFormValues, rsvpFormSchema } from "@/features/rsvp/schema";
import type { EventRecord, RsvpRecord } from "@/server/repositories/types";
import { createEventService } from "@/server/services/event.service";
import { createRsvpService, type RsvpCredential } from "@/server/services/rsvp.service";
import { createFakeWorld, type FakeWorld, makeEvent } from "./support/fakes";

const answer = (overrides: Partial<RsvpFormValues> = {}): RsvpFormValues =>
  rsvpFormSchema.parse({ status: "going", name: "Guest", ...overrides });

describe("guest limit and waitlist", () => {
  let world: FakeWorld;
  let service: ReturnType<typeof createRsvpService>;
  let event: EventRecord;
  let clock: number;

  beforeEach(() => {
    world = createFakeWorld();
    service = createRsvpService(world.deps);
    clock = new Date("2026-10-17T12:00:00Z").getTime();
    event = makeEvent({ capacity: 2, allowPlusOnes: true, maxPlusOnes: 5 });
    world.events.set(event.id, event);
  });

  /** One answer, a minute after the one before, so the waitlist has an order. */
  async function submit(
    name: string,
    overrides: Partial<RsvpFormValues> = {},
    credential: RsvpCredential | null = null,
  ) {
    clock += 60_000;
    world.setNow(new Date(clock));
    return service.submit({
      eventId: event.id,
      values: answer({ name, email: `${name.toLowerCase()}@example.com`, ...overrides }),
      credential,
      deviceKey: name,
    });
  }
  const statusOf = (rsvp: RsvpRecord) => world.rsvps.get(rsvp.id)?.status;
  const promotedJobs = () =>
    world.jobs
      .filter((job) => job.name === "guest.promoted")
      .map((job) => (job.data as { rsvpId: string }).rsvpId);

  it("puts guests on the waitlist once the event is full, and leaves maybes out of the count", async () => {
    expect((await submit("Ana")).rsvp.status).toBe("going");
    expect((await submit("Ben", { status: "maybe" })).rsvp.status).toBe("maybe");
    expect((await submit("Cleo")).rsvp.status).toBe("going");
    const late = await submit("Dana");
    expect(late.rsvp.status).toBe("waitlisted");
    expect(late.rsvp.waitlistedAt).toBeInstanceOf(Date);
    // "Maybe" never waits.
    expect((await submit("Eli", { status: "maybe" })).rsvp.status).toBe("maybe");
  });

  it("counts the people a guest brings", async () => {
    expect((await submit("Ana", { plusOnes: 2 })).rsvp.status).toBe("waitlisted");
    expect((await submit("Ben", { plusOnes: 1 })).rsvp.status).toBe("going");
  });

  it("gives a freed spot to the guest who waited longest, once, with one email", async () => {
    const ana = await submit("Ana");
    await submit("Ben");
    const cleo = await submit("Cleo");
    const dana = await submit("Dana");

    await submit("Ana", { status: "not_going" }, ana.credential);

    expect(statusOf(cleo.rsvp)).toBe("going");
    expect(world.rsvps.get(cleo.rsvp.id)?.waitlistedAt).toBeNull();
    expect(statusOf(dana.rsvp)).toBe("waitlisted");
    expect(promotedJobs()).toEqual([cleo.rsvp.id]);
    expect(world.activity.filter((item) => item.type === "rsvp_promoted")).toHaveLength(1);
  });

  it("skips a guest who brings more people than there is room for", async () => {
    const ana = await submit("Ana");
    await submit("Ben");
    const group = await submit("Cleo", { plusOnes: 1 });
    const alone = await submit("Dana");

    await service.deleteByGuest({ eventId: event.id, credential: ana.credential });

    expect(statusOf(group.rsvp)).toBe("waitlisted");
    expect(statusOf(alone.rsvp)).toBe("going");
  });

  it("moves guests up when someone brings fewer people, and when the host removes someone", async () => {
    const pair = await submit("Ana", { plusOnes: 1 });
    const ben = await submit("Ben");
    const cleo = await submit("Cleo");

    await submit("Ana", { plusOnes: 0 }, pair.credential);
    expect(statusOf(ben.rsvp)).toBe("going");
    expect(statusOf(cleo.rsvp)).toBe("waitlisted");

    await service.removeByHost(event.hostId, event.id, ben.rsvp.id);
    expect(statusOf(cleo.rsvp)).toBe("going");
  });

  it("keeps a waiting guest's place when they edit, and takes them off when they can't come", async () => {
    await submit("Ana", { plusOnes: 1 });
    const ben = await submit("Ben");
    const cleo = await submit("Cleo");

    const edited = await submit("Ben", { message: "Fingers crossed" }, ben.credential);
    expect(edited.rsvp).toMatchObject({
      status: "waitlisted",
      waitlistedAt: ben.rsvp.waitlistedAt,
      message: "Fingers crossed",
    });
    expect((await world.deps.repos.rsvps.listWaitlisted(event.id)).map((r) => r.name)).toEqual([
      "Ben",
      "Cleo",
    ]);

    const left = await submit("Ben", { status: "not_going" }, ben.credential);
    expect(left.rsvp).toMatchObject({ status: "not_going", waitlistedAt: null });
    // Coming back means the end of the line.
    await submit("Ben", {}, ben.credential);
    expect((await world.deps.repos.rsvps.listWaitlisted(event.id)).map((r) => r.id)).toEqual([
      cleo.rsvp.id,
      ben.rsvp.id,
    ]);
  });

  it("lets a waiting guest in right away when they bring fewer people", async () => {
    await submit("Ana");
    const group = await submit("Ben", { plusOnes: 3 });
    expect(group.rsvp.status).toBe("waitlisted");
    const alone = await submit("Ben", { plusOnes: 0 }, group.credential);
    expect(alone.rsvp.status).toBe("going");
  });

  it("refuses extra people who don't fit, and leaves the guest's answer alone", async () => {
    const ana = await submit("Ana");
    await submit("Ben");
    await expect(submit("Ana", { plusOnes: 1 }, ana.credential)).rejects.toMatchObject({
      code: "validation",
      params: { count: 0 },
      fieldErrors: { plusOnes: "rsvp.notEnoughSpots" },
    });
    expect(world.rsvps.get(ana.rsvp.id)).toMatchObject({ status: "going", plusOnes: 0 });
  });

  it("fills new spots when the limit goes up or away, and takes none when it goes down", async () => {
    const events = createEventService(world.deps);
    const setLimit = (capacity: number | null) =>
      events.update(
        event.hostId,
        event.id,
        {
          title: event.title,
          hostName: event.hostName,
          description: "",
          startsAt: "2026-10-20T16:00",
          endsAt: "",
          timezone: "UTC",
          locationType: "physical",
          locationName: "Park",
          locationAddress: "",
          onlineUrl: "",
          theme: "confetti",
          phoneMode: "optional",
          allowMessage: true,
          allowPlusOnes: true,
          maxPlusOnes: 5,
          customQuestions: [],
          guestListVisibility: "count",
          commentsEnabled: false,
          reminderEnabled: true,
          capacity,
          slug: "",
          rsvpDeadline: "",
        },
        { notifyGuests: false },
      );
    const ana = await submit("Ana");
    const ben = await submit("Ben");
    const cleo = await submit("Cleo");
    const dana = await submit("Dana");

    expect((await setLimit(1)).promoted).toBe(0);
    expect([ana, ben].map((guest) => statusOf(guest.rsvp))).toEqual(["going", "going"]);

    expect((await setLimit(3)).promoted).toBe(1);
    expect(statusOf(cleo.rsvp)).toBe("going");

    expect((await setLimit(null)).promoted).toBe(1);
    expect(statusOf(dana.rsvp)).toBe("going");
  });

  it("lets the host choose who gets in, even over the limit", async () => {
    await submit("Ana", { plusOnes: 1 });
    await submit("Ben");
    const cleo = await submit("Cleo", { email: "" });

    await expect(service.promoteByHost("someone-else", event.id, cleo.rsvp.id)).rejects.toThrow(
      "forbidden",
    );
    await service.promoteByHost(event.hostId, event.id, cleo.rsvp.id);
    expect(statusOf(cleo.rsvp)).toBe("going");
    // No address, no email; a second tap changes nothing.
    expect(promotedJobs()).toEqual([]);
    await service.promoteByHost(event.hostId, event.id, cleo.rsvp.id);
    expect(world.activity.filter((item) => item.type === "rsvp_promoted")).toHaveLength(1);
  });

  it("moves nobody up once the event is over, cancelled or hidden", async () => {
    const ana = await submit("Ana", { plusOnes: 1 });
    const ben = await submit("Ben");
    for (const patch of [
      { status: "cancelled" as const },
      { status: "active" as const, hiddenAt: new Date(clock) },
      { hiddenAt: null, startsAt: new Date("2026-10-01T10:00:00Z") },
    ]) {
      await world.deps.repos.events.update(event.id, patch);
      await expect(
        service.promoteByHost(event.hostId, event.id, ben.rsvp.id),
      ).rejects.toMatchObject({ code: expect.stringMatching(/event_cancelled|rsvp_closed/) });
    }
    await service.deleteByGuest({ eventId: event.id, credential: ana.credential });
    expect(statusOf(ben.rsvp)).toBe("waitlisted");
    expect(promotedJobs()).toEqual([]);
  });

  it("doesn't also remind a guest who moves up on the last day", async () => {
    const ana = await submit("Ana", { plusOnes: 1 });
    const ben = await submit("Ben");
    clock = event.startsAt.getTime() - 5 * 60 * 60 * 1000;
    await submit("Ana", { status: "maybe" }, ana.credential);
    expect(world.rsvps.get(ben.rsvp.id)).toMatchObject({
      status: "going",
      reminderSentAt: expect.any(Date),
    });
  });

  it("tells guests how many spots are left, or only whether there are any", async () => {
    expect(await service.publicSpotsLeft(makeEvent())).toBeNull();
    await submit("Ana");
    expect(await service.publicSpotsLeft(event)).toBe(1);
    const secret = { ...event, guestListVisibility: "hidden" as const };
    expect(await service.publicSpotsLeft(secret)).toBe("some");
    await submit("Ben");
    expect(await service.publicSpotsLeft(secret)).toBe(0);
  });

  it("answers without a limit exactly as before", async () => {
    await world.deps.repos.events.update(event.id, { capacity: null });
    for (const name of ["Ana", "Ben", "Cleo"]) {
      expect((await submit(name, { plusOnes: 5 })).rsvp.status).toBe("going");
    }
  });
});
