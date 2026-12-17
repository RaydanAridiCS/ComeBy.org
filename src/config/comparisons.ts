/**
 * Everything we say about other invite apps (`/compare`).
 *
 * The rules, checked by `tests/unit/comparisons.test.ts`:
 * - A fact about another company comes from that company's own page, named in `source`, and
 *   carries the day somebody read it there. What we could not find there is `null`, and the
 *   page leaves it out instead of guessing.
 * - The sentences are in `src/i18n/messages/en.json` under `compare.apps.<id>`. Their
 *   numbers come from `values` here, never from the text.
 * - Each reason to pick one app or the other rests on a topic that has a fact.
 *
 * To recheck: open each `source`, fix `values` and the sentence, and update `checked`.
 */

/** The rows of a comparison, in the order they are shown. */
export const COMPARISON_TOPICS = [
  "cost",
  "guest",
  "limit",
  "ads",
  "sending",
  "extras",
  "strangers",
] as const;

export type ComparisonTopic = (typeof COMPARISON_TOPICS)[number];

export type ComparisonFact = {
  /** The company's own page that says it. */
  source: string;
  /** The day we read it there (YYYY-MM-DD). */
  checked: string;
  /** The numbers in the sentence, by placeholder name, unique within an app. Money is in US dollars. */
  values?: Readonly<Record<string, number>>;
};

export type Comparison = {
  /** The product's name as its maker writes it. */
  name: string;
  facts: Readonly<Record<ComparisonTopic, ComparisonFact | null>>;
  /** When the other app is the better choice, by the topic the reason rests on. */
  pickThem: readonly ComparisonTopic[];
  /** When Comeby is. */
  pickUs: readonly ComparisonTopic[];
};

/** The party the prices are for. Evite's `mid` tier is the one that covers it. */
export const PARTY_OF = 40;

const CHECKED = "2026-12-17";
const fact = (source: string, values?: ComparisonFact["values"]): ComparisonFact => ({
  source,
  checked: CHECKED,
  values,
});

const EVITE_HELP = "https://support.evite.com";
const APPLE_GUIDE = "https://support.apple.com/guide/apple-invites";
const PARTIFUL_HELP = "https://help.partiful.com/en-us/articles";

/** In alphabetical order, which is also the order on the page. */
export const COMPARISONS = {
  "apple-invites": {
    name: "Apple Invites",
    facts: {
      cost: fact("https://support.apple.com/en-us/108047", { monthly: 0.99 }),
      guest: fact(`${APPLE_GUIDE}/rsvp-to-an-event-devc9d9cdbd5/ios`),
      limit: null,
      ads: null,
      sending: fact(`${APPLE_GUIDE}/invite-guests-dev851dd16db/ios`),
      extras: fact(`${APPLE_GUIDE}/DEV1D1C7CB6B/`),
      strangers: null,
    },
    pickThem: ["extras", "cost"],
    pickUs: ["cost", "guest"],
  },
  evite: {
    name: "Evite",
    facts: {
      cost: fact(`${EVITE_HELP}/pricing-and-billing/pricing-questions/invitation-pricing`, {
        smallGuests: 12,
        smallPrice: 17.99,
        midGuests: 75,
        midPrice: 68.99,
        largeGuests: 750,
        largePrice: 99.99,
      }),
      guest: fact(`${EVITE_HELP}/products/invitations/general-and-troubleshooting/how-to-rsvp`),
      limit: fact(
        `${EVITE_HELP}/products/invitations/manage-and-edit-guest-list/guest-list-limit`,
        { freeGuests: 750 },
      ),
      ads: fact(`${EVITE_HELP}/pricing-and-billing/pricing-questions/invitation-pricing`),
      sending: fact(`${EVITE_HELP}/products/invitations/create-and-edit/send-invitation-by-text`),
      extras: fact("https://www.evite.com/"),
      strangers: null,
    },
    pickThem: ["sending", "limit", "extras"],
    pickUs: ["ads", "cost"],
  },
  luma: {
    name: "Luma",
    facts: {
      cost: fact("https://luma.com/pricing", { fee: 0.05, plus: 59 }),
      guest: fact("https://help.luma.com/p/event-registration-process"),
      limit: fact("https://luma.com/pricing"),
      ads: null,
      sending: fact("https://luma.com/pricing", { invites: 500 }),
      extras: fact("https://luma.com/pricing"),
      strangers: fact("https://help.luma.com/p/setting-your-event-visibility"),
    },
    pickThem: ["extras", "strangers", "limit"],
    pickUs: ["guest", "strangers"],
  },
  "paperless-post": {
    name: "Paperless Post",
    facts: {
      cost: fact("https://www.paperlesspost.com/pricing", {
        coinsEach: 5,
        exampleGuests: 40,
        coins: 200,
        proPrice: 250,
        proGuests: 250,
      }),
      guest: null,
      limit: fact("https://www.paperlesspost.com/free-invitations", { freeGuests: 50 }),
      ads: fact("https://www.paperlesspost.com/free-invitations"),
      sending: fact("https://www.paperlesspost.com/features"),
      extras: fact("https://www.paperlesspost.com/features"),
      strangers: null,
    },
    pickThem: ["extras", "sending"],
    pickUs: ["cost", "limit"],
  },
  partiful: {
    name: "Partiful",
    facts: {
      cost: fact(
        "https://help.partiful.com/hc/en-us/articles/27354376389403-Does-Partiful-cost-money",
      ),
      guest: fact(`${PARTIFUL_HELP}/15525505-how-do-i-rsvp-to-an-event-on-partiful`),
      limit: fact(`${PARTIFUL_HELP}/15525323-how-many-guests-can-i-invite`, { invited: 1000 }),
      ads: null,
      sending: fact(`${PARTIFUL_HELP}/15777531-how-do-i-send-a-text-blast`),
      extras: fact(`${PARTIFUL_HELP}/15525422-can-i-poll-or-survey-my-guests`),
      strangers: null,
    },
    pickThem: ["sending", "extras", "limit"],
    pickUs: ["guest"],
  },
} as const satisfies Record<string, Comparison>;

export type ComparisonId = keyof typeof COMPARISONS;

export const COMPARISON_IDS = Object.keys(COMPARISONS) as ComparisonId[];

export const COMPARISON_PATHS = COMPARISON_IDS.map((id) => `/compare/${id}` as const);

export function isComparisonId(value: string): value is ComparisonId {
  return Object.hasOwn(COMPARISONS, value);
}

/** Every number the sentences about an app may use. */
export function comparisonValues(id: ComparisonId): Record<string, number> {
  const facts = Object.values<ComparisonFact | null>(COMPARISONS[id].facts);
  return Object.assign({ party: PARTY_OF }, ...facts.map((f) => f?.values));
}

/** The oldest reading behind a set of facts: the date a page can honestly show. */
export function checkedOn(ids: readonly ComparisonId[] = COMPARISON_IDS): string {
  const dates = ids.flatMap((id) =>
    Object.values<ComparisonFact | null>(COMPARISONS[id].facts).flatMap((f) => f?.checked ?? []),
  );
  return dates.sort()[0] ?? CHECKED;
}

/** What Comeby doesn't do, so nobody finds out after signing up (`compare.missing.*`). */
export const COMEBY_MISSING = [
  "texts",
  "sending",
  "tickets",
  "store",
  "album",
  "languages",
  "size",
] as const;
