import { beforeEach, describe, expect, it, vi } from "vitest";
import { rsvpFormSchema } from "@/features/rsvp/schema";
import { createChangeRegistry } from "@/server/realtime/registry";
import { createEventService } from "@/server/services/event.service";
import { createReportService } from "@/server/services/report.service";
import { createRsvpService } from "@/server/services/rsvp.service";
import { createFakeWorld, type FakeWorld, makeEvent } from "./support/fakes";

describe("change registry", () => {
  it("calls the subscribers of the changed event, and only them", () => {
    const registry = createChangeRegistry();
    const a = vi.fn();
    const b = vi.fn();
    registry.subscribe("event-a", a);
    registry.subscribe("event-b", b);
    registry.dispatch("event-a");
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("forgets a subscriber and the event once nobody watches it", () => {
    const registry = createChangeRegistry();
    const listener = vi.fn();
    const first = registry.subscribe("event-a", listener);
    const second = registry.subscribe("event-a", listener);
    expect(registry.count("event-a")).toBe(2);
    first();
    first(); // twice is harmless
    expect(registry.count("event-a")).toBe(1);
    second();
    expect(registry.count()).toBe(0);
    registry.dispatch("event-a");
    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps going when one subscriber throws or unsubscribes during a dispatch", () => {
    const registry = createChangeRegistry();
    const after = vi.fn();
    let stop = () => {};
    stop = registry.subscribe("event-a", () => stop());
    registry.subscribe("event-a", () => {
      throw new Error("broken stream");
    });
    registry.subscribe("event-a", after);
    registry.dispatch("event-a");
    expect(after).toHaveBeenCalledTimes(1);
    expect(registry.count("event-a")).toBe(2);
  });

  it("can wake every subscriber after a reconnect", () => {
    const registry = createChangeRegistry();
    const a = vi.fn();
    const b = vi.fn();
    registry.subscribe("event-a", a);
    registry.subscribe("event-b", b);
    registry.dispatchAll();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
});

describe("writes signal open dashboards", () => {
  let world: FakeWorld;
  const answer = (status: "going" | "not_going") => rsvpFormSchema.parse({ status, name: "Omar" });

  beforeEach(() => {
    world = createFakeWorld();
  });

  it("after a response is created, changed and removed", async () => {
    const event = makeEvent();
    world.events.set(event.id, event);
    const rsvps = createRsvpService(world.deps);
    const first = await rsvps.submit({
      eventId: event.id,
      values: answer("going"),
      credential: null,
      deviceKey: "d",
    });
    await rsvps.submit({
      eventId: event.id,
      values: answer("not_going"),
      credential: first.credential,
      deviceKey: "d",
    });
    await rsvps.removeByHost(event.hostId, event.id, first.rsvp.id);
    expect(world.changeNotifications).toEqual([event.id, event.id, event.id]);
  });

  it("after the host closes RSVPs or cancels", async () => {
    const event = makeEvent();
    world.events.set(event.id, event);
    const events = createEventService(world.deps);
    await events.setRsvpClosed(event.hostId, event.id, true);
    await events.cancel(event.hostId, event.id, "");
    expect(world.changeNotifications).toEqual([event.id, event.id]);
  });

  it("when reports hide an event", async () => {
    const event = makeEvent();
    world.events.set(event.id, event);
    const reports = createReportService(world.deps);
    for (const reporterHash of ["a", "b", "c"]) {
      await reports.report({ eventId: event.id, reason: "spam", details: "", reporterHash });
    }
    expect(world.events.get(event.id)?.hiddenAt).not.toBeNull();
    expect(world.changeNotifications).toEqual([event.id]);
  });

  it("but a failed signal never fails the change itself", async () => {
    const event = makeEvent();
    world.events.set(event.id, event);
    world.deps.repos.events.notifyChanged = async () => {
      throw new Error("database down");
    };
    const events = createEventService(world.deps);
    await expect(events.setRsvpClosed(event.hostId, event.id, true)).resolves.toMatchObject({
      rsvpClosed: true,
    });
  });
});
