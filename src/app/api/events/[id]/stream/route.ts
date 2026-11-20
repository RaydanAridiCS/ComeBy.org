import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/server/auth/auth";
import { isAppError } from "@/server/errors";
import { subscribeToEventChanges } from "@/server/realtime/event-changes";
import { eventService } from "@/server/services";

/*
 * Server-sent events for one event's dashboard (ADR 0020). It sends a "change" signal and
 * nothing else: the page then refetches `/api/events/[id]/live`, which does the authorising
 * and carries the data. Each stream closes after STREAM_LIFETIME_MS; the browser reconnects
 * and the session and ownership are checked again, so a revoked session loses its stream
 * within that time.
 */

const STREAM_LIFETIME_MS = 4 * 60 * 1000;
const HEARTBEAT_MS = 20_000;
/** Signals closer together than this are sent as one. */
const COALESCE_MS = 250;
/** Open streams one host may have at once (several tabs and devices). */
const MAX_STREAMS_PER_USER = 6;
/** How long the browser waits before reconnecting after the stream ends. */
const RECONNECT_MS = 3000;

const openStreams = new Map<string, number>();

export async function GET(request: Request, context: RouteContext<"/api/events/[id]/stream">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  try {
    await eventService.getOwned(session.user.id, id);
  } catch (error) {
    if (isAppError(error)) {
      const status = error.code === "forbidden" ? 403 : 404;
      return NextResponse.json({ error: error.code }, { status });
    }
    throw error;
  }

  const userId = session.user.id;
  if ((openStreams.get(userId) ?? 0) >= MAX_STREAMS_PER_USER) {
    return NextResponse.json({ error: "too_many_streams" }, { status: 429 });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let pending: ReturnType<typeof setTimeout> | null = null;
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };

      // If this throws (no database listener), the stream fails and the page falls back to polling.
      const unsubscribe = await subscribeToEventChanges(id, () => {
        pending ??= setTimeout(() => {
          pending = null;
          send("event: change\ndata: {}\n\n");
        }, COALESCE_MS);
      });
      openStreams.set(userId, (openStreams.get(userId) ?? 0) + 1);
      const heartbeat = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      const lifetime = setTimeout(() => cleanup(), STREAM_LIFETIME_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(heartbeat);
        clearTimeout(lifetime);
        if (pending) clearTimeout(pending);
        const left = (openStreams.get(userId) ?? 1) - 1;
        if (left > 0) openStreams.set(userId, left);
        else openStreams.delete(userId);
        try {
          controller.close();
        } catch {
          // Already closed by the client going away.
        }
      };
      request.signal.addEventListener("abort", () => cleanup(), { once: true });
      if (request.signal.aborted) return cleanup();

      // Padding first: some browsers and proxies hold back the first kilobyte or two.
      send(`: ${" ".repeat(2048)}\n\n`);
      send(`retry: ${RECONNECT_MS}\nevent: ready\ndata: {}\n\n`);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform: no compression layer may hold the stream back to compress it.
      "Cache-Control": "private, no-store, no-transform",
      // Asks proxies that honour it (nginx and others) not to buffer the stream.
      "X-Accel-Buffering": "no",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
