import type { ThemeId } from "@/features/events/schema";

type Occasion = {
  /** The first look is the one the page opens with. */
  looks: readonly [ThemeId, ThemeId, ThemeId];
  /** When each sample invite starts, in UTC. The day and hour must fit its words. */
  samples: readonly [string, string, string];
};

/**
 * The occasions with a page of their own (`/invites/<occasion>`). The words are in
 * `src/i18n/messages/en.json` under `occasions.items.<id>`: sample invites to start from,
 * questions worth asking, and advice. `tests/unit/seo.test.ts` checks that each has them all.
 */
export const OCCASIONS = {
  birthday: {
    looks: ["confetti", "cyber", "oasis"],
    samples: ["2027-03-06T20:00:00Z", "2027-04-16T19:30:00Z", "2027-06-12T14:00:00Z"],
  },
  "picnic-and-hike": {
    looks: ["wild", "sunset", "matcha"],
    samples: ["2027-05-08T05:30:00Z", "2027-05-23T12:00:00Z", "2027-07-10T13:00:00Z"],
  },
  "game-night": {
    looks: ["midnight", "cyber", "clean"],
    samples: ["2027-01-22T20:00:00Z", "2027-02-13T19:00:00Z", "2027-02-25T21:00:00Z"],
  },
  dinner: {
    looks: ["bloom", "matcha", "midnight"],
    samples: ["2027-03-20T19:30:00Z", "2027-04-09T19:00:00Z", "2027-05-15T20:00:00Z"],
  },
  "club-meetup": {
    looks: ["clean", "aura", "matcha"],
    samples: ["2027-02-17T20:00:00Z", "2027-04-24T07:00:00Z", "2027-06-01T16:00:00Z"],
  },
} as const satisfies Record<string, Occasion>;

export type OccasionId = keyof typeof OCCASIONS;

export const OCCASION_IDS = Object.keys(OCCASIONS) as OccasionId[];

export const OCCASION_PATHS = OCCASION_IDS.map((id) => `/invites/${id}` as const);

export function isOccasionId(value: string): value is OccasionId {
  return Object.hasOwn(OCCASIONS, value);
}
