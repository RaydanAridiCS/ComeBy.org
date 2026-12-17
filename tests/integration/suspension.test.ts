import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { session } from "@/db/schema";
import { isHidden } from "@/features/events/state";
import { auth } from "@/server/auth/auth";
import { createAdminService } from "@/server/services/admin.service";
import { createEventService } from "@/server/services/event.service";
import {
  createEvent,
  createHost,
  createIntegrationDeps,
  db,
  eventFormValues,
  repos,
  resetDatabase,
} from "./support";

beforeEach(resetDatabase);

const admin = { email: "ops@example.com" };
const PASSWORD = "a-long-enough-password";

/** A host who can really sign in: a confirmed address and a password. */
async function hostWithPassword(email: string) {
  const context = await auth.$context;
  const user = await createHost({ email });
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await context.password.hash(PASSWORD),
  });
  return user;
}

const signIn = (email: string) =>
  auth.handler(
    new Request("https://comeby.test/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://comeby.test" },
      body: JSON.stringify({ email, password: PASSWORD }),
    }),
  );

const sessionOf = (response: Response) =>
  auth.api.getSession({
    headers: new Headers({
      cookie: response.headers
        .getSetCookie()
        .map((cookie) => cookie.split(";")[0])
        .join("; "),
    }),
  });

describe("suspending a host", () => {
  it("ends their session, refuses the next sign-in with the reason, and can be undone", async () => {
    const { deps } = createIntegrationDeps();
    const service = createAdminService(deps);
    const operator = { ...admin, id: (await createHost({ email: admin.email })).id };
    const host = await hostWithPassword("lina@example.com");
    const event = await createEvent(host.id);

    const signedIn = await signIn("lina@example.com");
    expect(signedIn.status).toBe(200);
    expect((await sessionOf(signedIn))?.user.id).toBe(host.id);

    await service.suspendHost(operator, event.id);
    expect(await sessionOf(signedIn)).toBeNull();
    const refused = await signIn("lina@example.com");
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ code: "ACCOUNT_SUSPENDED" });
    expect(await db.select().from(session).where(eq(session.userId, host.id))).toEqual([]);

    await service.liftSuspension(operator, host.id);
    expect((await signIn("lina@example.com")).status).toBe(200);
  });

  it("can't be set or cleared by the host through a sign-up or profile request", async () => {
    const host = await hostWithPassword("lina@example.com");
    const signedIn = await signIn("lina@example.com");
    const cookie = signedIn.headers
      .getSetCookie()
      .map((item) => item.split(";")[0])
      .join("; ");
    const response = await auth.handler(
      new Request("https://comeby.test/api/auth/update-user", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://comeby.test", cookie },
        body: JSON.stringify({ name: "Lina B", suspendedAt: new Date().toISOString() }),
      }),
    );
    expect(response.status).toBe(400);
    expect(await repos.users.findById(host.id)).toMatchObject({ name: "Lina", suspendedAt: null });
  });

  it("hides every event, and lifting it shows only the ones nobody reported", async () => {
    const { deps } = createIntegrationDeps();
    const service = createAdminService(deps);
    const operator = { ...admin, id: (await createHost({ email: admin.email })).id };
    const host = await createHost();
    const hiddenAt = new Date("2026-01-01T00:00:00Z");
    const reported = await createEvent(host.id, { hiddenAt, reportCount: 3 });
    const fine = await createEvent(host.id);
    const neighbour = await createEvent((await createHost()).id);
    const hidden = async () =>
      Promise.all(
        [reported, fine, neighbour].map(async ({ id }) => {
          const event = await repos.events.findById(id);
          return event ? isHidden(event) : null;
        }),
      );

    const touched = await service.suspendHost(operator, reported.id);
    expect(touched.map(({ id }) => id).sort()).toEqual([reported.id, fine.id].sort());
    expect(await hidden()).toEqual([true, true, false]);
    // The date guests and the clean-up job rely on is not moved by a suspension.
    expect((await repos.events.findById(fine.id))?.updatedAt).toEqual(fine.updatedAt);
    expect((await service.queue())[0]).toMatchObject({ id: reported.id, hostSuspended: true });
    expect(await service.suspendedHosts()).toMatchObject([{ id: host.id, email: host.email }]);
    expect((await service.suspendedHosts())[0]?.suspendedAt).toBeInstanceOf(Date);

    await service.liftSuspension(operator, host.id);
    expect(await hidden()).toEqual([true, false, false]);
    expect((await service.recentActions()).map((entry) => entry.action)).toEqual([
      "lift_suspension",
      "suspend_host",
    ]);
  });

  it("leaves no visible event behind when the host creates one at the same moment", async () => {
    const { deps } = createIntegrationDeps();
    const service = createAdminService(deps);
    const events = createEventService(deps);
    const operator = { ...admin, id: (await createHost({ email: admin.email })).id };
    for (let round = 0; round < 8; round += 1) {
      const host = await createHost();
      const first = await createEvent(host.id);
      await Promise.allSettled([
        events.create(host.id, eventFormValues()),
        service.suspendHost(operator, first.id),
        events.create(host.id, eventFormValues()),
      ]);
      const all = await repos.events.listByHostWithStats(host.id);
      expect(all.every((event) => isHidden(event))).toBe(true);
    }
  });
});
