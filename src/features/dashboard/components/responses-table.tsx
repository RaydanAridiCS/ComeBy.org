"use client";

import { ArrowDownUp, Download, Search, Users } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import { useMemo, useRef } from "react";
import { useRovingRadio } from "@/components/forms/use-roving-radio";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { LIST_ITEM, SPRING_LAYOUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { DashboardData } from "../dto";
import {
  type ResponseSort,
  type StatusFilter,
  useResponseFilters,
} from "../stores/response-filters";
import { useRemoveResponse } from "../use-remove-response";
import { focusNeighbour, RemoveResponseButton, ResponseRow } from "./response-row";

const SORTS: ResponseSort[] = ["newest", "oldest", "name"];
const SORT_KEYS = {
  newest: "sortNewest",
  oldest: "sortOldest",
  name: "sortName",
} as const satisfies Record<ResponseSort, string>;

/** The order of the list: an icon on a phone, where the search box needs the width. */
function SortMenu({
  sort,
  onChange,
}: {
  sort: ResponseSort;
  onChange: (sort: ResponseSort) => void;
}) {
  const t = useTranslations("eventDashboard");
  const current = t(SORT_KEYS[sort]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="w-11 shrink-0 px-0 sm:w-auto sm:px-3"
          aria-label={t("sortBy", { order: current })}
        >
          <ArrowDownUp />
          <span className="hidden sm:inline">{current}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        <DropdownMenuLabel>{t("sortLabel")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={sort}
          onValueChange={(value) => onChange(value as ResponseSort)}
        >
          {SORTS.map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {t(SORT_KEYS[value])}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ResponsesTable({ data }: { data: DashboardData }) {
  const t = useTranslations();
  const { search, status, sort, setSearch, setStatus, setSort } = useResponseFilters();
  const remove = useRemoveResponse(data.event.id);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Guests on the waitlist have a list of their own (WaitlistCard).
  const answered = useMemo(
    () => data.responses.filter((response) => response.status !== "waitlisted"),
    [data.responses],
  );
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = answered.filter((response) => {
      if (status !== "all" && response.status !== status) return false;
      if (!query) return true;
      return [response.name, response.phone, response.message, response.email]
        .filter(Boolean)
        .some((value) => value?.toLowerCase().includes(query));
    });
    return filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      return sort === "oldest" ? diff : -diff;
    });
  }, [answered, search, status, sort]);

  const filters: { value: StatusFilter; label: string; count: number }[] = [
    { value: "all", label: t("eventDashboard.filterAll"), count: answered.length },
    { value: "going", label: t("status.going"), count: data.stats.going },
    { value: "maybe", label: t("status.maybe"), count: data.stats.maybe },
    { value: "not_going", label: t("status.not_going"), count: data.stats.notGoing },
  ];
  const filterRadio = useRovingRadio<StatusFilter>(
    filters.map((filter) => filter.value),
    status,
    setStatus,
  );

  return (
    <section className="flex flex-col gap-4 rounded-3xl border bg-card p-4 sm:gap-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} className="heading text-xl outline-none">
          {t("eventDashboard.responsesTitle")}
          <span className="ms-2 font-sans font-medium text-base text-muted-foreground tabular-nums">
            {answered.length}
          </span>
        </h2>
        {data.responses.length > 0 ? (
          <Button asChild variant="outline" size="sm">
            <a href={`/api/events/${data.event.id}/export`} download>
              <Download />
              {t("eventDashboard.exportCsv")}
            </a>
          </Button>
        ) : (
          // Nothing to export yet; shown so the host knows where it will be.
          <Button variant="outline" size="sm" disabled>
            <Download />
            {t("eventDashboard.exportCsv")}
          </Button>
        )}
      </div>

      {data.responses.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>{t("eventDashboard.noResponsesTitle")}</EmptyTitle>
            <EmptyDescription>{t("eventDashboard.noResponsesBody")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : answered.length === 0 ? (
        <p className="text-muted-foreground">{t("eventDashboard.everyoneWaiting")}</p>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <InputGroup className="flex-1">
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("eventDashboard.searchPlaceholder")}
                  aria-label={t("eventDashboard.searchPlaceholder")}
                />
              </InputGroup>
              <SortMenu sort={sort} onChange={setSort} />
            </div>
            <div
              role="radiogroup"
              aria-label={t("eventDashboard.responsesTitle")}
              // Four equal parts on a phone, so "Can't go" never drops to a second row.
              className="grid grid-cols-4 gap-1 rounded-xl bg-muted p-1 ring-1 ring-border/60 ring-inset sm:inline-flex sm:self-start"
            >
              {filters.map((filter, index) => {
                const selected = status === filter.value;
                return (
                  // biome-ignore lint/a11y/useSemanticElements: segmented control styled as buttons
                  <button
                    key={filter.value}
                    ref={(element) => {
                      filterRadio.refs.current[index] = element;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={filterRadio.tabIndex(filter.value, index)}
                    onClick={() => setStatus(filter.value)}
                    onKeyDown={(event) => filterRadio.onKeyDown(event, index)}
                    className={cn(
                      "relative isolate hit-area flex h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1 font-semibold text-[0.8125rem] outline-none press focus-visible:ring-3 focus-visible:ring-ring/40 sm:gap-1.5 sm:px-3 sm:text-sm",
                      selected ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {selected ? (
                      <m.span
                        layoutId={`response-filter-${data.event.id}`}
                        transition={SPRING_LAYOUT}
                        className="absolute inset-0 -z-10 rounded-lg bg-card"
                      />
                    ) : null}
                    {filter.label}
                    <span className="font-medium text-muted-foreground text-xs tabular-nums">
                      {filter.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="rounded-2xl border border-dashed py-8 text-center text-muted-foreground">
              {t("eventDashboard.noMatches")}
            </p>
          ) : (
            <ul className="-my-1 flex flex-col divide-y">
              <AnimatePresence initial={false}>
                {visible.map((response) => (
                  <m.li key={response.id} layout="position" {...LIST_ITEM} className="py-3">
                    <ResponseRow
                      response={response}
                      actions={
                        <RemoveResponseButton
                          response={response}
                          onRemove={() => void remove(response.id)}
                          returnFocusTo={focusNeighbour(
                            visible,
                            response.id,
                            () => headingRef.current,
                          )}
                          fillsSpot={
                            response.status === "going" &&
                            data.stats.waitlisted > 0 &&
                            data.event.canFillSpots
                          }
                        />
                      }
                    />
                  </m.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </>
      )}
    </section>
  );
}
