"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { removeRsvpAction } from "@/features/events/actions";
import type { DashboardData } from "./dto";

/** The dashboard data without one response: the row, its counts and its slot in the limit. */
function withoutResponse(data: DashboardData, id: string): DashboardData {
  const removed = data.responses.find((response) => response.id === id);
  if (!removed) return data;
  const { stats } = data;
  return {
    ...data,
    responses: data.responses
      .filter((response) => response.id !== id)
      // Everyone behind a guest who leaves the waitlist moves one place up.
      .map((response) =>
        removed.waitlistPlace !== null &&
        response.waitlistPlace !== null &&
        response.waitlistPlace > removed.waitlistPlace
          ? { ...response, waitlistPlace: response.waitlistPlace - 1 }
          : response,
      ),
    stats: {
      going: stats.going - (removed.status === "going" ? 1 : 0),
      maybe: stats.maybe - (removed.status === "maybe" ? 1 : 0),
      notGoing: stats.notGoing - (removed.status === "not_going" ? 1 : 0),
      waitlisted: stats.waitlisted - (removed.status === "waitlisted" ? 1 : 0),
      total: stats.total - 1,
      guests: stats.guests - (removed.status === "going" ? 1 + removed.plusOnes : 0),
    },
    capacity: { ...data.capacity, used: data.capacity.used - 1 },
  };
}

/** Removes a response at once, and puts it back if the server says no. */
export function useRemoveResponse(eventId: string) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const queryKey = ["event-dashboard", eventId];

  return async function remove(id: string) {
    // A poll already on its way would bring the row back: stop it first.
    await queryClient.cancelQueries({ queryKey });
    const before = queryClient.getQueryData<DashboardData>(queryKey);
    queryClient.setQueryData<DashboardData>(queryKey, (current) =>
      current ? withoutResponse(current, id) : current,
    );
    let message: string | null = null;
    try {
      const result = await removeRsvpAction(eventId, id);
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
  };
}
