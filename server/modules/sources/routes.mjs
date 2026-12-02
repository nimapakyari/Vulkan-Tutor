import { sendJson } from "../../http/transport.mjs";

const escapeHTML = (text) => text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

export function sourceRoutes({ request, response, url, store }) {
  const match = url.pathname.match(/^\/api\/course\/([^/]+)\/sources\/([^/]+)$/);
  if (!match || request.method !== "GET") return false;
  return handle();

  async function handle() {
    const course = store.course(decodeURIComponent(match[1]));
    if (!course) return sendJson(response, 404, { error: "Open an available course." });
    const id = decodeURIComponent(match[2]);
    const page = Number(url.searchParams.get("page") ?? 1);
    const part = Number(url.searchParams.get("part") ?? 1);
    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(part) || page < 1 || part < 1) {
      return sendJson(response, 400, { error: "This source location is invalid." });
    }
    const passage = store.sources.get(course.id, id, page, part);
    if (!passage) return sendJson(response, 404, { error: "This source passage is unavailable." });
    if (!request.headers.accept?.includes("text/html")) return sendJson(response, 200, { passage });
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'", "X-Content-Type-Options": "nosniff" });
    response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHTML(passage.name)}</title>
<style>html{color-scheme:light;background:#fcfdff;color:#18243c;font:1.1rem system-ui}main{margin:4rem auto;max-width:64ch;padding:1rem}article{white-space:pre-wrap;line-height:1.7;overflow-wrap:anywhere}</style>
<main><h1 dir="auto">${escapeHTML(passage.name)}</h1><p>${passage.kind === "pdf" ? "Page" : "Section"} ${page}, passage ${part}</p><article dir="auto">${escapeHTML(passage.body)}</article></main></html>`);
    return true;
  }
}
