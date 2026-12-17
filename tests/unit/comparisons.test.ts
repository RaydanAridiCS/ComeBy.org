import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import {
  COMEBY_MISSING,
  COMPARISON_IDS,
  COMPARISON_PATHS,
  COMPARISON_TOPICS,
  COMPARISONS,
  type ComparisonFact,
  type ComparisonId,
  checkedOn,
  comparisonValues,
  PARTY_OF,
} from "@/config/comparisons";
import { LIMITS } from "@/config/limits";
import { INDEXABLE_PATHS } from "@/config/seo";
import { RESERVED_SLUGS } from "@/config/site";
import en from "@/i18n/messages/en.json";

/*
 * What we publish about other companies has to be true and checkable: every sentence needs a
 * fact, every fact needs the company's own page and the day it was read, and the numbers live
 * in one place.
 */

/** The only sites a claim about each app may come from. */
const OWN_SITES: Record<ComparisonId, string[]> = {
  "apple-invites": ["support.apple.com", "www.apple.com"],
  evite: ["www.evite.com", "support.evite.com"],
  luma: ["luma.com", "help.luma.com"],
  "paperless-post": ["www.paperlesspost.com"],
  partiful: ["partiful.com", "help.partiful.com"],
};

type AppMessages = Record<string, string> & {
  pickThem: Record<string, string>;
  pickUs: Record<string, string>;
};
const messagesOf = (id: ComparisonId) => en.compare.apps[id] as unknown as AppMessages;
const factsOf = (id: ComparisonId) =>
  Object.entries(COMPARISONS[id].facts).filter(
    (entry): entry is [string, ComparisonFact] => entry[1] !== null,
  );
const sentencesOf = (id: ComparisonId) => {
  const { pickThem, pickUs, ...rest } = messagesOf(id);
  return { ...rest, ...prefixed("pickThem", pickThem), ...prefixed("pickUs", pickUs) };
};
const prefixed = (prefix: string, texts: Record<string, string>) =>
  Object.fromEntries(Object.entries(texts).map(([key, text]) => [`${prefix}.${key}`, text]));

describe.each(COMPARISON_IDS)("what we say about %s", (id) => {
  it("comes from the company's own pages, with the day it was read", () => {
    expect(factsOf(id).length).toBeGreaterThan(2);
    for (const [topic, fact] of factsOf(id)) {
      const source = new URL(fact.source);
      expect(source.protocol, topic).toBe("https:");
      expect(OWN_SITES[id], topic).toContain(source.hostname);
      expect(fact.checked, topic).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(fact.checked), topic).toBeLessThanOrEqual(Date.now());
    }
  });

  it("has a sentence for each fact and none without one", () => {
    const said = COMPARISON_TOPICS.filter((topic) => topic in messagesOf(id));
    expect(said).toEqual(COMPARISON_TOPICS.filter((topic) => COMPARISONS[id].facts[topic]));
  });

  it("rests each reason to pick one or the other on a fact", () => {
    const { facts, pickThem, pickUs } = COMPARISONS[id];
    expect(Object.keys(messagesOf(id).pickThem).sort()).toEqual([...pickThem].sort());
    expect(Object.keys(messagesOf(id).pickUs).sort()).toEqual([...pickUs].sort());
    for (const topic of [...pickThem, ...pickUs]) expect(facts[topic], topic).not.toBeNull();
    expect(pickThem.length).toBeGreaterThan(0);
  });

  it("takes every number from the facts file", () => {
    for (const [key, text] of Object.entries(sentencesOf(id))) {
      const typed = text.replace(/\{[^}]*\}/g, "").replaceAll("$0", "");
      expect(typed, key).not.toMatch(/\d/);
    }
  });

  it("reads as a finished sentence, with the numbers filled in", () => {
    const t = createTranslator({
      locale: "en",
      messages: en,
      namespace: "compare",
      onError: (error) => {
        throw error;
      },
    });
    const values = { ...comparisonValues(id), responses: LIMITS.responsesPerEvent, looks: 10 };
    for (const key of Object.keys(sentencesOf(id))) {
      const text = t(`apps.${id}.${key}` as "apps.evite.cost", values);
      expect(text, key).not.toMatch(/[{}]|NaN|undefined/);
    }
  });
});

describe("the comparison pages", () => {
  it("quote the Evite tier that covers the party they talk about", () => {
    const { smallGuests = 0, midGuests = 0 } = comparisonValues("evite");
    expect(PARTY_OF).toBeGreaterThan(smallGuests);
    expect(PARTY_OF).toBeLessThanOrEqual(midGuests);
  });

  it("say what Comeby doesn't do", () => {
    expect(Object.keys(en.compare.missing).sort()).toEqual([...COMEBY_MISSING].sort());
  });

  it("show the oldest reading, can be found by search, and can't be taken by an event", () => {
    expect(checkedOn()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(INDEXABLE_PATHS).toEqual(expect.arrayContaining(["/compare", ...COMPARISON_PATHS]));
    expect(RESERVED_SLUGS.has("compare")).toBe(true);
  });
});
