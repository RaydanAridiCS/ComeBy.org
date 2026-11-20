import { describe, expect, it } from "vitest";
import {
  hostParent,
  NAV_BACK,
  NAV_FORWARD,
  navTransitionTypes,
} from "@/components/motion/nav-direction";

const EVENT = "/dashboard/events/0b9c3f5e-6a1d-4c47-9a53-2f1d3c4b5a6e";

describe("host-area navigation direction", () => {
  it("knows the page above each host page", () => {
    expect(hostParent("/dashboard")).toBeNull();
    expect(hostParent(EVENT)).toBe("/dashboard");
    expect(hostParent("/dashboard/events/new?theme=wild")).toBe("/dashboard");
    expect(hostParent("/dashboard/settings#sessions")).toBe("/dashboard");
    expect(hostParent(`${EVENT}/edit`)).toBe(EVENT);
    expect(hostParent("/admin")).toBeNull();
    expect(hostParent("/lina-20th")).toBeNull();
  });

  it("slides forward going down and back going up", () => {
    expect(navTransitionTypes("/dashboard", EVENT)).toEqual(NAV_FORWARD);
    expect(navTransitionTypes(EVENT, `${EVENT}/edit`)).toEqual(NAV_FORWARD);
    expect(navTransitionTypes("/dashboard", `${EVENT}/edit`)).toEqual(NAV_FORWARD);
    expect(navTransitionTypes("/dashboard/", "/dashboard/settings")).toEqual(NAV_FORWARD);
    expect(navTransitionTypes(`${EVENT}/edit`, EVENT)).toEqual(NAV_BACK);
    expect(navTransitionTypes(`${EVENT}?created=1`, "/dashboard")).toEqual(NAV_BACK);
    expect(navTransitionTypes("/dashboard/settings", "/dashboard")).toEqual(NAV_BACK);
  });

  it("fades for sideways moves, the same page and pages outside the host area", () => {
    expect(navTransitionTypes(EVENT, "/dashboard/settings")).toBeUndefined();
    expect(navTransitionTypes(`${EVENT}/edit`, "/dashboard/events/new")).toBeUndefined();
    expect(navTransitionTypes("/dashboard", "/dashboard")).toBeUndefined();
    expect(navTransitionTypes("/dashboard", "/admin")).toBeUndefined();
    expect(navTransitionTypes("/", "/dashboard")).toBeUndefined();
  });
});
