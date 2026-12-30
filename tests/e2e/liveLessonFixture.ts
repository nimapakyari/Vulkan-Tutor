import type { Page } from "@playwright/test";
import type { LiveSession } from "../../shared/contracts/live";

// Client-only course fixtures have no matching lesson rows in the test server.
// The live-session suite exercises these endpoints against real SQLite.
export async function mockLiveLesson(page: Page) {
  const saved = new Map<string, LiveSession>();
  await page.route("**/api/live/branches?*", route=>route.fulfill({ json: [] }));
  await page.route("**/api/live/sessions", route => {
    if (route.request().method()==="GET") return route.fulfill({json:[...saved.values()]});
    const data = route.request().postDataJSON();
    const session = saved.get(data.lessonId) ?? {
      ...data, revision:0, updated:1, board:null, draft:"", scroll:0, prompt:"", next:"", notes:[],
      preference:"", depth:0, points:[], turns:[], skills:[],
    };
    saved.set(data.lessonId, session);
    return route.fulfill({ json: session });
  });
  await page.route("**/api/live/sessions/*/checkpoint", route => {
    const id = route.request().url().split("/").at(-2);
    const previous = [...saved.values()].find(s=>s.id===id);
    if (!previous) return route.fulfill({ status:404 });
    const data = route.request().postDataJSON();
    const session = { ...previous, ...data, revision:data.revision + 1 };
    saved.set(previous.lessonId!, session);
    return route.fulfill({ json: session });
  });
  return saved;
}
