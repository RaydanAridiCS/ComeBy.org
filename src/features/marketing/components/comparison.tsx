import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  COMEBY_MISSING,
  COMPARISON_IDS,
  COMPARISON_TOPICS,
  COMPARISONS,
  type ComparisonFact,
  type ComparisonId,
  type ComparisonTopic,
  checkedOn,
  comparisonValues,
} from "@/config/comparisons";
import { LIMITS } from "@/config/limits";
import { SITE } from "@/config/site";
import { THEME_LIST } from "@/themes";

/*
 * The building blocks of the comparison pages and the price list on the landing page. Every
 * sentence about another app is printed with a link to the page it came from; the facts and
 * their rules are in src/config/comparisons.ts.
 */

/** Our own numbers, for sentences that mention Comeby. */
const OURS = { responses: LIMITS.responsesPerEvent, looks: THEME_LIST.length };

// Not every app has every key, so TypeScript can't know that one exists; the unit test does.
type AppKey = "apps.evite.cost";

/** A sentence about an app, with the numbers from the facts file filled in. */
export function appText(
  t: (key: AppKey, values: Record<string, number>) => string,
  id: ComparisonId,
  key: string,
): string {
  return t(`apps.${id}.${key}` as AppKey, { ...comparisonValues(id), ...OURS });
}

function useAppText() {
  const t = useTranslations("compare");
  return (id: ComparisonId, key: string) => appText(t, id, key);
}

/** The day the facts were read, written out. */
export function useCheckedDate(ids?: readonly ComparisonId[]): string {
  return useFormatter().dateTime(new Date(`${checkedOn(ids)}T00:00:00Z`), {
    dateStyle: "long",
    timeZone: "UTC",
  });
}

function factOf(id: ComparisonId, topic: ComparisonTopic): ComparisonFact | null {
  return COMPARISONS[id].facts[topic];
}

function SourceLink({ id, topic }: { id: ComparisonId; topic: ComparisonTopic }) {
  const t = useTranslations("compare");
  const fact = factOf(id, topic);
  if (!fact) return null;
  return (
    <a
      href={fact.source}
      rel="noopener nofollow"
      className="inline-flex min-h-11 items-center rounded-sm text-muted-foreground text-sm underline decoration-1 underline-offset-4 hover:text-foreground sm:min-h-8"
    >
      {t("source", { host: new URL(fact.source).hostname.replace(/^www\./, "") })}
      <span className="sr-only">
        {" "}
        ({t("sourceAbout", { name: COMPARISONS[id].name, topic: t(`topics.${topic}`) })})
      </span>
    </a>
  );
}

/** A fact with its source under it, or the plain statement that their pages don't say. */
function Fact({ id, topic }: { id: ComparisonId; topic: ComparisonTopic }) {
  const t = useTranslations("compare");
  const text = useAppText();
  if (!factOf(id, topic)) return <p className="text-muted-foreground">{t("notStated")}</p>;
  return (
    <>
      <p>{text(id, topic)}</p>
      <SourceLink id={id} topic={topic} />
    </>
  );
}

const cell = "block py-1.5 align-top lg:table-cell lg:px-4 lg:py-6 lg:first:ps-0 lg:last:pe-0";
const row = "block border-b py-6 lg:table-row lg:py-0";

/** On phones each row is a block, so a cell has to say which column it belongs to. */
function CellLabel({ children }: { children: ReactNode }) {
  return (
    <span className="mb-0.5 block font-semibold text-muted-foreground text-sm lg:hidden">
      {children}
    </span>
  );
}

const OVERVIEW_TOPICS = ["cost", "guest", "limit"] as const;

/** All the apps at once: one row each, Comeby first. */
export function OverviewTable({ link }: { link: (id: ComparisonId, label: string) => ReactNode }) {
  const t = useTranslations("compare");
  const text = useAppText();
  const heading = (topic: (typeof OVERVIEW_TOPICS)[number]) =>
    topic === "cost" ? t("columnPrice") : t(`topics.${topic}`);
  const price = "heading mb-1.5 block text-headline";
  return (
    <table className="block w-full text-start text-lg lg:table lg:table-fixed lg:text-base">
      <caption className="sr-only">{t("overview")}</caption>
      <thead className="sr-only lg:not-sr-only lg:table-header-group">
        <tr className="border-b-2 border-foreground">
          <th scope="col" className="w-[22%] py-3 pe-4 text-start font-semibold">
            {t("columnApp")}
          </th>
          {OVERVIEW_TOPICS.map((topic) => (
            <th
              key={topic}
              scope="col"
              className="px-4 py-3 text-start font-semibold last:pe-0 first-of-type:w-[34%]"
            >
              {heading(topic)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block border-t-2 border-foreground lg:table-row-group lg:border-t-0">
        <tr className={`${row} bg-brand-50`}>
          <th scope="row" className={`${cell} px-4 text-start lg:first:ps-4`}>
            <span className="heading block text-headline">{SITE.name}</span>
          </th>
          {OVERVIEW_TOPICS.map((topic) => (
            <td key={topic} className={`${cell} px-4`}>
              <CellLabel>{heading(topic)}</CellLabel>
              {topic === "cost" ? <span className={price}>$0</span> : null}
              <p>{t(`comeby.${topic}`, OURS)}</p>
            </td>
          ))}
        </tr>
        {COMPARISON_IDS.map((id) => (
          <tr key={id} className={row}>
            <th scope="row" className={`${cell} text-start font-normal`}>
              <span className="heading block text-headline">{COMPARISONS[id].name}</span>
              {link(id, t("readMore", { name: COMPARISONS[id].name }))}
            </th>
            {OVERVIEW_TOPICS.map((topic) => (
              <td key={topic} className={cell}>
                <CellLabel>{heading(topic)}</CellLabel>
                {topic === "cost" ? <span className={price}>{text(id, "price")}</span> : null}
                <Fact id={id} topic={topic} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One app next to Comeby, with only the rows their own pages answer. */
export function SideBySide({ id }: { id: ComparisonId }) {
  const t = useTranslations("compare");
  const { name } = COMPARISONS[id];
  const topics = COMPARISON_TOPICS.filter((topic) => factOf(id, topic));
  return (
    <table className="block w-full text-start text-lg lg:table lg:table-fixed">
      <caption className="sr-only">{t("appTitle", { name })}</caption>
      <thead className="sr-only lg:not-sr-only lg:table-header-group">
        <tr className="border-b-2 border-foreground">
          <td className="w-[24%]" />
          <th scope="col" className="px-4 py-3 text-start font-semibold">
            {name}
          </th>
          <th scope="col" className="py-3 ps-4 text-start font-semibold">
            {SITE.name}
          </th>
        </tr>
      </thead>
      <tbody className="block border-t-2 border-foreground lg:table-row-group lg:border-t-0">
        {topics.map((topic) => (
          <tr key={topic} className={row}>
            <th scope="row" className={`${cell} heading text-start text-xl`}>
              {t(`topics.${topic}`)}
            </th>
            <td className={cell}>
              <CellLabel>{name}</CellLabel>
              <Fact id={id} topic={topic} />
            </td>
            <td className={cell}>
              <CellLabel>{SITE.name}</CellLabel>
              <p>{t(`comeby.${topic}`, OURS)}</p>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** When each app is the better choice: theirs first. */
export function PickLists({ id }: { id: ComparisonId }) {
  const t = useTranslations("compare");
  const text = useAppText();
  const { name, pickThem, pickUs } = COMPARISONS[id];
  const lists = [
    {
      title: t("pickThemTitle", { name }),
      reasons: pickThem.map((topic) => text(id, `pickThem.${topic}`)),
    },
    {
      title: t("pickUsTitle"),
      reasons: [...pickUs.map((topic) => text(id, `pickUs.${topic}`)), t("pickUsCode")],
    },
  ];
  return (
    <div className="grid gap-x-14 gap-y-14 lg:grid-cols-2">
      {lists.map((list) => (
        <div key={list.title}>
          <h2 className="heading text-title">{list.title}</h2>
          <ul className="mt-8 border-t">
            {list.reasons.map((reason) => (
              <li key={reason} className="border-b py-5 text-xl leading-snug">
                {reason}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** The price of the same party in each app: the landing page's short version. */
export function CostList() {
  const t = useTranslations("compare");
  const text = useAppText();
  return (
    <dl className="border-t">
      {COMPARISON_IDS.map((id) => (
        <div
          key={id}
          className="grid gap-x-10 gap-y-1 border-b py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] md:items-baseline md:py-7"
        >
          <dt className="font-semibold text-xl">{COMPARISONS[id].name}</dt>
          <dd className="heading row-start-2 text-title md:col-start-3 md:row-start-1 md:text-end">
            {text(id, "price")}
          </dd>
          <dd className="max-w-xl text-lg text-muted-foreground">{text(id, "teaser")}</dd>
        </div>
      ))}
      <div className="grid gap-x-10 gap-y-1 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] md:items-baseline md:py-7">
        <dt className="font-semibold text-brand-700 text-xl">{SITE.name}</dt>
        <dd className="heading row-start-2 text-brand-700 text-title md:col-start-3 md:row-start-1 md:text-end">
          $0
        </dd>
        <dd className="max-w-xl text-lg text-muted-foreground">{t("comeby.teaser", OURS)}</dd>
      </div>
    </dl>
  );
}

/** What somebody would miss, said before they sign up. */
export function MissingList() {
  const t = useTranslations("compare");
  return (
    <ul className="border-t">
      {COMEBY_MISSING.map((key) => (
        <li key={key} className="border-b py-5 text-xl leading-snug">
          {t(`missing.${key}`, OURS)}
        </li>
      ))}
    </ul>
  );
}

/** When the facts were read, how to report a wrong one, and whose names these are. */
export function FinePrint({ ids }: { ids?: readonly ComparisonId[] }) {
  const t = useTranslations("compare");
  const date = useCheckedDate(ids);
  return (
    <div className="flex max-w-2xl flex-col gap-3 text-muted-foreground">
      <p>{t("checked", { date })}</p>
      <p>
        {t.rich("correction", {
          email: SITE.contactEmail,
          link: (chunks) => (
            <a
              href={`mailto:${SITE.contactEmail}`}
              className="font-medium text-brand-700 underline underline-offset-4"
            >
              {chunks}
            </a>
          ),
        })}
      </p>
      <p>{t("owners")}</p>
    </div>
  );
}
