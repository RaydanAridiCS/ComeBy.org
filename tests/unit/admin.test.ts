import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "@/config/limits";
import { pageParam } from "@/features/admin/format";
import { isHidden } from "@/features/events/state";
import { isAdmin } from "@/server/auth/admin-policy";
import { ADMIN_PAGE_SIZE, createAdminService } from "@/server/services/admin.service";
import { createEventService } from "@/server/services/event.service";
import { createNotificationService } from "@/server/services/notification.service";
import { createReportService } from "@/server/services/report.service";
import { createFakeWorld, type FakeWorld, makeEvent, makeHost } from "./support/fakes";

// `env` is read once at import time, so tests swap the whole module to change ADMIN_EMAILS.
const mockEnv = vi.hoisted(() => ({
  ADMIN_EMAILS: "ops@example.com, boss@example.com" as string | undefined,
  NEXT_PUBLIC_APP_URL: "https://comeby.test",
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
  LOG_LEVEL: "silent",
}));
vi.mock("@/env", () => ({ env: mockEnv }));

const allowlist = ["ops@example.com", "boss@example.com"];

describe("isAdmin", () => {
  it("allows verified users on the allowlist, ignoring letter case and spaces", () => {
    expect(isAdmin({ email: "Ops@Example.com ", emailVerified: true }, allowlist)).toBe(true);
  });

  it("refuses unverified addresses, even when listed", () => {
    expect(isAdmin({ email: "ops@example.com", emailVerified: false }, allowlist)).toBe(false);
  });

  it("refuses everyone else, signed-out visitors and an empty allowlist", () => {
    expect(isAdmin({ email: "lina@example.com", emailVerified: true }, allowlist)).toBe(false);
    expect(isAdmin(null, allowlist)).toBe(false);
    expect(isAdmin({ email: "ops@example.com", emailVerified: true }, [])).toBe(false);
  });
});

describe("admin service", () => {
  let world: FakeWorld;
  let service: ReturnType<typeof createAdminService>;
  const admin = { id: "admin-1", email: "ops@example.com" };

  beforeEach(() => {
    world = createFakeWorld();
    service = createAdminService(world.deps);
    world.users.set("host-1", makeHost());
    world.events.set(
      "e1",
      makeEvent({
        id: "e1",
        slug: "scam-party",
        title: "Free money",
        hostId: "host-1",
        reportCount: 3,
        hiddenAt: new Date("2026-10-17T11:00:00Z"),
        coverImageKey: "covers/e1.webp",
      }),
    );
    world.events.set("fine", makeEvent({ id: "fine", hostId: "host-1" }));
  });

  it("lists only reported or hidden events", async () => {
    const queue = await service.queue();
    expect(queue.map((item) => item.id)).toEqual(["e1"]);
    expect(queue[0]).toMatchObject({ hostEmail: "lina@example.com", reportCount: 3 });
  });

  it("restores an event: clears reports, shows it again and writes an audit entry", async () => {
    world.reportRows.push({ eventId: "e1" }, { eventId: "e1" }, { eventId: "other" });
    await service.restore(admin, "e1");

    expect(world.events.get("e1")).toMatchObject({ hiddenAt: null, reportCount: 0 });
    expect(world.reportRows).toEqual([{ eventId: "other" }]);
    expect(await service.queue()).toHaveLength(0);
    expect(await service.recentActions()).toMatchObject([
      { action: "restore_event", adminEmail: "ops@example.com", eventTitle: "Free money" },
    ]);
  });

  it("deletes an event, returns its cover key and keeps the audit entry", async () => {
    const result = await service.remove(admin, "e1");

    expect(result).toEqual({ slug: "scam-party", coverImageKey: "covers/e1.webp" });
    expect(world.events.has("e1")).toBe(false);
    const [entry] = await service.recentActions();
    expect(entry).toMatchObject({
      action: "delete_event",
      eventId: "e1",
      eventTitle: "Free money",
      eventSlug: "scam-party",
    });
  });

  it("refuses to act on an event that doesn't exist", async () => {
    await expect(service.restore(admin, "missing")).rejects.toMatchObject({ code: "not_found" });
    await expect(service.remove(admin, "missing")).rejects.toMatchObject({ code: "not_found" });
    expect(await service.recentActions()).toHaveLength(0);
  });
});

describe("overview and lists", () => {
  let world: FakeWorld;
  let service: ReturnType<typeof createAdminService>;

  beforeEach(() => {
    world = createFakeWorld();
    service = createAdminService(world.deps);
    world.users.set("host-1", makeHost());
  });

  it("counts what was created in the last 7 days as recent", async () => {
    const now = world.deps.now().getTime();
    const day = 24 * 60 * 60 * 1000;
    world.events.set("new", makeEvent({ id: "new", createdAt: new Date(now - 6 * day) }));
    world.events.set("old", makeEvent({ id: "old", createdAt: new Date(now - 8 * day) }));
    expect((await service.overview()).events).toMatchObject({ total: 2, recent: 1 });
  });

  it("shows a list one page at a time and says when more follows", async () => {
    for (let i = 0; i < ADMIN_PAGE_SIZE + 1; i++) {
      world.events.set(`e${i}`, makeEvent({ id: `e${i}` }));
    }
    const first = await service.events(1);
    expect(first).toMatchObject({ hasMore: true });
    expect(first.items).toHaveLength(ADMIN_PAGE_SIZE);
    const second = await service.events(2);
    expect(second.items.map((event) => event.id)).toEqual([`e${ADMIN_PAGE_SIZE}`]);
    expect(second.hasMore).toBe(false);
    expect(await service.hosts(1)).toMatchObject({ hasMore: false, items: [{ id: "host-1" }] });
  });

  it("treats anything that isn't a page number as the first page", () => {
    expect(pageParam.parse("3")).toBe(3);
    for (const value of [undefined, "", "0", "-1", "1.5", "abc", "1e9", ["2", "3"]]) {
      expect(pageParam.parse(value)).toBe(1);
    }
  });
});

describe("suspending a host", () => {
  let world: FakeWorld;
  let service: ReturnType<typeof createAdminService>;
  const admin = { id: "admin-1", email: "ops@example.com" };
  const reported = new Date("2026-10-17T11:00:00Z");

  beforeEach(() => {
    world = createFakeWorld();
    service = createAdminService(world.deps);
    world.users.set("host-1", makeHost());
    world.users.set("host-2", makeHost({ id: "host-2", email: "karim@example.com" }));
    world.users.set("admin-1", makeHost({ id: "admin-1", email: "Ops@example.com" }));
    world.users.set("admin-2", makeHost({ id: "admin-2", email: "boss@example.com" }));
    world.events.set(
      "e1",
      makeEvent({ id: "e1", slug: "scam-party", title: "Free money", hiddenAt: reported }),
    );
    world.events.set("e2", makeEvent({ id: "e2", slug: "other-party" }));
    world.events.set("theirs", makeEvent({ id: "theirs", hostId: "host-2" }));
  });

  const shown = (id: string) => {
    const event = world.events.get(id);
    return event ? !isHidden(event) : false;
  };

  it("puts all the host's events under review, and nobody else's", async () => {
    const touched = await service.suspendHost(admin, "e1");
    expect(touched).toEqual([
      { id: "e1", slug: "scam-party" },
      { id: "e2", slug: "other-party" },
    ]);
    expect(world.users.get("host-1")?.suspendedAt).toEqual(world.deps.now());
    expect([shown("e1"), shown("e2"), shown("theirs")]).toEqual([false, false, true]);
    expect((await service.suspendedHosts()).map((host) => host.id)).toEqual(["host-1"]);
    expect(world.audit[0]).toMatchObject({
      action: "suspend_host",
      adminEmail: "ops@example.com",
      hostEmail: "lina@example.com",
      eventTitle: "Free money",
    });
  });

  it("can be undone, and events hidden for their own reports stay hidden", async () => {
    await service.suspendHost(admin, "e2");
    expect(await service.liftSuspension(admin, "host-1")).toHaveLength(2);
    expect([shown("e1"), shown("e2")]).toEqual([false, true]);
    expect(await service.suspendedHosts()).toEqual([]);
    expect(world.audit.at(-1)).toMatchObject({
      action: "lift_suspension",
      hostEmail: "lina@example.com",
      eventTitle: null,
    });
  });

  it("restoring one event does not show it while its host is suspended", async () => {
    await service.suspendHost(admin, "e1");
    await service.restore(admin, "e1");
    expect(shown("e1")).toBe(false);
    await service.liftSuspension(admin, "host-1");
    expect(shown("e1")).toBe(true);
  });

  it("works from the host's own page too, with no event in the record", async () => {
    expect(await service.suspendHostById(admin, "host-1")).toHaveLength(2);
    expect([shown("e1"), shown("e2"), shown("theirs")]).toEqual([false, false, true]);
    expect(world.audit).toMatchObject([
      { action: "suspend_host", hostEmail: "lina@example.com", eventTitle: null },
    ]);
  });

  it("refuses to suspend an operator, or the one doing it", async () => {
    world.events.set("mine", makeEvent({ id: "mine", hostId: "admin-1" }));
    world.events.set("colleague", makeEvent({ id: "colleague", hostId: "admin-2" }));
    for (const id of ["mine", "colleague"]) {
      await expect(service.suspendHost(admin, id)).rejects.toMatchObject({ code: "forbidden" });
    }
    for (const id of ["admin-1", "admin-2"]) {
      await expect(service.suspendHostById(admin, id)).rejects.toMatchObject({ code: "forbidden" });
    }
    expect(world.audit).toEqual([]);
  });

  it("does nothing the second time", async () => {
    await service.suspendHost(admin, "e1");
    expect(await service.suspendHost(admin, "e2")).toEqual([]);
    await service.liftSuspension(admin, "host-1");
    expect(await service.liftSuspension(admin, "host-1")).toEqual([]);
    expect(world.audit).toHaveLength(2);
  });

  it("lets no new event in from a request that was already under way", async () => {
    await service.suspendHost(admin, "e1");
    const events = createEventService(world.deps);
    await expect(events.duplicate("host-1", "e2")).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("hiding and deleting by hand", () => {
  let world: FakeWorld;
  let service: ReturnType<typeof createAdminService>;
  const admin = { id: "admin-1", email: "ops@example.com" };

  beforeEach(() => {
    world = createFakeWorld();
    service = createAdminService(world.deps);
    world.users.set("host-1", makeHost());
    world.users.set("host-2", makeHost({ id: "host-2", email: "karim@example.com" }));
    world.users.set("admin-1", makeHost({ id: "admin-1", email: "Ops@example.com" }));
    world.users.set("admin-2", makeHost({ id: "admin-2", email: "boss@example.com" }));
    world.events.set("e1", makeEvent({ id: "e1", slug: "one", coverImageKey: "covers/e1.webp" }));
    world.events.set("e2", makeEvent({ id: "e2", slug: "two" }));
    world.events.set("theirs", makeEvent({ id: "theirs", hostId: "host-2" }));
  });

  it("hides an event nobody reported until it is shown again", async () => {
    await service.hide(admin, "e1");
    await service.hide(admin, "e1");
    expect(world.events.get("e1")?.hiddenAt).toEqual(world.deps.now());
    expect((await service.queue()).map((item) => item.id)).toEqual(["e1"]);
    await service.restore(admin, "e1");
    expect(world.events.get("e1")?.hiddenAt).toBeNull();
    // Hiding it twice is one action.
    expect(world.audit.map((entry) => entry.action)).toEqual(["hide_event", "restore_event"]);
  });

  it("deletes a host with their events and nobody else's, and keeps a record", async () => {
    expect(await service.deleteHost(admin, "host-1")).toEqual([
      { id: "e1", slug: "one", coverImageKey: "covers/e1.webp" },
      { id: "e2", slug: "two", coverImageKey: null },
    ]);
    expect(world.users.has("host-1")).toBe(false);
    expect([...world.events.keys()]).toEqual(["theirs"]);
    expect(world.audit).toMatchObject([
      { action: "delete_host", adminEmail: "ops@example.com", hostEmail: "lina@example.com" },
    ]);
  });

  it("refuses to delete an operator, the one doing it, or someone who isn't there", async () => {
    for (const id of ["admin-1", "admin-2"]) {
      await expect(service.deleteHost(admin, id)).rejects.toMatchObject({ code: "forbidden" });
    }
    await expect(service.deleteHost(admin, "gone")).rejects.toMatchObject({ code: "not_found" });
    expect(world.users.size).toBe(4);
    expect(world.audit).toEqual([]);
  });

  it("shows one event and one host, and says which hosts are operators", async () => {
    expect(await service.event("e1")).toMatchObject({
      event: { id: "e1" },
      host: { email: "lina@example.com" },
      stats: { total: 0 },
    });
    expect((await service.host("host-1")).events).toHaveLength(2);
    expect(await service.host("host-1")).toMatchObject({ isOperator: false });
    expect(await service.host("admin-2")).toMatchObject({ isOperator: true });
    await expect(service.event("gone")).rejects.toMatchObject({ code: "not_found" });
    await expect(service.host("gone")).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("auto-hide alerts", () => {
  let world: FakeWorld;

  beforeEach(() => {
    world = createFakeWorld();
    world.events.set("e1", makeEvent({ id: "e1", title: "Free money" }));
  });

  it("queues an admin alert when the report threshold hides an event", async () => {
    const reports = createReportService(world.deps);
    for (let i = 0; i < LIMITS.reportsBeforeAutoHide; i++) {
      await reports.report({ eventId: "e1", reason: "scam", details: "", reporterHash: `r${i}` });
    }
    expect(world.events.get("e1")?.hiddenAt).not.toBeNull();
    expect(world.jobs.filter((job) => job.name === "moderation.event-hidden")).toEqual([
      { name: "moderation.event-hidden", data: { eventId: "e1" } },
    ]);
  });

  it("does not alert again for reports after the event is already hidden", async () => {
    const reports = createReportService(world.deps);
    for (let i = 0; i < LIMITS.reportsBeforeAutoHide + 3; i++) {
      await reports.report({ eventId: "e1", reason: "spam", details: "", reporterHash: `r${i}` });
    }
    expect(world.jobs.filter((job) => job.name === "moderation.event-hidden")).toHaveLength(1);
  });

  it("emails every admin when the alert job runs", async () => {
    world.events.set("e1", makeEvent({ id: "e1", title: "Free money", hiddenAt: new Date() }));
    await createNotificationService(world.deps).handleEventHidden({ eventId: "e1" });
    const recipients = world.jobs
      .filter((job) => job.name === "email.send")
      .map((job) => (job.data as { to: string }).to);
    expect(recipients).toEqual(["ops@example.com", "boss@example.com"]);
  });

  it("sends nothing when the event was restored before the alert ran", async () => {
    await createNotificationService(world.deps).handleEventHidden({ eventId: "e1" });
    expect(world.jobs).toHaveLength(0);
  });

  it("sends nothing when no admins are configured", async () => {
    mockEnv.ADMIN_EMAILS = undefined;
    try {
      world.events.set("e1", makeEvent({ id: "e1", hiddenAt: new Date() }));
      await createNotificationService(world.deps).handleEventHidden({ eventId: "e1" });
      expect(world.jobs).toHaveLength(0);
    } finally {
      mockEnv.ADMIN_EMAILS = "ops@example.com, boss@example.com";
    }
  });
});
