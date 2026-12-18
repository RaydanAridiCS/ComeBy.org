// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { dismissOffer, OFFER_SNOOZE_DAYS, offerDismissed } from "@/features/pwa/install-state";
import { isOfflineFallbackCandidate, isOwnCache } from "@/sw/fetch-rules";
import { offlinePageHtml } from "@/sw/offline-page";

const origin = "https://comeby.org";
const navigate = (url: string, method = "GET") => ({ method, mode: "navigate", url });

describe("isOfflineFallbackCandidate", () => {
  it("steps in only for a page navigation on this site", () => {
    expect(isOfflineFallbackCandidate(navigate(`${origin}/dashboard`), origin)).toBe(true);
    expect(isOfflineFallbackCandidate(navigate(`${origin}/linas-20th-4tuik`), origin)).toBe(true);
  });

  it("leaves everything else to the network: assets, data, other sites, other methods", () => {
    const cases = [
      { method: "GET", mode: "cors", url: `${origin}/_next/static/chunks/app.js` },
      { method: "GET", mode: "same-origin", url: `${origin}/dashboard?_rsc=1` },
      navigate(`${origin}/api/events/1/export`),
      navigate(`${origin}/dashboard`, "POST"),
      navigate("https://wa.me/?text=hi"),
      navigate("not a url"),
    ];
    for (const request of cases) expect(isOfflineFallbackCandidate(request, origin)).toBe(false);
  });
});

describe("caches", () => {
  it("treats every cache under its prefix as its own, to delete", () => {
    expect(isOwnCache("comeby-v1")).toBe(true);
    expect(isOwnCache("other-app")).toBe(false);
  });
});

describe("offlinePageHtml", () => {
  it("is a complete page with a skip link target and a retry link to the failed page", () => {
    const html = offlinePageHtml(`${origin}/dashboard/events/abc`);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<main id="main" tabindex="-1">');
    expect(html).toContain("You&#39;re offline");
    expect(html).toContain(`href="${origin}/dashboard/events/abc"`);
    expect(html).not.toContain("<script");
  });

  it("is light whatever the device is set to, like the app before anyone picks", () => {
    const html = offlinePageHtml(`${origin}/dashboard`);
    expect(html).not.toContain("prefers-color-scheme");
    expect(html).toContain('<meta name="color-scheme" content="light">');
  });

  it("escapes the address it links back to", () => {
    const html = offlinePageHtml(`${origin}/x?a="><script>`);
    expect(html).not.toContain('"><script>');
    expect(html).toContain("&quot;&gt;&lt;script&gt;");
  });
});

describe("install offer snooze", () => {
  it(`stays away for ${OFFER_SNOOZE_DAYS} days once dismissed`, () => {
    localStorage.clear();
    const day = 24 * 60 * 60 * 1000;
    const now = Date.UTC(2026, 10, 20);
    expect(offerDismissed(now)).toBe(false);
    dismissOffer(now);
    expect(offerDismissed(now + (OFFER_SNOOZE_DAYS - 1) * day)).toBe(true);
    expect(offerDismissed(now + (OFFER_SNOOZE_DAYS + 1) * day)).toBe(false);
  });
});
