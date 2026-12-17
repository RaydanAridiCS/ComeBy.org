import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "@/config/limits";
import { rsvpFormSchema } from "@/features/rsvp/schema";
import type { EventRecord } from "@/server/repositories/types";
import { cleanCommentBody, createCommentService } from "@/server/services/comment.service";
import { createRsvpService, type RsvpCredential } from "@/server/services/rsvp.service";
import { createFakeWorld, type FakeWorld, makeEvent } from "./support/fakes";

describe("comments wall", () => {
  let world: FakeWorld;
  let comments: ReturnType<typeof createCommentService>;
  let rsvps: ReturnType<typeof createRsvpService>;
  let event: EventRecord;

  beforeEach(() => {
    world = createFakeWorld();
    comments = createCommentService(world.deps);
    rsvps = createRsvpService(world.deps);
    event = makeEvent({ commentsEnabled: true, guestListVisibility: "names" });
    world.events.set(event.id, event);
  });

  /** A guest answers through the real service, which hands back their private credential. */
  async function guest(name: string, status: "going" | "maybe" | "not_going" = "going") {
    const result = await rsvps.submit({
      eventId: event.id,
      values: rsvpFormSchema.parse({ status, name }),
      credential: null,
      deviceKey: name,
    });
    return { rsvp: result.rsvp, credential: result.credential };
  }
  const post = (credential: RsvpCredential | null, body = "Who's bringing ice?") =>
    comments.postAsGuest({ eventId: event.id, credential, body });
  const setEvent = (patch: Partial<EventRecord>) => {
    event = { ...event, ...patch };
    world.events.set(event.id, event);
  };

  it("lets guests who answered post, whatever they answered, and nobody else", async () => {
    const ana = await guest("Ana");
    const ben = await guest("Ben", "not_going");
    await post(ana.credential);
    await post(ben.credential, "Have fun without me!");

    await expect(post(null)).rejects.toMatchObject({ code: "forbidden" });
    // A made-up credential, or one for another event, is no better than none.
    await expect(post({ rsvpId: ana.rsvp.id, token: "guess" })).rejects.toMatchObject({
      code: "forbidden",
    });
    const other = makeEvent({ commentsEnabled: true, guestListVisibility: "names" });
    world.events.set(other.id, other);
    await expect(
      comments.postAsGuest({ eventId: other.id, credential: ana.credential, body: "Hi" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(world.comments.size).toBe(2);
  });

  it("has no wall unless the host turned it on and shows names", async () => {
    const ana = await guest("Ana");
    setEvent({ guestListVisibility: "count" });
    expect(await comments.wall(event, ana.credential)).toBeNull();
    await expect(post(ana.credential)).rejects.toMatchObject({ code: "not_found" });
    setEvent({ guestListVisibility: "names", commentsEnabled: false });
    await expect(post(ana.credential)).rejects.toMatchObject({ code: "not_found" });
  });

  it("shows visible comments newest first, says whose they are, and who may post", async () => {
    const ana = await guest("Ana");
    await post(ana.credential, "First");
    world.setNow(new Date("2026-10-17T12:05:00Z"));
    await comments.postAsHost({ hostId: event.hostId, eventId: event.id, body: "Second" });

    const asAna = await comments.wall(event, ana.credential);
    expect(asAna?.canPost).toBe(true);
    expect(asAna?.comments.map((c) => [c.body, c.name, c.byHost, c.mine])).toEqual([
      ["Second", "Lina", true, false],
      ["First", "Ana", false, true],
    ]);
    const asStranger = await comments.wall(event, null);
    expect(asStranger?.open).toBe(true);
    expect(asStranger?.canPost).toBe(false);
  });

  it("keeps a cancelled event's comments readable but closed, and hides an empty one", async () => {
    const ana = await guest("Ana");
    setEvent({ status: "cancelled" });
    expect(await comments.wall(event, ana.credential)).toBeNull();
    setEvent({ status: "active" });
    await post(ana.credential);
    setEvent({ status: "cancelled" });
    const wall = await comments.wall(event, ana.credential);
    expect(wall?.comments).toHaveLength(1);
    expect(wall?.canPost).toBe(false);
    await expect(post(ana.credential)).rejects.toMatchObject({ code: "event_cancelled" });
  });

  it("tidies the text and refuses empty or long comments", async () => {
    const ana = await guest("Ana");
    expect(cleanCommentBody("  Hi\r\n\r\n\r\n\r\nthere  ")).toBe("Hi\n\nthere");
    await expect(post(ana.credential, "   ")).rejects.toMatchObject({ code: "validation" });
    await expect(post(ana.credential, "x".repeat(301))).rejects.toMatchObject({
      code: "validation",
    });
    const saved = await post(ana.credential, "  See you\n\n\n\nthere  ");
    expect(saved.body).toBe("See you\n\nthere");
  });

  it("limits each author per hour and each wall in total", async () => {
    const ana = await guest("Ana");
    for (let i = 0; i < LIMITS.commentsPerAuthorPerHour; i++) await post(ana.credential);
    await expect(post(ana.credential)).rejects.toMatchObject({
      code: "limit_reached",
      params: { limit: "commentsPerAuthorPerHour" },
    });

    // Fill the wall straight in the store, then one more from someone else.
    for (let i = world.comments.size; i < LIMITS.commentsPerEvent; i++) {
      await world.deps.repos.comments.create({ eventId: event.id, rsvpId: null, body: `${i}` });
    }
    const ben = await guest("Ben");
    await expect(post(ben.credential)).rejects.toMatchObject({
      code: "limit_reached",
      params: { limit: "commentsPerEvent" },
    });
  });

  it("lets a guest delete only their own comments, and takes them with their response", async () => {
    const ana = await guest("Ana");
    const ben = await guest("Ben");
    const mine = await post(ana.credential, "Mine");
    const theirs = await post(ben.credential, "Theirs");
    await expect(
      comments.deleteOwn({ eventId: event.id, credential: ana.credential, commentId: theirs.id }),
    ).rejects.toMatchObject({ code: "not_found" });
    await comments.deleteOwn({ eventId: event.id, credential: ana.credential, commentId: mine.id });
    expect([...world.comments.values()].map((c) => c.body)).toEqual(["Theirs"]);

    await rsvps.deleteByGuest({ eventId: event.id, credential: ben.credential });
    expect(world.comments.size).toBe(0);
  });

  it("lets the host hide, show and delete any comment, on their own events only", async () => {
    const ana = await guest("Ana");
    const comment = await post(ana.credential);
    await expect(
      comments.setHiddenByHost("someone-else", event.id, comment.id, true),
    ).rejects.toMatchObject({ code: "forbidden" });

    await comments.setHiddenByHost(event.hostId, event.id, comment.id, true);
    expect((await comments.wall(event, null))?.comments).toHaveLength(0);
    expect(await comments.listForHost(event.id)).toHaveLength(1);
    await comments.setHiddenByHost(event.hostId, event.id, comment.id, false);
    expect((await comments.wall(event, null))?.comments).toHaveLength(1);

    await comments.deleteByHost(event.hostId, event.id, comment.id);
    expect(world.comments.size).toBe(0);
  });

  it("hides a comment after reports from three networks, and only an operator shows it again", async () => {
    const ana = await guest("Ana");
    const comment = await post(ana.credential);
    await comments.report({ commentId: comment.id, reporterHash: "net-1" });
    // The same network twice counts once.
    await comments.report({ commentId: comment.id, reporterHash: "net-1" });
    await comments.report({ commentId: comment.id, reporterHash: "net-2" });
    expect(world.comments.get(comment.id)?.hiddenAt).toBeNull();
    await comments.report({ commentId: comment.id, reporterHash: "net-3" });
    expect(world.comments.get(comment.id)).toMatchObject({ hiddenBy: "reports", reportCount: 3 });
    expect((await comments.wall(event, null))?.comments).toHaveLength(0);

    await expect(
      comments.setHiddenByHost(event.hostId, event.id, comment.id, false),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(await world.deps.repos.comments.listReported(10)).toHaveLength(1);
  });

  it("puts a guest's comments in their data download", async () => {
    const ana = await guest("Ana");
    await post(ana.credential, "Bringing cake");
    const data = await rsvps.exportForGuest({ eventId: event.id, credential: ana.credential });
    expect(data.comments).toEqual([
      { text: "Bringing cake", postedAt: expect.any(String), hidden: false },
    ]);
  });
});
