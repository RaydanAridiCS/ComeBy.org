import { beforeEach, describe, expect, it } from "vitest";
import { listenForEventChanges } from "@/db/event-changes";
import { rsvpFormSchema } from "@/features/rsvp/schema";
import { createRsvpService } from "@/server/services/rsvp.service";
import { createEvent, createHost, createIntegrationDeps, repos, resetDatabase } from "./support";

beforeEach(resetDatabase);

/** Collects notified event ids until `count` arrive or the time runs out. */
async function collect(count: number, during: () => Promise<void>): Promise<string[]> {
  const received: string[] = [];
  let resolve: () => void = () => {};
  const enough = new Promise<void>((done) => {
    resolve = done;
  });
  const listener = await listenForEventChanges(
    (eventId) => {
      received.push(eventId);
      if (received.length >= count) resolve();
    },
    () => {},
  );
  try {
    await during();
    await Promise.race([enough, new Promise((done) => setTimeout(done, 3000))]);
  } finally {
    await listener.stop();
  }
  return received;
}

describe("dashboard signals on a real database", () => {
  it("a new response notifies the event's id, after the transaction commits", async () => {
    const { deps } = createIntegrationDeps();
    const host = await createHost({ name: "Lina" });
    const event = await createEvent(host.id, { title: "Picnic" });
    const rsvps = createRsvpService(deps);

    const received = await collect(1, async () => {
      await rsvps.submit({
        eventId: event.id,
        values: rsvpFormSchema.parse({ status: "going", name: "Omar" }),
        credential: null,
        deviceKey: "a",
      });
    });
    expect(received).toEqual([event.id]);
  });

  it("a notification sent inside a rolled-back transaction is never delivered", async () => {
    const host = await createHost({ name: "Lina" });
    const event = await createEvent(host.id, { title: "Picnic" });
    const { deps } = createIntegrationDeps();

    const received = await collect(1, async () => {
      await deps
        .transaction(async (tx) => {
          await tx.events.notifyChanged(event.id);
          throw new Error("roll back");
        })
        .catch(() => {});
      // A committed one afterwards proves the listener was working.
      await repos.events.notifyChanged("after");
    });
    expect(received).toEqual(["after"]);
  });
});
