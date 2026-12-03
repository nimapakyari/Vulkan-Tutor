import { parse } from "parse5";
import { courseReferenceSchema } from "../../../shared/contracts/course.ts";

const guides = [
  [/\b(?:keyboard focus|focus order|tab order)\b/iu,
    "https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html"],
  [/\b(?:HCI|Fitts|interaction design|target acquisition|human.computer interaction)\b/iu, "https://www.yorku.ca/mack/hci1992.html"],
  [/\b(?:UX|HCI|WCAG|contrast|accessibility|inclusive design|visual design|colou?r palette)\b/iu,
    "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html"],
  [/\b(?:visual hierarchy|type scale|typography|text spacing|spacing scale)\b/iu,
    "https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html"],
  [/\b(?:motion|animation|reduced motion)\b/iu,
    "https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html"],
  [/\b(?:web search|evaluate sources?|source evaluation|fact.checking|lateral reading)\b/iu,
    "https://cor.inquirygroup.org/curriculum/lessons/intro-to-lateral-reading/"],
  [/\b(?:projectiles?|ballistic motion|launch angles?)\b/iu,
    "https://openstax.org/books/university-physics-volume-1/pages/4-3-projectile-motion"],
  [/\b(?:Kepler|eccentricity|elliptical orbits?)\b/iu, "https://science.nasa.gov/solar-system/orbits-and-keplers-laws/"],
  [/\bbinary search\b/iu, "https://docs.python.org/3/library/bisect.html"],
  [/\bpython\b/iu, "https://docs.python.org/3/tutorial/datastructures.html"],
  [/\bjavascript\b/iu, "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide"],
  [/\btypescript\b/iu, "https://www.typescriptlang.org/docs/handbook/2/everyday-types.html"],
  [/\b(?:sorting|binary search|algorithms?|data structures?)\b/iu, "https://mitpress.mit.edu/9780262046305/introduction-to-algorithms/"],
  [/\b(?:neural networks?|machine learning|deep learning|LLMs?|transformers?|artificial intelligence)\b/iu,
    "https://developers.google.com/machine-learning/crash-course"],
  [/(?:IELTS).*(?:reading)|(?:reading).*(?:IELTS)/iu, "https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-reading"],
  [/(?:IELTS).*(?:speaking)|(?:speaking).*(?:IELTS)/iu, "https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-speaking"],
  [/(?:IELTS).*(?:writing)|(?:writing).*(?:IELTS)/iu, "https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing"],
  [/\b(?:guitar|notation|music theory|rhythm)\b/iu, "https://viva.pressbooks.pub/openmusictheory/chapter/notation-of-notes-clefs-and-ledger-lines/"],
  [/\b(?:orbit|solar system|astronomy|planet\w*)\b/iu, "https://science.nasa.gov/solar-system/"],
];

const headers = { "User-Agent": "Vulkan (learning reference lookup)", "Accept": "text/html, application/json" };
const boundedText = async (response, max = 450_000) => {
  if (!response.ok || !response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = "";
  let bytes = 0;
  try {
    while (bytes < max) {
      const { value, done } = await reader.read();
      if (done) return result + decoder.decode();
      result += decoder.decode(value.subarray(0, max - bytes), { stream: true });
      bytes += value.byteLength;
    }
    return result + decoder.decode();
  } finally { await reader.cancel().catch(() => {}); }
};

const plain = (node) => node.nodeName === "#text" ? node.value : (node.childNodes ?? []).map(plain).join(" ");
const normalize = (text) => String(text ?? "").replace(/\s+/gu, " ").trim();
const tokens = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
const pickReference = (title, url, excerpt) => courseReferenceSchema.safeParse({
  title: normalize(title).slice(0, 180), url, excerpt: normalize(excerpt).slice(0, 780),
}).data;

async function readGuide(url, query, signal, fetcher) {
  const response = await fetcher(url, { signal, headers, redirect: "error" });
  if (!response.headers.get("content-type")?.includes("text/html")) return;
  const pages = [];
  const syllabusTopics = [];
  const headings = [];
  const document = parse(await boundedText(response));
  function find(node, name) {
    if (node.nodeName === name) return node;
    for (const child of node.childNodes ?? []) {
      const match = find(child, name);
      if (match) return match;
    }
  }
  const title = plain(find(document, "title") ?? {});
  let topicList = false;
  const visit = (node) => {
    if (["script", "style", "nav", "header", "footer"].includes(node.nodeName)) return;

    if (["h2", "h3"].includes(node.nodeName)) {
      const heading = normalize(plain(node));
      topicList = /topics|contents|schedule|outline|curriculum/i.test(heading);
      if (heading.length >= 4 && heading.length <= 110 && headings.length < 12) headings.push(heading);
    }
    if (node.nodeName === "p" || node.nodeName === "li") {
      const text = normalize(plain(node));
      if (topicList && node.nodeName === "li" && text.length >= 4 && text.length <= 220) syllabusTopics.push(text);
      if (text.length >= 85) pages.push(text);
    }
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(find(document, "main") ?? find(document, "article") ?? document);
  const terms = tokens(query);
  const rank = (paragraph) => [...tokens(paragraph)].filter((word) => terms.has(word)).length;
  return pickReference(title, url, [...syllabusTopics.slice(0, 7), ...headings.slice(0, 6), ...pages.toSorted((a, b) => rank(b) - rank(a)).slice(0, 2)].join(" · "));
}

async function searchWiki(query, signal, fetcher, host = "en.wikipedia.org") {
  const url = new URL("https://" + host + "/w/api.php");
  url.search = new URLSearchParams({ action: "query", generator: "search", gsrsearch: query,
    gsrlimit: "3", prop: "extracts|info", ...(host === "en.wikipedia.org" ? { exintro: "1" } : {}), explaintext: "1", exchars: "780", inprop: "url", format: "json", formatversion: "2" });
  const response = await fetcher(url, { signal, headers, redirect: "error" });
  const pages = JSON.parse(await boundedText(response, 32_000)).query?.pages ?? [];
  const terms = tokens(query);
  return pages.toSorted((a, b) => a.index - b.index).flatMap((page) => {
    if (!URL.canParse(page.fullurl) || new URL(page.fullurl).hostname !== host) return [];
    const inTitle = [...tokens(page.title)].filter((word) => terms.has(word)).length;
    const inExtract = [...tokens(page.extract ?? "")].filter((word) => terms.has(word)).length;
    if (!inTitle && inExtract < Math.min(2, terms.size)) return [];
    const item = pickReference(page.title, page.fullurl, page.extract);
    return item ? [item] : [];
  }).slice(0, 1);
}

async function searchSyllabus(topic, signal, fetcher) {
  const url = new URL("https://api.learn.mit.edu/api/v1/learning_resources_search/");
  url.search = new URLSearchParams({ q:topic, resource_type:"course", platform:"ocw", limit:"2" });
  const response = await fetcher(url, { signal, headers, redirect:"error" });
  const { results = [] } = JSON.parse(await boundedText(response, 64_000));
  const terms = tokens(topic);
  const match = results.find(item => /^https:\/\/ocw\.mit\.edu\/courses\/[a-z0-9-]+\/$/.test(item.url) &&
    [...tokens(item.title)].some(word => terms.has(word)));
  if (!match) return;
  const overview = pickReference(match.title, match.url, match.description);
  const syllabus = await readGuide(match.url + "pages/syllabus/", topic, signal, fetcher).catch(() => undefined);
  return syllabus || overview;
}

const boilerplate = /\b(?:teach me|i want to|create me|i need to|help me|learn how to|a course on|from scratch|explain|build|create|comprehensive|beginner-to-project|beginner|advanced|introduction to|course|learn)\b/giu;
const focusedTopics = [
  /\bbinary search\b/iu, /\bIELTS(?: Academic| General Training)? (?:Writing|Reading|Speaking|Listening)\b/iu,
  /\bsupervised learning\b|\blogistic regression\b|\btransformer(?:s)?\b|\bneural networks?\b/iu,
];
const cache = new Map();

export async function researchCourse(question, { signal, fetcher = fetch } = {}) {
  const topicText = question.replace(/(?:https?:\/\/|www\.)\S+|[\w.%+-]+@[\w.-]+\.\w+|\b\d{7,}\b/gu, " ");
  const query = normalize(topicText.split(/[\n.!?]/u)[0]?.replace(boilerplate, " ")
    .replace(/\b(?:for me|with my|using my|at my)\b.*$/iu, " ")).slice(0, 140);
  if (query.length < 3) return [];
  const key = query.toLowerCase();
  const prior = cache.get(key);
  if (fetcher === fetch && prior && Date.now() - prior.at < 20 * 60_000) return prior.references;
  const withinTime = AbortSignal.any([signal, AbortSignal.timeout(4300)].filter(Boolean));
  const known = guides.filter(([matcher]) => matcher.test(query)).slice(0, 2);
  const topic = focusedTopics.flatMap((phrase) => query.match(phrase)?.[0] ?? [])[0] ?? query;
  const results = await Promise.allSettled([
    searchSyllabus(topic, withinTime, fetcher), ...known.map(([, url]) => readGuide(url, query, withinTime, fetcher)), searchWiki(topic, withinTime, fetcher, "en.wikibooks.org"), searchWiki(topic, withinTime, fetcher),
  ]);
  const references = results.flatMap((result) => result.status === "fulfilled" && result.value ? result.value : [])
    .filter(({ url }, index, list) => list.findIndex((item) => item.url === url) === index).slice(0, 4);
  if (fetcher === fetch && references.length) {
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), references });
  }
  return references;
}
