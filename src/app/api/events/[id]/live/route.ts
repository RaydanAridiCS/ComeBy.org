import { NextResponse } from "next/server";
import { z } from "zod";
import { toDashboardData } from "@/features/dashboard/dto";
import { getCurrentUser } from "@/server/auth/session";
import { isAppError } from "@/server/errors";
import { rsvpService } from "@/server/services";

/** Fresh dashboard data for the host, polled every few seconds by the dashboard page. */
export async function GET(_request: Request, context: RouteContext<"/api/events/[id]/live">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  try {
    const data = await rsvpService.dashboardData(user.id, id);
    return NextResponse.json(toDashboardData(data, new Date()), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (isAppError(error)) {
      const status = error.code === "forbidden" ? 403 : 404;
      return NextResponse.json({ error: error.code }, { status });
    }
    throw error;
  }
}
