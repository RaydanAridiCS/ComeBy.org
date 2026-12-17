"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { toast } from "sonner";
import { ConfirmDialog, outcomeOf } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { promoteGuestAction } from "@/features/events/actions";
import { LIST_ITEM } from "@/lib/motion";
import type { DashboardData, DashboardResponse } from "../dto";
import { useRemoveResponse } from "../use-remove-response";
import { focusNeighbour, RemoveResponseButton, ResponseRow } from "./response-row";

/** Gives one waiting guest a spot now. Asks first, because it emails them. */
function LetInButton({
  guest,
  data,
  returnFocusTo,
}: {
  guest: DashboardResponse;
  data: DashboardData;
  returnFocusTo: () => HTMLElement | null;
}) {
  const t = useTranslations("eventDashboard");
  const queryClient = useQueryClient();
  const letIn = useRef(false);
  const limit = data.event.guestLimit;
  const over = limit === null ? 0 : data.stats.guests + 1 + guest.plusOnes - limit;
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="sm" aria-label={t("letInGuest", { name: guest.name })}>
          <Check aria-hidden="true" />
          {t("letIn")}
        </Button>
      }
      title={t("letInTitle", { name: guest.name })}
      description={[
        t("letInBody", { name: guest.name, email: guest.email ? "yes" : "no" }),
        ...(limit !== null && over > 0 ? [t("letInOver", { count: over, max: limit })] : []),
      ].join(" ")}
      confirmLabel={t("letIn")}
      returnFocusTo={() => (letIn.current ? returnFocusTo() : null)}
      onConfirm={async () => {
        const outcome = outcomeOf(await promoteGuestAction(data.event.id, guest.id));
        if (outcome.ok) {
          letIn.current = true;
          toast.success(t("letInDone", { name: guest.name }));
          void queryClient.invalidateQueries({ queryKey: ["event-dashboard", data.event.id] });
        }
        return outcome;
      }}
    />
  );
}

/**
 * Guests waiting for a spot, in the order they get one. Only there when someone is waiting.
 * Their rows are the ones of the responses list, with their place instead of an initial.
 */
export function WaitlistCard({ data }: { data: DashboardData }) {
  const t = useTranslations("eventDashboard");
  const remove = useRemoveResponse(data.event.id);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const waiting = data.responses
    .filter((response) => response.waitlistPlace !== null)
    .sort((a, b) => (a.waitlistPlace ?? 0) - (b.waitlistPlace ?? 0));
  if (waiting.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-3xl border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 ref={headingRef} id={headingId} tabIndex={-1} className="heading text-xl outline-none">
          {t("waitlistTitle")}
          <span className="ms-2 font-sans font-medium text-base text-muted-foreground tabular-nums">
            {waiting.length}
          </span>
        </h2>
        <p className="text-muted-foreground text-sm">
          {data.event.canFillSpots ? t("waitlistBody") : t("waitlistBodyOver")}
        </p>
      </div>
      <ol className="-my-1 flex flex-col divide-y">
        <AnimatePresence initial={false}>
          {waiting.map((guest) => {
            const focusNext = focusNeighbour(waiting, guest.id, () => headingRef.current);
            return (
              <m.li key={guest.id} layout="position" {...LIST_ITEM} className="py-3">
                <ResponseRow
                  response={guest}
                  actions={
                    <>
                      {data.event.canFillSpots ? (
                        <LetInButton guest={guest} data={data} returnFocusTo={focusNext} />
                      ) : null}
                      <RemoveResponseButton
                        response={guest}
                        onRemove={() => void remove(guest.id)}
                        returnFocusTo={focusNext}
                      />
                    </>
                  }
                />
              </m.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </section>
  );
}
