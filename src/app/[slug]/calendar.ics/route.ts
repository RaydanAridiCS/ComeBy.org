import { NextResponse } from "next/server";
import { getPublicEvent } from "@/features/events/queries";
import { isHidden } from "@/features/events/state";
import { eventCalendarFile } from "@/lib/calendar";
import { eventUrl } from "@/lib/share";

/** The event as an .ics file, for Apple Calendar, Outlook and others. */
export async function GET(_request: Request, context: RouteContext<"/[slug]/calendar.ics">) {
  const { slug } = await context.params;
  const event = await getPublicEvent(slug.toLowerCase());
  if (!event || isHidden(event)) return new NextResponse("Not found", { status: 404 });

  const file = eventCalendarFile(event, eventUrl(event.slug));
  return new NextResponse(file.content, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
    },
  });
}
