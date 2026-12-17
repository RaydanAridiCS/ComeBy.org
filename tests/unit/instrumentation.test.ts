import { afterEach, describe, expect, it, vi } from "vitest";

const logger = vi.hoisted(() => ({ error: vi.fn(), fatal: vi.fn(), info: vi.fn(), warn: vi.fn() }));
const reportError = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/logger", () => ({ logger }));
vi.mock("@/server/monitoring/error-reporting", () => ({ reportError }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("onRequestError", () => {
  it("writes down the route pattern and never the address, which can be a guest's secret", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const { onRequestError } = await import("@/instrumentation");
    const secret = "0190f3c1.s3cr3t-credential";
    await onRequestError(
      new Error("boom"),
      { path: `/r/${secret}?next=/lina-turns-30`, method: "GET", headers: {} },
      {
        routerKind: "App Router",
        routePath: "/r/[credential]",
        routeType: "route",
        renderSource: "react-server-components",
        revalidateReason: undefined,
      },
    );

    const written = JSON.stringify([logger.error.mock.calls, reportError.mock.calls]);
    expect(written).toContain("/r/[credential]");
    expect(written).not.toContain("s3cr3t");
    expect(written).not.toContain("lina-turns-30");
  });
});
