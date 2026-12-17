import { afterEach, describe, expect, it, vi } from "vitest";
import { routePattern } from "@/lib/route-pattern";
import { safeError, scrubText } from "@/lib/safe-error";
import {
  buildEvent,
  isErrorReportingEnabled,
  parseDsn,
  parseStack,
  reportError,
} from "@/server/monitoring/error-reporting";
import { guardConsole } from "@/server/monitoring/safe-console";

// `env` is read once at import time, so tests swap the whole module to change the DSN.
const mockEnv = vi.hoisted(() => ({
  ERROR_REPORTING_DSN: undefined as string | undefined,
  SOURCE_COMMIT: "abc1234",
  NODE_ENV: "production",
  LOG_LEVEL: "silent",
}));
vi.mock("@/env", () => ({ env: mockEnv }));

/** The event inside a sent envelope: header line, item header line, event line. */
function eventIn(init: RequestInit) {
  const [header, item, event] = String(init.body).split("\n");
  expect(JSON.parse(header ?? "")).toHaveProperty("event_id");
  expect(JSON.parse(item ?? "")).toMatchObject({ type: "event" });
  return JSON.parse(event ?? "");
}

describe("parseDsn", () => {
  it("builds the envelope endpoint and public key", () => {
    expect(parseDsn("https://abc123@errors.example.com/7")).toEqual({
      endpoint: "https://errors.example.com/api/7/envelope/",
      publicKey: "abc123",
    });
  });

  it("keeps a path prefix (GlitchTip behind a subpath)", () => {
    expect(parseDsn("https://key@example.com/glitchtip/3")?.endpoint).toBe(
      "https://example.com/glitchtip/api/3/envelope/",
    );
  });

  it("rejects DSNs without a key or project", () => {
    expect(parseDsn("https://errors.example.com/7")).toBeNull();
    expect(parseDsn("https://key@errors.example.com")).toBeNull();
    expect(parseDsn("not a url")).toBeNull();
  });
});

describe("scrubText", () => {
  it("removes emails, phone numbers and token-like strings", () => {
    const scrubbed = scrubText(
      "Failed for lina@example.com, phone +961 70 123 456, token abcdefghijklmnopqrstuvwxyz0123456789",
    );
    expect(scrubbed).not.toContain("lina@example.com");
    expect(scrubbed).not.toContain("961 70");
    expect(scrubbed).not.toContain("abcdefghijklmnopqrstuvwxyz");
    expect(scrubbed).toContain("[email]");
  });

  it("scrubs a guest credential out of a path", () => {
    const path = "/r/0198a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b.AbCdEfGhIjKlMnOpQrStUvWxYz012345";
    expect(scrubText(path)).toBe("/r/[credential]");
  });
});

describe("parseStack", () => {
  it("parses V8 frames oldest-first", () => {
    const frames = parseStack(
      "Error: boom\n    at inner (/app/src/a.ts:10:5)\n    at /app/src/b.ts:20:1",
    );
    expect(frames).toEqual([
      { function: "<anonymous>", filename: "/app/src/b.ts", lineno: 20, colno: 1 },
      { function: "inner", filename: "/app/src/a.ts", lineno: 10, colno: 5 },
    ]);
  });

  it("handles a missing stack", () => {
    expect(parseStack(undefined)).toEqual([]);
  });
});

describe("parseStack in other browsers", () => {
  it("reads Safari and Firefox frames", () => {
    expect(parseStack("submit@https://comeby.test/_next/static/chunks/a.js:3:14\n@:1:2")).toEqual([
      expect.objectContaining({
        function: "submit",
        filename: "https://comeby.test/_next/static/chunks/a.js",
        lineno: 3,
      }),
    ]);
  });
});

describe("routePattern", () => {
  it("never keeps an invite's address, a guest's link or a reset token", () => {
    expect(routePattern("/lina-turns-30")).toBe("/[slug]");
    expect(routePattern("/lina-turns-30/calendar.ics?x=1")).toBe("/[slug]/calendar.ics");
    expect(routePattern("/lina-turns-30/anything-else")).toBe("/[slug]");
    expect(routePattern("/r/0190f3c1-1111.s3cr3t")).toBe("/r/[credential]");
    expect(routePattern("/api/auth/reset-password/tok3n?callbackURL=/x")).toBe(
      "/api/auth/[...all]",
    );
    expect(routePattern("/dashboard/events/0190f3c1/edit")).toBe("/dashboard/events/[id]/edit");
  });

  it("keeps our own pages readable", () => {
    for (const path of ["/", "/login", "/dashboard/events/new", "/r/invalid", "/privacy"]) {
      expect(routePattern(path)).toBe(path);
    }
  });
});

describe("safeError", () => {
  it("drops the query parameters Drizzle puts in its messages, and keeps the cause", () => {
    const cause = Object.assign(new Error('duplicate key violates "rsvps_pkey"'), {
      name: "PostgresError",
      code: "23505",
      detail: "Key (email)=(omar@example.com) already exists.",
    });
    const error = new Error(
      'Failed query: insert into "rsvps" values ($1, $2)\nparams: Omar,omar@example.com,\nSee you there, my love',
      { cause },
    );
    const written = JSON.stringify(safeError(error));
    expect(written).toContain("insert into");
    expect(written).toContain("23505");
    expect(written).not.toMatch(/Omar|omar@|my love|already exists/);
  });

  it("turns addresses inside messages and stacks into patterns", () => {
    const error = new Error("Failed to load https://comeby.test/lina-turns-30?_rsc=1x");
    error.stack =
      "Error: Failed\n    at go (https://comeby.test/lina-turns-30:12:5)\n    at https://comeby.test/r/abcdefgh.ijklmnop:1:1";
    const written = JSON.stringify(safeError(error));
    expect(written).toContain("https://comeby.test/[slug]:12:5");
    expect(written).not.toMatch(/lina-turns-30|ijklmnop|_rsc/);
  });

  it("keeps only the site of someone else's address", () => {
    const { message } = safeError(new Error("Could not open https://zoom.example/j/9?pwd=abc"));
    expect(message).toBe("Could not open https://zoom.example/…");
  });

  it("keeps the digest that links a report to the log", () => {
    const error = Object.assign(new Error("x"), { digest: "1116651294" });
    expect(safeError(error).digest).toBe("1116651294");
  });

  it("recognises a failed query after the class names were shortened", () => {
    const cause = Object.assign(new Error("no such column"), {
      name: "i",
      severity: "ERROR",
      code: "42703",
    });
    const error = safeError(new Error("Failed query: select 1\nparams: secret", { cause }));
    expect([error.type, error.cause?.type]).toEqual(["FailedQuery", "PostgresError"]);
  });

  it("is applied to what libraries print themselves", () => {
    const printed: unknown[][] = [];
    const target = { error: (...args: unknown[]) => void printed.push(args), warn: () => {} };
    guardConsole(target);
    target.error("# SERVER_ERROR:", new Error("Failed query: select 1\nparams: omar@example.com"));
    const text = JSON.stringify(printed);
    expect(text).toContain("Failed query: select 1");
    expect(text).not.toContain("omar");
  });

  it("copes with things that aren't errors", () => {
    expect(safeError(undefined)).toEqual({
      type: "NonError",
      message: "Non-error value thrown",
    });
    expect(safeError("call +1 415 555 0123").message).toBe("call [phone]");
  });
});

describe("grouping", () => {
  const meta = { environment: "production", now: new Date("2026-12-17T10:00:00Z") };
  const print = (message: string, route = "/dashboard") =>
    buildEvent(new TypeError(message), { source: "server", route }, meta).fingerprint.join("|");

  it("splits different bugs on one page, and joins one bug with changing values", () => {
    expect(print("x is undefined")).not.toBe(print("y is not a function"));
    expect(print('event "Picnic" has 12 guests')).toBe(print('event "Dinner" has 3 guests'));
    expect(print("x is undefined", "/")).not.toBe(print("x is undefined"));
  });
});

describe("buildEvent", () => {
  it("carries only the scrubbed error, route and tags", () => {
    const event = buildEvent(
      { name: "TypeError", message: "bad for lina@example.com" },
      { source: "server", route: "/[slug]", method: "GET" },
      { environment: "production", now: new Date("2026-10-26T10:00:00Z"), eventId: "a-b" },
    );
    expect(event.event_id).toBe("ab");
    expect(event.transaction).toBe("/[slug]");
    expect(event.exception.values[0]?.value).toBe("bad for [email]");
    expect(event.tags).toEqual({ source: "server", method: "GET" });
    expect(event).not.toHaveProperty("release");
    expect(JSON.stringify(event)).not.toContain("lina@example.com");
  });
});

describe("reportError", () => {
  afterEach(() => {
    mockEnv.ERROR_REPORTING_DSN = undefined;
    vi.unstubAllGlobals();
  });

  it("does nothing when no DSN is configured", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(isErrorReportingEnabled()).toBe(false);
    await reportError(new Error("boom"), { source: "server", route: "/[slug]" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts a scrubbed event to the project's envelope endpoint", async () => {
    mockEnv.ERROR_REPORTING_DSN = "https://publickey@errors.example.com/5";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    expect(isErrorReportingEnabled()).toBe(true);

    await reportError(new TypeError("cannot read lina@example.com"), {
      source: "server",
      route: "/r/[credential]",
      method: "POST",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://errors.example.com/api/5/envelope/");
    expect((init.headers as Record<string, string>)["x-sentry-auth"]).toContain(
      "sentry_key=publickey",
    );
    const body = eventIn(init);
    expect(body.transaction).toBe("/r/[credential]");
    expect(body.release).toBe("abc1234");
    expect(body.exception.values[0]).toMatchObject({
      type: "TypeError",
      value: "cannot read [email]",
    });
    expect(init.body).not.toContain("lina@example.com");
  });

  it("keeps the details of browser errors, which arrive as plain objects", async () => {
    mockEnv.ERROR_REPORTING_DSN = "https://publickey@errors.example.com/5";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    await reportError(
      {
        name: "TypeError",
        message: "x is undefined",
        stack: "TypeError: x\n    at a (/app/a.js:1:2)",
      },
      { source: "client", route: "/[slug]" },
    );

    const body = eventIn((fetchMock.mock.calls[0] as [string, RequestInit])[1]);
    expect(body.exception.values[0]).toMatchObject({ type: "TypeError", value: "x is undefined" });
    expect(body.exception.values[0].stacktrace.frames).toHaveLength(1);
  });

  it("never throws when the reporting server is down", async () => {
    mockEnv.ERROR_REPORTING_DSN = "https://publickey@errors.example.com/5";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await expect(
      reportError(new Error("boom"), { source: "job", job: "email.send" }),
    ).resolves.toBeUndefined();
  });

  it("ignores a malformed DSN", async () => {
    mockEnv.ERROR_REPORTING_DSN = "not-a-dsn";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await reportError(new Error("boom"), { source: "client" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
