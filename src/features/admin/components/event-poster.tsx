import { InviteCard } from "@/features/rsvp/components/invite-card";
import { formatDateParts, formatEventDay, formatEventTime, formatTimeZoneLabel } from "@/lib/dates";
import { fileUrl } from "@/server/adapters/storage";
import type { EventRecord } from "@/server/repositories/types";
import { themeStyle } from "@/themes";
import { ThemeBackdrop } from "@/themes/decorations";

/** The invite as guests see it, without the parts that answer. Also works while it is hidden. */
export function EventPoster({ event }: { event: EventRecord }) {
  const { startsAt, endsAt, timezone } = event;
  return (
    <div
      className="invite-page relative isolate overflow-hidden rounded-3xl border"
      style={themeStyle(event.theme)}
    >
      <ThemeBackdrop theme={event.theme} />
      <div className="relative p-3 sm:p-4">
        <InviteCard
          titleAs="p"
          theme={event.theme}
          title={event.title}
          hostName={event.hostName}
          coverUrl={event.coverImageKey ? fileUrl(event.coverImageKey) : null}
          heroDate={formatDateParts(startsAt, timezone)}
          dayLabel={formatEventDay(startsAt, timezone)}
          timeLabel={`${formatEventTime(startsAt, timezone)}${
            endsAt ? ` – ${formatEventTime(endsAt, timezone)}` : ""
          }`}
          zoneLabel={formatTimeZoneLabel(startsAt, timezone)}
          locationType={event.locationType}
          locationName={event.locationName}
          locationAddress={event.locationAddress}
          mapsHref={null}
          onlineHref={null}
          description={event.description || null}
          cancelled={event.status === "cancelled"}
          answersOpen={false}
        />
      </div>
    </div>
  );
}
