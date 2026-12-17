"use client";

import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { MessageCircle, Phone, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DashboardResponse } from "../dto";

const STATUS_BADGE: Record<DashboardResponse["status"], "success" | "warning" | "secondary"> = {
  going: "success",
  maybe: "warning",
  not_going: "secondary",
  waitlisted: "secondary",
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

/**
 * Where focus goes once a row is gone: the next row's remove button, else the previous one's,
 * else `fallback` (the list's heading).
 */
export function focusNeighbour(
  list: DashboardResponse[],
  id: string,
  fallback: () => HTMLElement | null,
): () => HTMLElement | null {
  const index = list.findIndex((response) => response.id === id);
  const neighbour = list[index + 1] ?? list[index - 1];
  return () =>
    (neighbour
      ? document.querySelector<HTMLElement>(`[data-remove-response="${neighbour.id}"]`)
      : null) ?? fallback();
}

export function RemoveResponseButton({
  response,
  onRemove,
  returnFocusTo,
  fillsSpot = false,
}: {
  response: DashboardResponse;
  onRemove: () => void;
  returnFocusTo: () => HTMLElement | null;
  /** Someone is waiting for the spot this frees. */
  fillsSpot?: boolean;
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
      description={[
        t("eventDashboard.removeConfirmBody"),
        ...(fillsSpot ? [t("eventDashboard.removeConfirmFillsSpot")] : []),
      ].join(" ")}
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

const avatarClass = "flex size-8 items-center justify-center rounded-full [grid-area:avatar]";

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
export function ResponseRow({
  response,
  actions,
}: {
  response: DashboardResponse;
  /** The buttons at the end of the name line. */
  actions: ReactNode;
}) {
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
      {response.waitlistPlace === null ? (
        <span
          className={cn(avatarClass, "font-bold text-sm", avatarTone(response.name))}
          aria-hidden="true"
        >
          {response.name.trim().charAt(0).toUpperCase()}
        </span>
      ) : (
        <span
          className={cn(avatarClass, "heading bg-primary text-primary-foreground tabular-nums")}
        >
          <span aria-hidden="true">{response.waitlistPlace}</span>
          <span className="sr-only">
            {t("eventDashboard.waitlistPlace", { place: response.waitlistPlace })}
          </span>
        </span>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 [grid-area:name]">
        <span className="break-words font-semibold">{response.name}</span>
        {response.waitlistPlace === null ? (
          <Badge variant={STATUS_BADGE[response.status]}>{t(`status.${response.status}`)}</Badge>
        ) : null}
        {response.plusOnes > 0 ? (
          <Badge variant="brand">
            {t("eventDashboard.plusOnes", { count: response.plusOnes })}
          </Badge>
        ) : null}
        {/* They won't hear about a spot by themselves, so the host should know. */}
        {response.waitlistPlace !== null && !response.email ? (
          <Badge variant="outline">{t("eventDashboard.waitlistNoEmail")}</Badge>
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
      <div className="flex items-center gap-1 [grid-area:actions]">{actions}</div>
    </div>
  );
}
