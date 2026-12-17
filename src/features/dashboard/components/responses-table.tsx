"use client";

import { useQueryClient } from "@tanstack/react-query";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { ArrowDownUp, Download, MessageCircle, Phone, Search, Trash2, Users } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useRovingRadio } from "@/components/forms/use-roving-radio";
import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui/badge";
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
import { removeRsvpAction } from "@/features/events/actions";
import { LIST_ITEM, SPRING_LAYOUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { DashboardData, DashboardResponse } from "../dto";
import { type ResponseSort, useResponseFilters } from "../stores/response-filters";

type StatusFilter = "all" | DashboardResponse["status"];

const STATUS_BADGE: Record<DashboardResponse["status"], "success" | "warning" | "secondary"> = {
  going: "success",
  maybe: "warning",
  not_going: "secondary",
};

const AVATAR_TONES = [
  "bg-brand-100 text-brand-900",
  "bg-danger-soft text-danger-ink",
  "bg-success-soft text-success-ink",
  "bg-warning-soft text-warning-ink",
  "bg-secondary text-secondary-foreground",
];

function avatarTone(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? "bg-muted text-foreground";
}

function PhoneLinks({ phone, name }: { phone: string; name: string }) {
  const t = useTranslations("eventDashboard");
  const parsed = parsePhoneNumberFromString(phone);
  const display = parsed?.formatInternational() ?? phone;
  const digits = (parsed?.number ?? phone).replace(/[^\d]/g, "");
  return (
    // Compact chips in a dense row; hit-area makes each a 44 px target without looking heavier.
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-3">
      <a
        href={`tel:${parsed?.number ?? phone}`}
        className="relative hit-area inline-flex h-8 items-center gap-1.5 rounded-full bg-muted px-3 font-medium text-sm transition-colors hover:bg-brand-50 hover:text-brand-800"
      >
        <Phone className="size-3.5" aria-hidden="true" />
        {display}
      </a>
      <a
        href={`https://wa.me/${digits}`}
        target="_blank"
        rel="noopener noreferrer"
        className="relative hit-area inline-flex size-8 items-center justify-center rounded-full bg-success-soft text-success-ink transition-colors hover:bg-success/30"
        aria-label={t("whatsappGuest", { name })}
      >
        <MessageCircle className="size-4" aria-hidden="true" />
      </a>
    </span>
  );
}

/** The dashboard data without one response: the row, its counts and its slot in the limit. */
function withoutResponse(data: DashboardData, id: string): DashboardData {
  const removed = data.responses.find((response) => response.id === id);
  if (!removed) return data;
  const { stats } = data;
  return {
    ...data,
    responses: data.responses.filter((response) => response.id !== id),
    stats: {
      going: stats.going - (removed.status === "going" ? 1 : 0),
      maybe: stats.maybe - (removed.status === "maybe" ? 1 : 0),
      notGoing: stats.notGoing - (removed.status === "not_going" ? 1 : 0),
      total: stats.total - 1,
      guests: stats.guests - (removed.status === "going" ? 1 + removed.plusOnes : 0),
    },
    capacity: { ...data.capacity, used: data.capacity.used - 1 },
  };
}

function RemoveButton({
  response,
  onRemove,
  returnFocusTo,
}: {
  response: DashboardResponse;
  onRemove: () => void;
  returnFocusTo: () => HTMLElement | null;
}) {
  const t = useTranslations();
  // Only a removed row hands focus on; cancelling goes back to this button, as usual.
  const removed = useRef(false);
  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-danger"
          aria-label={t("eventDashboard.removeResponseOf", { name: response.name })}
          data-remove-response={response.id}
        >
          <Trash2 />
        </Button>
      }
      variant="destructive"
      title={t("eventDashboard.removeConfirmTitle", { name: response.name })}
      description={t("eventDashboard.removeConfirmBody")}
      confirmLabel={t("eventDashboard.removeResponse")}
      returnFocusTo={() => (removed.current ? returnFocusTo() : null)}
      // The row goes at once; the server catches up behind it (and puts it back on failure).
      onConfirm={async () => {
        removed.current = true;
        onRemove();
        return { ok: true };
      }}
    />
  );
}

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

/** "Any food allergies? Vegan", "Table: 4": no colon after a label that ends in punctuation. */
function answerLabel(label: string): string {
  const trimmed = label.trim();
  return /[?:!.]$/.test(trimmed) ? trimmed : `${trimmed}:`;
}

/**
 * One response (the layout is `.response-row` in globals.css). On a phone the name line, then
 * the phone, the details and the time at full width; from `lg` a single line, like a table
 * row. A long message shows three lines on a phone and one on a wide screen, with "Read more".
 */
function ResponseRow({ response, remove }: { response: DashboardResponse; remove: ReactNode }) {
  const t = useTranslations();
  const detailsRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const hasDetails = Boolean(response.message) || response.answers.length > 0;

  useLayoutEffect(() => {
    const details = detailsRef.current;
    if (!details || expanded) return;
    const measure = () => {
      const cut = (element: Element | null) =>
        element !== null &&
        (element.scrollHeight > element.clientHeight + 1 ||
          element.scrollWidth > element.clientWidth + 1);
      setOverflows(
        cut(details.querySelector("[data-clamp]")) || cut(details.querySelector("[data-line]")),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(details);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <div className="response-row">
      <span
        className={cn(
          "flex size-8 items-center justify-center rounded-full font-bold text-sm [grid-area:avatar]",
          avatarTone(response.name),
        )}
        aria-hidden="true"
      >
        {response.name.trim().charAt(0).toUpperCase()}
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 [grid-area:name]">
        <span className="break-words font-semibold">{response.name}</span>
        <Badge variant={STATUS_BADGE[response.status]}>{t(`status.${response.status}`)}</Badge>
        {response.plusOnes > 0 ? (
          <Badge variant="brand">
            {t("eventDashboard.plusOnes", { count: response.plusOnes })}
          </Badge>
        ) : null}
      </div>
      {response.phone ? (
        <div className="mt-2 [grid-area:phone] sm:mt-0">
          <PhoneLinks phone={response.phone} name={response.name} />
        </div>
      ) : null}
      {hasDetails ? (
        <div
          ref={detailsRef}
          className={cn(
            "mt-2 flex min-w-0 flex-col items-start gap-1.5 [grid-area:details]",
            !expanded && "lg:mt-0 lg:flex-row lg:items-center lg:gap-3",
          )}
        >
          <div
            data-line
            className={cn(
              "flex min-w-0 max-w-full flex-col items-start gap-1.5",
              !expanded && "lg:flex-row lg:items-center lg:gap-3 lg:overflow-hidden",
            )}
          >
            {response.message ? (
              // The padding sits outside the clamped text, so no fourth line peeks out.
              <p className="max-w-full rounded-2xl rounded-ss-sm bg-muted px-3 py-1.5 text-sm lg:min-w-24 lg:shrink">
                <span
                  data-clamp
                  className={cn(
                    "block whitespace-pre-line break-words",
                    !expanded && "line-clamp-3 lg:line-clamp-1",
                  )}
                >
                  “{response.message}”
                </span>
              </p>
            ) : null}
            {response.answers.length > 0 ? (
              <dl
                className={cn(
                  "flex flex-wrap gap-x-4 gap-y-1 text-sm",
                  !expanded &&
                    "lg:min-w-0 lg:shrink lg:flex-nowrap lg:overflow-hidden lg:whitespace-nowrap",
                )}
              >
                {response.answers.map((answer) => (
                  <div key={answer.label}>
                    <dt className="inline text-muted-foreground">{answerLabel(answer.label)}</dt>{" "}
                    <dd className="inline break-words font-medium">{answer.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          {overflows || expanded ? (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="relative hit-area shrink-0 rounded font-medium text-brand-700 text-xs press hover:underline"
              aria-expanded={expanded}
            >
              {expanded ? t("eventDashboard.readLess") : t("eventDashboard.readMore")}
            </button>
          ) : null}
        </div>
      ) : null}
      {/* Both times on a phone; on a wide screen only the latest, to fit the column. */}
      <p className="mt-2 text-muted-foreground text-xs [grid-area:time] lg:hidden">
        <LocalTime iso={response.createdAt} />
        {response.changed ? (
          <>
            {" · "}
            {t("eventDashboard.changedAt")} <LocalTime iso={response.updatedAt} />
          </>
        ) : null}
      </p>
      <p className="hidden text-end text-muted-foreground text-xs [grid-area:time] lg:block">
        {response.changed ? `${t("eventDashboard.changedAt")} ` : null}
        <LocalTime iso={response.changed ? response.updatedAt : response.createdAt} />
      </p>
      <div className="[grid-area:remove]">{remove}</div>
    </div>
  );
}

export function ResponsesTable({ data }: { data: DashboardData }) {
  const t = useTranslations();
  const { search, status, sort, setSearch, setStatus, setSort } = useResponseFilters();
  const queryClient = useQueryClient();
  const queryKey = ["event-dashboard", data.event.id];
  const headingRef = useRef<HTMLHeadingElement>(null);

  async function remove(id: string) {
    // A poll already on its way would bring the row back: stop it first.
    await queryClient.cancelQueries({ queryKey });
    const before = queryClient.getQueryData<DashboardData>(queryKey);
    queryClient.setQueryData<DashboardData>(queryKey, (current) =>
      current ? withoutResponse(current, id) : current,
    );
    let message: string | null = null;
    try {
      const result = await removeRsvpAction(data.event.id, id);
      if (!result.ok) message = result.error.message;
    } catch {
      message = t("common.networkError");
    }
    if (message === null) {
      toast.success(t("eventDashboard.removed"));
      return;
    }
    if (before) queryClient.setQueryData(queryKey, before);
    void queryClient.invalidateQueries({ queryKey });
    toast.error(message);
  }

  /** After a row is removed, focus goes to the next row's remove button, else the previous one, else the heading. */
  function focusAfter(id: string): () => HTMLElement | null {
    const index = visible.findIndex((response) => response.id === id);
    const neighbour = visible[index + 1] ?? visible[index - 1];
    return () =>
      (neighbour
        ? document.querySelector<HTMLElement>(`[data-remove-response="${neighbour.id}"]`)
        : null) ?? headingRef.current;
  }

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = data.responses.filter((response) => {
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
  }, [data.responses, search, status, sort]);

  const filters: { value: StatusFilter; label: string; count: number }[] = [
    { value: "all", label: t("eventDashboard.filterAll"), count: data.responses.length },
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
            {data.responses.length}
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
                      remove={
                        <RemoveButton
                          response={response}
                          onRemove={() => void remove(response.id)}
                          returnFocusTo={focusAfter(response.id)}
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
