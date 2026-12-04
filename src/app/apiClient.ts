import { offlinePreview } from "./offlinePreview";

export async function apiRequest(path: string, init?: RequestInit): Promise<Response> {
  if (!offlinePreview) return fetch(path, init);
  const { offlineRequest } = await import("../../previews/offline/offlineApi");
  return offlineRequest(path, init);
}

export async function json<T>(path: string, init?: RequestInit) {
  const response = await apiRequest(path, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Unable to complete this request. Try again.");
  return data as T;
}

export const post = (body: object, signal?: AbortSignal): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
  signal,
});

export async function* streamEvents<T>(response: Response): AsyncGenerator<T> {
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "Unable to start this lesson. Try again.");
  }
  let rest = "";
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      rest += next.value;
      const lines = rest.split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) if (line) yield JSON.parse(line) as T;
    }
  } finally {
    reader.releaseLock();
  }
}
