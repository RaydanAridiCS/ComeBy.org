import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { FIELD_LIMITS, LIMITS } from "@/config/limits";
import { OCCASION_IDS } from "@/config/occasions";
import { INDEXABLE_PATHS, PREVIEWED_PATHS, previewPath, publicPageMetadata } from "@/config/seo";
import { RESERVED_SLUGS } from "@/config/site";
import { pagePreview } from "@/features/marketing/page-previews";
import {
  breadcrumbs,
  landingStructuredData,
  questionsPage,
  serializeJsonLd,
} from "@/features/marketing/structured-data";
import en from "@/i18n/messages/en.json";

/** Mirrors how crawlers read the rules: the longest matching rule wins, "$" anchors the end. */
function isAllowed(path: string, allow: string[], disallow: string[]): boolean {
  const matches = (rule: string) =>
    rule.endsWith("$") ? path === rule.slice(0, -1) : path.startsWith(rule);
  const longest = (rules: string[]) =>
    Math.max(-1, ...rules.filter(matches).map((rule) => rule.length));
  return longest(allow) >= longest(disallow);
}

describe("robots.txt", () => {
  const rules = [robots().rules].flat();
  const group = (agent: string) => {
    const rule = rules.find((candidate) => [candidate.userAgent ?? []].flat().includes(agent));
    if (!rule) throw new Error(`No rule for ${agent}`);
    return { allow: [rule.allow ?? []].flat(), disallow: [rule.disallow ?? []].flat() };
  };
  const everyone = group("*");

  it("lets search engines read every page in the sitemap, and what draws it", () => {
    const paths = sitemap().map((entry) => new URL(entry.url).pathname);
    const assets = ["/_next/static/chunks/a.css", "/icon.svg", "/opengraph-image"];
    for (const path of [...paths, ...assets, "/previews/faq.png"]) {
      expect(isAllowed(path, everyone.allow, everyone.disallow), path).toBe(true);
    }
  });

  it("lets link previews and the noindex on an invite be read", () => {
    for (const path of ["/some-invite", "/some-invite/preview.png", "/dashboard-party"]) {
      expect(isAllowed(path, everyone.allow, everyone.disallow), path).toBe(true);
    }
  });

  it("keeps crawlers away from data, private links and the app", () => {
    for (const path of ["/api/health", "/r/abc.def", "/dashboard", "/dashboard/settings"]) {
      expect(isAllowed(path, everyone.allow, everyone.disallow), path).toBe(false);
    }
  });

  it("gives training crawlers the public pages and no invite", () => {
    const training = group("GPTBot");
    for (const path of [...INDEXABLE_PATHS, "/_next/static/chunks/a.css"]) {
      expect(isAllowed(path, training.allow, training.disallow), path).toBe(true);
    }
    for (const path of ["/some-invite", "/faqs-and-friends", "/invites-party", "/dashboard"]) {
      expect(isAllowed(path, training.allow, training.disallow), path).toBe(false);
    }
  });
});

describe("sitemap.xml", () => {
  it("lists the indexable pages, each with the day it changed", () => {
    const entries = sitemap();
    expect(entries.map((entry) => new URL(entry.url).pathname)).toEqual([...INDEXABLE_PATHS]);
    for (const { url, lastModified } of entries) {
      expect(lastModified, url).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(String(lastModified)), url).toBeLessThanOrEqual(Date.now());
    }
  });

  it("only has pages whose address no event can take", () => {
    for (const path of INDEXABLE_PATHS) {
      const first = path.split("/")[1];
      if (first) expect(RESERVED_SLUGS.has(first), path).toBe(true);
    }
    expect(RESERVED_SLUGS.has("previews")).toBe(true);
  });
});

describe("preview images", () => {
  it("exist for each page that names one, with its own title", () => {
    const titles = PREVIEWED_PATHS.map((path) => pagePreview(path)?.title);
    expect(titles).not.toContain(undefined);
    expect(new Set(titles).size).toBe(PREVIEWED_PATHS.length);
    expect(previewPath("/compare/evite")).toBe("/previews/compare-evite.png");
    expect(previewPath("/terms")).toBe("/opengraph-image");
  });
});

describe("occasion pages", () => {
  it.each(OCCASION_IDS)("%s has its own words, questions and advice", (id) => {
    const item = en.occasions.items[id];
    for (const part of [item.words, item.asks, item.tips]) {
      expect(Object.keys(part)).toEqual(["one", "two", "three"]);
    }
    for (const { title, details } of Object.values(item.words)) {
      expect(title.length).toBeLessThanOrEqual(FIELD_LIMITS.titleMaxLength);
      expect(details.length).toBeLessThanOrEqual(LIMITS.descriptionMaxLength);
    }
    for (const question of Object.values(item.asks)) {
      expect(question.length).toBeLessThanOrEqual(FIELD_LIMITS.questionLabelMaxLength);
    }
  });

  it("never repeat each other", () => {
    const texts = OCCASION_IDS.flatMap((id) => {
      const { words, asks, tips, intro, metaTitle, metaDescription } = en.occasions.items[id];
      return [
        intro,
        metaTitle,
        metaDescription,
        ...Object.values(words).map((sample) => sample.details),
        ...Object.values(asks),
        ...Object.values(tips).map((tip) => tip.body),
      ];
    });
    expect(new Set(texts).size).toBe(texts.length);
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
    expect(meta.robots).toEqual({ index: true, follow: true });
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

describe("JSON-LD", () => {
  it("numbers the steps down to a page, and pairs each question with its answer", () => {
    const trail = breadcrumbs([
      { name: "Comeby", url: "https://comeby.org/" },
      { name: "Questions", url: "https://comeby.org/faq" },
    ]);
    expect(trail.itemListElement.map((step) => step.position)).toEqual([1, 2]);
    const [question] = questionsPage([{ q: "Is it free?", a: "Yes." }]).mainEntity;
    expect(question).toMatchObject({ name: "Is it free?", acceptedAnswer: { text: "Yes." } });
  });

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
