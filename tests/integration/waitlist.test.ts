import { beforeEach, describe, expect, it } from "vitest";
import { type RsvpFormValues, rsvpFormSchema } from "@/features/rsvp/schema";
import { createEventService } from "@/server/services/event.service";
import { createRsvpService } from "@/server/services/rsvp.service";
import {
  createEvent,
  createHost,
  createIntegrationDeps,
  eventFormValues,
  repos,
  resetDatabase,
} from "./support";

const guest = (overrides: Partial<RsvpFormValues> = {}): RsvpFormValues =>
  rsvpFormSchema.parse({ status: "going", name: "Omar", ...overrides });

describe("guest limit and waitlist on the real database", () => {
  beforeEach(resetDatabase);

  async function setUp(capacity: number) {
    const { deps, jobs } = createIntegrationDeps();
    const service = createRsvpService(deps);
    const host = await createHost();
    const event = await createEvent(host.id, { capacity, allowPlusOnes: true, maxPlusOnes: 5 });
    const submit = (name: string, overrides: Partial<RsvpFormValues> = {}) =>
      service.submit({
        eventId: event.id,
        values: guest({ name, email: `${name}@example.com`, ...overrides }),
        credential: null,
        deviceKey: name,
      });
    const promotedIds = () =>
      jobs
        .filter((job) => job.name === "guest.promoted")
        .map((job) => (job.data as { rsvpId: string }).rsvpId);
    return { deps, service, host, event, submit, promotedIds };
  }

  it("never lets guests who answer at the same moment go over the limit", async () => {
    const { submit, event } = await setUp(5);
    const results = await Promise.all(
      Array.from({ length: 14 }, (_, i) => submit(`racer-${i}`, { plusOnes: i % 3 })),
    );
    const stats = await repos.rsvps.statsByEvent(event.id);
    expect(stats.guests).toBeLessThanOrEqual(5);
    expect(stats.going + stats.waitlisted).toBe(14);
    expect(results.filter((r) => r.rsvp.status === "going")).toHaveLength(stats.going);
    // Nobody who would fit is left waiting.
    const free = 5 - stats.guests;
    const waiting = await repos.rsvps.listWaitlisted(event.id);
    expect(waiting.every((rsvp) => 1 + rsvp.plusOnes > free)).toBe(true);
  });

  it("never lets guests who change their answer at the same moment go over the limit", async () => {
    const { service, submit, event } = await setUp(4);
    const maybes = await Promise.all(
      Array.from({ length: 10 }, (_, i) => submit(`maybe-${i}`, { status: "maybe" })),
    );
    await Promise.all(
      maybes.map(({ rsvp, credential }) =>
        service.submit({
          eventId: event.id,
          values: guest({ name: rsvp.name }),
          credential,
          deviceKey: rsvp.name,
        }),
      ),
    );
    const stats = await repos.rsvps.statsByEvent(event.id);
    expect(stats).toMatchObject({ going: 4, waitlisted: 6, maybe: 0, guests: 4 });
  });

  it("gives each freed spot to exactly one guest, oldest first, when several drop out at once", async () => {
    const { service, submit, event, promotedIds } = await setUp(3);
    const going = [await submit("a"), await submit("b"), await submit("c")];
    const waiting = [
      await submit("d"),
      await submit("e", { plusOnes: 4 }),
      await submit("f"),
      await submit("g"),
    ];
    const [a, b] = going;
    if (!a || !b) throw new Error("missing guests");
    await Promise.all([
      service.deleteByGuest({ eventId: event.id, credential: a.credential }),
      // The same guest, twice: the second finds nothing to do, or nothing to find.
      service.deleteByGuest({ eventId: event.id, credential: a.credential }).catch(() => undefined),
      service.submit({
        eventId: event.id,
        values: guest({ name: "b", status: "not_going" }),
        credential: b.credential,
        deviceKey: "b",
      }),
    ]);

    const statuses = await Promise.all(
      waiting.map(async ({ rsvp }) => (await repos.rsvps.findById(rsvp.id))?.status),
    );
    expect(statuses).toEqual(["going", "waitlisted", "going", "waitlisted"]);
    expect(promotedIds().sort()).toEqual([waiting[0]?.rsvp.id, waiting[2]?.rsvp.id].sort());
    expect((await repos.rsvps.statsByEvent(event.id)).guests).toBe(3);
    const timeline = await repos.activity.listByEvent(event.id, 50);
    expect(timeline.filter((item) => item.type === "rsvp_promoted")).toHaveLength(2);
    expect(timeline.filter((item) => item.type === "rsvp_removed")).toHaveLength(1);
  });

  it("fills the new spots when the host raises the limit while someone else drops out", async () => {
    const { deps, service, host, event, submit } = await setUp(1);
    const first = await submit("a");
    for (const name of ["b", "c", "d"]) await submit(name);
    const events = createEventService(deps);
    await Promise.all([
      events.update(
        host.id,
        event.id,
        eventFormValues({ capacity: 2, allowPlusOnes: true, maxPlusOnes: 5 }),
        { notifyGuests: false },
      ),
      service.deleteByGuest({ eventId: event.id, credential: first.credential }),
    ]);
    const stats = await repos.rsvps.statsByEvent(event.id);
    expect(stats).toMatchObject({ going: 2, waitlisted: 1 });
  });

  it("shows the waitlist to the host and in the list of their events", async () => {
    const { service, host, event, submit } = await setUp(1);
    await submit("a");
    await submit("b");
    expect((await service.dashboardData(host.id, event.id)).stats).toMatchObject({
      going: 1,
      waitlisted: 1,
      total: 2,
    });
    const [listed] = await repos.events.listByHostWithStats(host.id);
    expect(listed?.stats).toMatchObject({ going: 1, waitlisted: 1, total: 2, guests: 1 });
    expect(await repos.rsvps.listGoingNames(event.id, 10)).toEqual(["a"]);
  });
});
