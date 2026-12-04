import type { EnglishMemoryEntry, EnglishReviewItem, EnglishReviewSummary } from "./study";

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const recallDays = [3, 7, 14];

const normalize = (text: string) => text.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
const byLatest = (left: EnglishMemoryEntry, right: EnglishMemoryEntry) =>
  right.createdAt - left.createdAt || left.id.localeCompare(right.id);
const independent = (entry: EnglishMemoryEntry) => entry.outcome === "correct" && entry.help === "none";

export function englishReviewSummary(history: EnglishMemoryEntry[], now: number): EnglishReviewSummary {
  const exercises = new Map<string, EnglishMemoryEntry[]>();
  for (const entry of [...history].sort(byLatest)) {
    const key = JSON.stringify([normalize(entry.skill), normalize(entry.question)]);
    const previous = exercises.get(key);
    if (previous) previous.push(entry);
    else exercises.set(key, [entry]);
  }

  const due: EnglishReviewItem[] = [];
  let nextAt: number | undefined;
  for (const attempts of exercises.values()) {
    const latest = attempts[0];
    let reason: EnglishReviewItem["reason"] = "coached";
    let delay = day;
    if (latest.outcome === "incorrect") {
      reason = "retry";
      delay = hour;
    } else if (independent(latest)) {
      reason = "recall";
      let spacedChecks = 1;
      let lastCheck = latest.createdAt;
      for (const earlier of attempts.slice(1)) {
        if (!independent(earlier) || spacedChecks === recallDays.length) break;
        if (lastCheck - earlier.createdAt < day) continue;
        spacedChecks++;
        lastCheck = earlier.createdAt;
      }
      delay = day * recallDays[spacedChecks - 1];
    }

    const dueAt = latest.createdAt + delay;
    if (dueAt <= now) due.push({ ...latest, reason, dueAt });
    else if (nextAt === undefined || dueAt < nextAt) nextAt = dueAt;
  }

  const priority = { retry: 0, coached: 1, recall: 2 };
  due.sort((left, right) => priority[left.reason] - priority[right.reason] || left.dueAt - right.dueAt || byLatest(left, right));
  return { dueCount: due.length, due: due.slice(0, 12), ...(nextAt !== undefined && { nextAt }) };
}
