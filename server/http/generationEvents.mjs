import { pollStream } from "./transport.mjs";

export function streamGenerationEvents(request, response, url, events, signal) {
  const requested = request.headers["last-event-id"] ?? url.searchParams.get("after");
  const initial = events.current();
  const after = typeof requested === "string" && /^\d{1,15}$/.test(requested) ? Number(requested) : initial;
  let cursor = after <= initial ? after : initial;
  let last = Date.now();
  response.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no",
  });
  response.write(`event: ready\nid: ${cursor}\ndata: {}\n\n`);

  function emit() {
    if (response.writableLength > 65_536) { response.end(); return; }
    for (const event of events.after(cursor)) {
      response.write(`id: ${event.id}\nevent: generation\ndata: ${JSON.stringify(event)}\n\n`);
      cursor = event.id;
      last = Date.now();
    }
    if (Date.now() - last > 12_000) {
      response.write(": keepalive\n\n");
      last = Date.now();
    }
  }

  pollStream(response, signal, emit, 300);
}
