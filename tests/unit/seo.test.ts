import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { publicPageMetadata } from "@/config/seo";
import { landingStructuredData, serializeJsonLd } from "@/features/marketing/structured-data";

/** Mirrors how crawlers read the rules: the longest matching rule wins, "$" anchors the end. */
function isAllowed(path: string, allow: string[], disallow: string[]): boolean {
  const matches = (rule: string) =>
    rule.endsWith("$") ? path === rule.slice(0, -1) : path.startsWith(rule);
  const longest = (rules: string[]) =>
    Math.max(-1, ...rules.filter(matches).map((rule) => rule.length));
  return longest(allow) >= longest(disallow);
}

describe("robots.txt and sitemap.xml", () => {
  const rule = (() => {
    const first = robots().rules;
    const single = Array.isArray(first) ? first[0] : first;
    return {
      allow: [single?.allow ?? []].flat(),
      disallow: [single?.disallow ?? []].flat(),
    };
  })();

  it("allow every page the sitemap lists", () => {
    for (const entry of sitemap()) {
      const path = new URL(entry.url).pathname;
      expect(isAllowed(path, rule.allow, rule.disallow), path).toBe(true);
    }
  });

  it("keep private pages out of the index", () => {
    for (const path of ["/signup", "/login", "/dashboard", "/some-invite", "/r/abc"]) {
      expect(isAllowed(path, rule.allow, rule.disallow), path).toBe(false);
    }
  });
});

describe("public page metadata", () => {
  it("gives each indexable page a canonical URL and full social tags with the site image", () => {
    const meta = publicPageMetadata({
      path: "/privacy",
      title: "Privacy Policy",
      shareTitle: "Privacy Policy · Comeby",
      description: "What we store.",
      siteName: "Comeby",
      imageAlt: "Comeby preview",
    });
    expect(meta.alternates.canonical).toBe("/privacy");
    expect(meta.openGraph).toMatchObject({ url: "/privacy", title: "Privacy Policy · Comeby" });
    expect(meta.openGraph.images[0]).toMatchObject({
      url: "/opengraph-image",
      alt: "Comeby preview",
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Privacy Policy · Comeby",
    });
    expect(meta.twitter.images[0]?.width).toBe(1200);
  });
});

describe("landing JSON-LD", () => {
  it("describes the site, its publisher and a free web app", () => {
    const data = landingStructuredData({ url: "https://comeby.org/", appDescription: "Invites." });
    const types = data["@graph"].map((node) => node["@type"]);
    expect(types).toEqual(["WebSite", "Organization", "SoftwareApplication"]);
    const app = data["@graph"][2] as Record<string, unknown>;
    expect(app).toMatchObject({ isAccessibleForFree: true, operatingSystem: "Web" });
    expect(app.offers).toMatchObject({ price: "0" });
    expect(JSON.stringify(data)).toContain('"url":"https://comeby.org/"');
  });

  it("can never close its script tag", () => {
    const json = serializeJsonLd({ name: "</script><script>alert(1)</script> & more" });
    expect(json).not.toContain("<");
    expect(json).not.toContain(">");
    expect(JSON.parse(json)).toEqual({ name: "</script><script>alert(1)</script> & more" });
    const separator = String.fromCharCode(0x2028);
    const separators = serializeJsonLd({ text: `a${separator}b` });
    // Escaped in the output, and the same text once parsed.
    expect(separators).not.toContain(separator);
    expect(JSON.parse(separators)).toEqual({ text: `a${separator}b` });
  });
});
