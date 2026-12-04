import type { NextRequest } from "next/server";
import { notificationState } from "@/lib/data";
import { getCurrentUser } from "@/lib/session";

export const maxDuration = 60;

const POLL_MS = 4000;
const HEARTBEAT_MS = 20000;
// Close before maxDuration; EventSource reconnects and resumes from the last event id.
const STREAM_MS = 50000;

/** Server-Sent Events stream of the signed-in trainer's notification count and new notifications. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const resume = request.headers.get("last-event-id") ?? request.nextUrl.searchParams.get("after") ?? "";
  let after = /^\d{1,15}$/.test(resume) ? Number(resume) : Number.MAX_SAFE_INTEGER;
  let lastUnread = -1;
  const encoder = new TextEncoder();
  const signal = request.signal;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => controller.enqueue(encoder.encode(chunk));
      const sleep = (ms: number) =>
        new Promise<void>((resolve) => {
          const t = setTimeout(resolve, ms);
          signal.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
        });
      send("retry: 3000\n\n");
      const started = Date.now();
      let lastWrite = Date.now();
      try {
        while (!signal.aborted && Date.now() - started < STREAM_MS) {
          const state = await notificationState(user.id, after);
          // First connection without a cursor: start from the newest notification, don't replay history.
          if (after === Number.MAX_SAFE_INTEGER) state.fresh = [];
          if (state.fresh.length > 0 || state.unread !== lastUnread || after > state.latestId) {
            after = state.latestId;
            lastUnread = state.unread;
            send(`id: ${state.latestId}\ndata: ${JSON.stringify(state)}\n\n`);
            lastWrite = Date.now();
          } else if (Date.now() - lastWrite > HEARTBEAT_MS) {
            send(": keep-alive\n\n");
            lastWrite = Date.now();
          }
          await sleep(POLL_MS);
        }
      } catch (err) {
        if (!signal.aborted) console.error("Notification stream failed", err);
      } finally {
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
