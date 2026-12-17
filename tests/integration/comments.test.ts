import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "@/config/limits";
import { rsvpFormSchema } from "@/features/rsvp/schema";
import { createAdminService } from "@/server/services/admin.service";
import { createCommentService } from "@/server/services/comment.service";
import { createNotificationService } from "@/server/services/notification.service";
import { createRsvpService } from "@/server/services/rsvp.service";
import { createEvent, createHost, createIntegrationDeps, repos, resetDatabase } from "./support";

const DAY = 24 * 60 * 60 * 1000;

describe("comments on the real database", () => {
  beforeEach(resetDatabase);

  async function setUp(startsAt = new Date(Date.now() + 3 * DAY)) {
    const { deps } = createIntegrationDeps();
    const rsvps = createRsvpService(deps);
    const comments = createCommentService(deps);
    const host = await createHost();
    const event = await createEvent(host.id, {
      commentsEnabled: true,
      guestListVisibility: "names",
      startsAt,
    });
    const answer = async (name: string) =>
      rsvps.submit({
        eventId: event.id,
        values: rsvpFormSchema.parse({ status: "going", name }),
        credential: null,
        deviceKey: name,
      });
    return { deps, rsvps, comments, host, event, answer };
  }

  it("shows names from the response, newest first, and keeps visitors who didn't answer out", async () => {
    const { comments, host, event, answer } = await setUp();
    const ana = await answer("Ana");
    await comments.postAsGuest({ eventId: event.id, credential: ana.credential, body: "Hi!" });
    await comments.postAsHost({ hostId: host.id, eventId: event.id, body: "Welcome" });
    await expect(
      comments.postAsGuest({ eventId: event.id, credential: null, body: "Spam" }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const wall = await comments.wall(event, ana.credential);
    expect(wall?.comments.map((c) => [c.name, c.body, c.mine])).toEqual([
      ["Lina", "Welcome", false],
      ["Ana", "Hi!", true],
    ]);
  });

  it("never lets a wall go past its limit when comments arrive at once", async () => {
    const { comments, event, answer } = await setUp();
    for (let i = 0; i < LIMITS.commentsPerEvent - 3; i++) {
      await repos.comments.create({ eventId: event.id, rsvpId: null, body: `${i}` });
    }
    const guests = await Promise.all(Array.from({ length: 8 }, (_, i) => answer(`racer-${i}`)));
    const results = await Promise.allSettled(
      guests.map(({ credential }) =>
        comments.postAsGuest({ eventId: event.id, credential, body: "Me too" }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(await repos.comments.countByEvent(event.id)).toBe(LIMITS.commentsPerEvent);
  });

  it("deletes a guest's comments with their response", async () => {
    const { rsvps, comments, event, answer } = await setUp();
    const ana = await answer("Ana");
    const ben = await answer("Ben");
    await comments.postAsGuest({ eventId: event.id, credential: ana.credential, body: "Ana" });
    await comments.postAsGuest({ eventId: event.id, credential: ben.credential, body: "Ben" });

    await rsvps.deleteByGuest({ eventId: event.id, credential: ana.credential });
    await rsvps.removeByHost(event.hostId, event.id, ben.rsvp.id);
    expect(await repos.comments.countByEvent(event.id)).toBe(0);
  });

  it("deletes every comment with the guest data purge", async () => {
    const { deps, comments, event, answer } = await setUp();
    const ana = await answer("Ana");
    await comments.postAsGuest({ eventId: event.id, credential: ana.credential, body: "Hi" });
    // The event ended long ago.
    await repos.events.update(event.id, { startsAt: new Date(Date.now() - 120 * DAY) });
    const kept = await createEvent(event.hostId, { commentsEnabled: true });
    await repos.comments.create({ eventId: kept.id, rsvpId: null, body: "Still on" });

    await createNotificationService(deps).handleGuestDataPurge();
    expect(await repos.comments.countByEvent(event.id)).toBe(0);
    expect(await repos.comments.countByEvent(kept.id)).toBe(1);
    // And nothing can be posted there any more.
    const purged = await repos.events.findById(event.id);
    expect(purged && (await comments.wall(purged, ana.credential))).toBeNull();
  });

  it("hides a comment after three networks report it, and an operator can bring it back", async () => {
    const { deps, comments, event, answer } = await setUp();
    const ana = await answer("Ana");
    const comment = await comments.postAsGuest({
      eventId: event.id,
      credential: ana.credential,
      body: "Buy cheap watches",
    });
    for (const network of ["a", "a", "b", "c"]) {
      await comments.report({ commentId: comment.id, reporterHash: network });
    }
    expect(await repos.comments.findById(comment.id)).toMatchObject({
      hiddenBy: "reports",
      reportCount: 3,
    });
    const reported = await repos.comments.listReported(10);
    expect(reported).toMatchObject([
      { id: comment.id, authorName: "Ana", eventTitle: "Picnic", reportCount: 3 },
    ]);

    const admin = createAdminService(deps);
    const operator = await createHost({ email: "op@example.com", name: "Op" });
    await admin.restoreComment(operator, comment.id);
    expect(await repos.comments.findById(comment.id)).toMatchObject({
      hiddenAt: null,
      reportCount: 0,
    });
    // Reports start again from nothing: the same networks can report it again.
    await comments.report({ commentId: comment.id, reporterHash: "a" });
    expect((await repos.comments.findById(comment.id))?.reportCount).toBe(1);

    await admin.removeComment(operator, comment.id);
    expect(await repos.comments.findById(comment.id)).toBeNull();
    const audit = await repos.admin.listAudit(5);
    expect(audit.map((entry) => entry.action)).toEqual(["delete_comment", "restore_comment"]);
  });
});
