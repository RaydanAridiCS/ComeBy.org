import { afterEach, describe, expect, it, vi } from "vitest";
import { rsvpFormSchema } from "@/features/rsvp/schema";
import { parseCspReports } from "@/server/monitoring/csp-reports";
import { createEventService } from "@/server/services/event.service";
import { createRsvpService } from "@/server/services/rsvp.service";
import { createFakeWorld, makeEvent } from "./support/fakes";

const reportError = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/server/monitoring/error-reporting", () => ({ reportError }));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), fatal: vi.fn() },
}));

afterEach(() => vi.clearAllMocks());

describe("unexpected errors in a server action", () => {
  it("are reported with the action's name and the code the person sees", async () => {
    const { runAction } = await import("@/server/actions/run-action");
    const result = await runAction("createEvent", async () => {
      throw new Error("connection refused");
    });

    expect(reportError).toHaveBeenCalledTimes(1);
    const [, context] = reportError.mock.calls[0] as unknown as [unknown, { reference: string }];
    expect(context).toMatchObject({ source: "server", action: "createEvent" });
    expect(context.reference).toMatch(/^[0-9A-Z]{6}$/);
    expect(result).toMatchObject({ ok: false, error: { code: "generic" } });
    if (!result.ok) expect(result.error.message).toContain(context.reference);
  });

  it("stay quiet for refusals we planned", async () => {
    const { runAction, AppError } = await import("@/server/actions/run-action");
    const result = await runAction("submitRsvp", async () => {
      throw new AppError("rsvp_closed");
    });
    expect(result).toMatchObject({ ok: false, error: { code: "rsvp_closed" } });
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe("when the job queue is down", () => {
  const brokenQueue = {
    enqueue: async () => {
      throw new Error("queue down");
    },
  };

  function setup() {
    const world = createFakeWorld();
    const event = makeEvent();
    world.events.set(event.id, event);
    return { world, event };
  }

  it("a guest's answer is still saved and confirmed", async () => {
    const { world, event } = setup();
    const rsvps = createRsvpService({ ...world.deps, jobs: brokenQueue });
    const result = await rsvps.submit({
      eventId: event.id,
      values: rsvpFormSchema.parse({ status: "going", name: "Omar" }),
      credential: null,
      deviceKey: "device",
    });
    expect(result.created).toBe(true);
    expect(await world.deps.repos.rsvps.countByEvent(event.id)).toBe(1);
    expect(reportError).toHaveBeenCalled();
  });

  it("an update email that never left doesn't use up one of the event's five", async () => {
    const { world, event } = setup();
    const events = createEventService({ ...world.deps, jobs: brokenQueue });
    expect(await events.queueGuestUpdate(event, "updated", ["time"])).toBe(false);
    const after = await world.deps.repos.events.findById(event.id);
    expect(after?.updateEmailsSent).toBe(0);
  });

  it("the one reminder is given back, so the host can try again", async () => {
    const { world, event } = setup();
    const events = createEventService({ ...world.deps, jobs: brokenQueue });
    await expect(events.nudge(event.hostId, event.id, ["a@example.com"])).rejects.toThrow();
    const after = await world.deps.repos.events.findById(event.id);
    expect(after?.nudgeSentAt).toBeNull();
  });
});

describe("parseCspReports", () => {
  it("reads both formats and keeps only the origin and the route pattern", () => {
    const legacy = JSON.stringify({
      "csp-report": {
        "document-uri": "https://comeby.org/lina-turns-30?x=1",
        "effective-directive": "img-src",
        "blocked-uri": "https://covers.example.net/a/b.webp?token=secret",
      },
    });
    const modern = JSON.stringify([
      {
        type: "csp-violation",
        body: {
          documentURL: "https://comeby.org/dashboard",
          effectiveDirective: "script-src-elem",
          blockedURL: "inline",
        },
      },
      { type: "deprecation", body: {} },
    ]);
    expect(parseCspReports(legacy)).toEqual([
      { directive: "img-src", blocked: "https://covers.example.net", route: "/[slug]" },
    ]);
    expect(parseCspReports(modern)).toEqual([
      { directive: "script-src-elem", blocked: "inline", route: "/dashboard" },
    ]);
  });

  it("ignores browser extensions and nonsense", () => {
    const report = (fields: Record<string, string>) =>
      parseCspReports(
        JSON.stringify({ "csp-report": { "effective-directive": "script-src", ...fields } }),
      );
    expect(report({ "blocked-uri": "chrome-extension://abc/x.js" })).toEqual([]);
    expect(report({ "blocked-uri": "inline", "source-file": "moz-extension" })).toEqual([]);
    expect(parseCspReports("not json")).toEqual([]);
    expect(parseCspReports("[]")).toEqual([]);
  });
});
