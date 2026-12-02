export const appContentPolicy = "frame-ancestors 'none'; frame-src 'none'";

export function sendJson(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(data));
  return true;
}

export function beginStream(response) {
  response.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
  response.flushHeaders();
  return (event) => {
    if (!response.destroyed && !response.writableEnded) response.write(JSON.stringify(event) + "\n");
  };
}

export function responseSignal(response, ...signals) {
  const disconnect = new AbortController();
  response.once("close", () => disconnect.abort());
  if (response.destroyed) disconnect.abort();
  return AbortSignal.any([disconnect.signal, ...signals]);
}

export function pollStream(response, signal, tick, interval) {
  if (signal.aborted) { response.end(); return; }
  const timer = setInterval(tick, interval);
  const end = () => { clearInterval(timer); response.end(); };
  signal.addEventListener("abort", end, { once: true });
  response.once("close", () => {
    clearInterval(timer);
    signal.removeEventListener("abort", end);
  });
  tick();
}

export class InputError extends Error {}

export async function readBody(request, limit = 12_000) {
  let body = "";
  for await (const chunk of request.setEncoding("utf8")) {
    body += chunk;
    if (body.length > limit) throw new InputError("This request is too large.");
  }
  let parsed;
  try { parsed = JSON.parse(body); }
  catch { throw new InputError("This request could not be read."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InputError("Expected a JSON object.");
  }
  return parsed;
}
