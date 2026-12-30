import { documentURL } from "./publicDocument.mjs";

// The indexes suggest pages. Their snippets, votes and summaries are never
// passed to the tutor as lesson evidence.
const filler = new Set("a about an and as at best by current for from how i in into latest modern most my new newest of on popular professional recent the to top trending up-to-date using with آموزش منابع جدید جدیدترین یادگیری برای در به میخوام و از رو با که یک پرطرفدار حرفه".split(" "));
const words = text => text.toLowerCase().match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*(?:\+\+|#)?/gu) ?? [];
const terms = text => [...new Set(words(text).filter(word => !filler.has(word) && word.length < 36))];
const stem = word => word.length > 4 ? word.replace(/(?<!s)s$/u, "") : word;
const teaching = /\b(?:guides?|manual|handbook|tutorials?|examples?|cookbook|reference|techniques?|workshop|walkthrough|practice|exercises?|case study|documentation|docs|explained)\b/i;
const lowValue = /\b(?:coupon|discount|torrent|promo code|free download|exam dumps?|buy now|enroll now|sign up now|register now|jobs?|we are hiring)\b/i;

export function discoveryIntent(query, text, programming) {
  const recent = /\b(?:newest|latest|recent|current|up.to.date|modern)\b|جدید|به.روز|بروز/iu.test(text);
  const popular = /\b(?:popular|widely used|trending|most used)\b|محبوب|پرطرفدار|پرکاربرد/iu.test(text);
  const academic = /\b(?:academic syllabus|syllabus|university|lectures?|curriculum)\b|دانشگاه|سرفصل/iu.test(text);
  let topic = query;
  if (/^IELTS.*writing$/i.test(query)) {
    const task = text.match(/(?:task|تسک)\s*([12۱۲])/iu)?.[1];
    if (task) topic += " task " + (/[1۱]/u.test(task) ? "1" : "2");
  }
  const keywords = terms(topic).slice(0, 7);
  const code = programming || /\b(?:python|github|javascript|typescript|react|pytorch|programming|algorithms?|sql|rust|coding|swiftui|machine learning)\b/i.test(topic);
  return { topic: keywords.join(" ").slice(0, 96), code, recent, popular, academic };
}

export function evidenceDate(value) {
  const day = typeof value === "string" && value.match(/^\d{4}-\d{2}-\d{2}(?=T|\s|$)/u)?.[0];
  const time = day && Date.parse(day);
  if (time && time <= Date.now() && new Date(time).toISOString().slice(0, 10) === day) return day;
}

function safePage(value) {
  if (typeof value !== "string") return;
  const url = documentURL(value);
  if (!url || /\.(?:pdf|zip|mp[34]|mov|exe|dmg|jpg|png)$/i.test(url.pathname)) return;
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.+|ref|source|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  }
  if (url.search || /\/(?:login|logout|signout|unsubscribe|cart|checkout|download|redirect)(?:\/|$)/i.test(url.pathname)) return;
  return url.href;
}

function article(row, community) {
  const url = safePage(row?.url);
  if (!url || typeof row.title !== "string" || lowValue.test(row.title)) return;
  if (community && !(Number.isSafeInteger(row.points) && row.points >= 10)) return;
  return { url, title: row.title.slice(0, 180), discovery: community ?
    { via: "hacker-news", points: row.points } : { via: "web" } };
}

function project(row) {
  const repo = row?.full_name;
  if (typeof repo !== "string" || !/^[\w-]+\/[\w-][\w.-]*$/.test(repo) ||
      row.archived || row.fork || row.disabled || !Number.isSafeInteger(row.stargazers_count) || row.stargazers_count < 10) return;
  return { url: "https://github.com/" + repo, read: "https://raw.githubusercontent.com/" + repo + "/HEAD/README.md",
    title: repo, description: String(row.description ?? "").slice(0, 240),
    discovery: { via: "github", stars: row.stargazers_count, pushed: evidenceDate(row.pushed_at) } };
}

function relevance(intent, text) {
  const vocabulary = new Set(words(text.replace(/[-_.]/g, " ")).map(stem));
  const keys = terms(intent.topic.replace(/[-_.]/g, " ")).map(stem);
  const count = keys.filter(key => vocabulary.has(key)).length;
  if (keys.some(key => /^\d+$/u.test(key) && !vocabulary.has(key))) return 0;
  return count && count >= Math.min(keys.length, Math.max(2, Math.ceil(keys.length / 2))) ? count / keys.length : 0;
}

function rank(intent, item) {
  const { url, title, discovery, description = "", excerpt = "" } = item;
  const { hostname, pathname } = new URL(url);
  const fit = relevance(intent, [title, hostname, pathname, description, excerpt].join(" "));
  if (!fit) return -1;
  const day = discovery.updated ?? discovery.published ?? discovery.pushed;
  const age = day ? (Date.now() - Date.parse(day)) / 86400000 : undefined;
  const freshness = !day ? 0 : age <= 730 ? 2 : age > 1460 ? -2 : 0;
  const popularity = Math.min(2, Math.log10(1 + (discovery.stars ?? discovery.points ?? 0)) / 2);
  const documentation = /^(docs?|developer|learn)\./i.test(hostname) ||
    /\/(?:docs?|reference|manual|tutorials?|handbook)\//i.test(pathname);
  const topicDomain = hostname.split(".").some(part => part.length > 2 && intent.topic.split(" ").includes(part));
  const practical = teaching.test(title + " " + pathname) ? 2 : 0;
  // A well-maintained project can illustrate a topic, but activity on its own
  // says little about the version or reliability of a published technique.
  const recency = discovery.pushed ? freshness / 2 : freshness;
  return 12 * fit + practical + (documentation ? 4 : 0) + (topicDomain ? 2 : 0) +
    recency * (intent.recent ? 2 : 1) + popularity * (intent.popular ? 1.5 : 0.6);
}

// Bound both fan-out and reading time. A slow or empty index cannot hold
// up the other reads. All result pages use the same public-only transport
// and address checks as learner links.
export async function discoverPages(intent, { json, read, exclude }) {
  const { topic, code, popular, recent } = intent;
  if (!topic) return [];
  const indexes = [
    { url: "https://puri.li/api/search?" + new URLSearchParams({ q: topic }), limit: 2,
      candidates: ({ results = [] }) => results.map(row => article(row, false)) },
  ];
  if (code) {
    const activeSince = new Date(Date.now() - 730 * 86400000).toISOString().slice(0, 10);
    const q = topic + " in:name,description archived:false fork:false stars:>=10" + (recent ? " pushed:>=" + activeSince : "");
    indexes.push({ url: "https://api.github.com/search/repositories?" + new URLSearchParams({ q, per_page: "6", sort: "stars" }),
      limit: 1, candidates: ({ items = [] }) => items.map(project) });
  }
  if (popular || recent || !code) {
    const params = new URLSearchParams({ query: topic, tags: "story", hitsPerPage: "8" });
    if (recent) params.set("numericFilters", "created_at_i>" + Math.floor(Date.now() / 1000 - 730 * 86400));
    indexes.push({ url: "https://hn.algolia.com/api/v1/search?" + params,
      limit: 1, candidates: ({ hits = [] }) => hits.map(row => article(row, true)) });
  }
  const picked = new Map();
  const groups = await Promise.allSettled(indexes.map(async index => {
    const data = await json(index.url);
    const candidates = index.candidates(data).filter(Boolean).map(item => ({ item, score: rank(intent, item) }))
      .filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
    const hosts = new Set();
    const pages = [];
    for (const { item } of candidates) {
      const host = new URL(item.url).hostname.replace(/^www\./, "");
      if (exclude.includes(item.url) || hosts.has(host)) continue;
      hosts.add(host);
      // A page may be in more than one index. Keep the popularity evidence
      // independent of which index finishes first.
      const existing = picked.get(item.url);
      if (existing) {
        if (item.discovery.via === "github") Object.assign(existing, item.discovery);
        if (item.discovery.points) existing.points = item.discovery.points;
        continue;
      }
      picked.set(item.url, item.discovery);
      pages.push(read(item));
      if (pages.length === index.limit) break;
    }
    const results = await Promise.allSettled(pages);
    return results.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
  }));
  const pages = groups.flatMap(group => group.status === "fulfilled" ? group.value : []);
  for (const page of pages) {
    Object.assign(page.discovery, picked.get(page.url));
  }
  const hosts = new Set();
  return pages.filter(page => !lowValue.test(page.title) && relevance(intent, page.title + " " + page.excerpt) && rank(intent, page) > 0)
    .sort((a, b) => rank(intent, b) - rank(intent, a))
    .filter(page => {
      const host = new URL(page.url).hostname.replace(/^www\./, "");
      if (hosts.has(host)) return false;
      hosts.add(host);
      return true;
    });
}
