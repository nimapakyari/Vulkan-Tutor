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
  [/\b(?:concession|subordinating conjunctions?|contrast clauses?)\b/iu,
    "https://writingcenter.gmu.edu/writing-resources/general-writing-practices/transitions"],
  [/\b(?:guitar|notation|music theory|rhythm)\b/iu, "https://viva.pressbooks.pub/openmusictheory/chapter/notation-of-notes-clefs-and-ledger-lines/"],
  [/\b(?:orbit|solar system|astronomy|planet\w*)\b/iu, "https://science.nasa.gov/solar-system/"],
  [/\b(?:moon.*\bphases?|waxing|waning|lunar eclipse)\b/iu, "https://science.nasa.gov/moon/moon-phases/"],
  [/\b(?:wright brothers|wright flyer|kitty hawk)\b/iu, "https://www.nps.gov/wrbr/learn/historyculture/theroadtothefirstflight.htm"],
  [/\blay-?ups?\b/iu, "https://jr.nba.com/basketball-practice-plans/rookie/page/4/"],
  [/\bbasketball\b/iu, "https://about.fiba.basketball/en/wabc-documents"],
];

const headers = { "User-Agent": "Vulkan (learning reference lookup)", "Accept": "text/html, application/json" };
const measurements = new WeakMap();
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
  } finally {
    const metrics = measurements.get(response);
    if (metrics) metrics.bytes += Math.min(bytes, max);
    await reader.cancel().catch(() => {});
  }
};

const plain = (node) => node.nodeName === "#text" ? node.value : (node.childNodes ?? []).map(plain).join(" ");
const normalize = (text) => String(text ?? "").replace(/\s+/gu, " ").trim();
const tokens = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
const searchNoise = new Set("about application beginner complete exactly first from guided include lesson lessons model practice simple than that their them then this three using want what when where which while will with worked".split(" "));
const topicTokens = (text) => [...tokens(text)].filter(word => !searchNoise.has(word));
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
  const terms = new Set(topicTokens(query));
  return pages.toSorted((a, b) => a.index - b.index).flatMap((page) => {
    if (!URL.canParse(page.fullurl) || new URL(page.fullurl).hostname !== host) return [];
    if (!terms.size || !topicTokens(page.title).some(word => terms.has(word))) return [];
    const matches = topicTokens(page.title + " " + (page.extract ?? "")).filter(word => terms.has(word));
    if (matches.length < Math.min(2, terms.size)) return [];
    const item = pickReference(page.title, page.fullurl, page.extract);
    return item ? [item] : [];
  }).slice(0, 1);
}

async function searchSyllabus(topic, signal, fetcher) {
  const url = new URL("https://api.learn.mit.edu/api/v1/learning_resources_search/");
  url.search = new URLSearchParams({ q:topic, resource_type:"course", platform:"ocw", limit:"2" });
  const response = await fetcher(url, { signal, headers, redirect:"error" });
  const { results = [] } = JSON.parse(await boundedText(response, 64_000));
  const terms = topicTokens(topic);
  const match = results.find(item => /^https:\/\/ocw\.mit\.edu\/courses\/[a-z0-9-]+\/$/.test(item.url) &&
    terms.length && topicTokens(item.title).filter(word => terms.includes(word)).length >= Math.min(2, terms.length));
  if (!match) return;
  const overview = pickReference(match.title, match.url, match.description);
  const syllabus = await readGuide(match.url + "pages/syllabus/", topic, signal, fetcher).catch(() => undefined);
  return syllabus || overview;
}

const boilerplate = /\b(?:teach me|teach|i want to|create me|i need to|help me|learn how to|a course on|from scratch|explain|build|create|comprehensive|beginner-to-project|beginner|advanced|introduction to|course|learn)\b/giu;
const focusedTopics = [
  /\bbinary search\b/iu, /\bIELTS(?: Academic| General Training)? (?:Writing|Reading|Speaking|Listening)\b/iu,
  /\bsupervised learning\b|\blogistic regression\b|\btransformer(?:s)?\b|\bneural networks?\b/iu,
];
const cache = new Map();
const subjectImages = [
  [/\b(?:wright brothers|wright flyer|kitty hawk)\b/iu, "Wright Flyer first flight", /\b(?:wright|kitty hawk|kill devil)\b/i],
  [/\b(?:moon phases?|waxing|waning|lunar eclipse)\b/iu, "lunar phases diagram", /\b(?:lunar|moon|phases?)\b/i],
  [/\b(?:great wave|hokusai)\b/iu, "Great Wave off Kanagawa Hokusai", /\b(?:hokusai|kanagawa|great wave)\b/i],
];

function bedroomReference(query) {
  if (!/\b(?:van gogh|vincent)\b/i.test(query) || !/\bbedroom\b/i.test(query)) return;
  return {
    title: "Vincent van Gogh, The Bedroom (1889)",
    url: "https://commons.wikimedia.org/wiki/File:Vincent_van_Gogh_-_The_Bedroom_-_1926.417_-_Art_Institute_of_Chicago.jpg",
    excerpt: "The Art Institute of Chicago’s 1889 painted version. Use the reproduction to inspect visible color, lines or relative placement.",
    image: { source: "bedroom", alt: "A painted bedroom with blue walls, wooden furniture and a red bedcover.",
      credit: "Vincent van Gogh · Art Institute of Chicago · Public domain", width: 330, height: 261 },
  };
}

async function searchImage(title, relevant, signal, fetcher) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({ action: "query", generator: "search", gsrsearch: title, gsrnamespace: "6", gsrlimit: "3",
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiextmetadatafilter: "Artist|LicenseShortName",
    iiurlwidth: "640", format: "json", formatversion: "2" });
  const response = await fetcher(url, { signal, headers, redirect: "error" });
  const files = JSON.parse(await boundedText(response, 40_000)).query?.pages ?? [];
  for (const file of files.toSorted((a, b) => a.index - b.index)) {
    if (!relevant(file.title) || /\b(?:logo|flag|icon|stamp|poster)\b/i.test(file.title)) continue;
    const image = file.imageinfo?.[0];
    if (!image || !/^image\/(?:jpeg|png|webp)$/.test(image.mime)) continue;
    const license = normalize(image.extmetadata?.LicenseShortName?.value);
    if (!/^(?:public domain|cc0(?: [0-9.]+)?|cc by(?:-sa)? [0-9.]+)$/i.test(license)) continue;
    const artist = normalize(plain(parse(image.extmetadata?.Artist?.value ?? ""))).slice(0, 130);
    if (!artist && /^cc by/i.test(license)) continue;
    if (!URL.canParse(image.descriptionurl) || !image.descriptionurl.startsWith("https://commons.wikimedia.org/wiki/File:")) continue;
    const label = normalize(file.title.replace(/^File:/i, "").replace(/\.[^.]+$/, "").replaceAll("_", " ")).slice(0, 150);
    const result = courseReferenceSchema.safeParse({
      title: label, url: image.descriptionurl, excerpt: "Licensed visual reference. Use the file page to verify the subject, attribution and context.",
      image: { source: image.thumburl, alt: label, credit: [artist, license, "Wikimedia Commons"].filter(Boolean).join(" · "),
        width: image.thumbwidth, height: image.thumbheight },
    });
    if (result.success && result.data.image) return result.data;
  }
}

function photoTopic(query, request) {
  const known = subjectImages.find(([matcher]) => matcher.test(query));
  if (known) return { title: known[1], relevant: (file) => known[2].test(file) };
  if (!/\b(?:photos?|photographs?|images?|museum objects?|paintings?|sculptures?|historical maps?)\b/i.test(request)) return;
  const generic = new Set(["about", "lesson", "lessons", "show", "complete", "photo", "photos", "photograph", "photographs",
    "image", "images", "painting", "paintings", "object", "objects", "history", "visual", "picture", "pictures"]);
  const subject = [...tokens(query)].filter(term => !generic.has(term)).slice(0, 5);
  if (!subject.length) return;
  return { title: subject.join(" "), relevant: (file) => {
    const name = tokens(file.replaceAll("_", " "));
    return subject.filter(term => name.has(term)).length >= Math.min(2, subject.length);
  } };
}

export async function researchCourse(question, { signal, fetcher = fetch, metrics } = {}) {
  const topicText = question.replace(/(?:https?:\/\/|www\.)\S+|[\w.%+-]+@[\w.-]+\.\w+|\b\d{7,}\b/gu, " ");
  const query = (topicText.split(/[\n.!?]/u).map(part => normalize(part.replace(boilerplate, " ")
    .replace(/\b(?:for me|with my|using my|at my)\b.*$/iu, " ")))
    .find(part => part.length >= 3 && !/^(?:plan\s+)?(?:exactly\s+)?(?:one|two|three|four|\d+|a|an)\s+(?:complete\s+)?lessons?\b/i.test(part)) ?? "").slice(0, 140);
  if (query.length < 3) return [];
  const key = query.toLowerCase();
  const prior = cache.get(key);
  if (metrics) Object.assign(metrics, { cached: false, requests: 0, bytes: 0 });
  if (fetcher === fetch && prior && Date.now() - prior.at < 20 * 60_000) {
    if (metrics) metrics.cached = true;
    return prior.references;
  }
  const fetchReference = async (...args) => {
    if (metrics) metrics.requests++;
    const response = await fetcher(...args);
    if (metrics) measurements.set(response, metrics);
    return response;
  };
  const withinTime = AbortSignal.any([signal, AbortSignal.timeout(4300)].filter(Boolean));
  const known = guides.filter(([matcher]) => matcher.test(query)).slice(0, 2);
  const photo = photoTopic(query, topicText);
  const localPhoto = bedroomReference(query);
  const topic = focusedTopics.flatMap((phrase) => query.match(phrase)?.[0] ?? [])[0] ?? photo?.title ?? query;
  const sources = known.length || photo || localPhoto ? [] : [searchSyllabus(topic, withinTime, fetchReference), searchWiki(topic, withinTime, fetchReference, "en.wikibooks.org")];
  const results = await Promise.allSettled([
    ...known.map(([, url]) => readGuide(url, query, withinTime, fetchReference)), ...sources,
    searchWiki(topic, withinTime, fetchReference),
    localPhoto ?? (photo && searchImage(photo.title, photo.relevant, withinTime, fetchReference)),
  ]);
  const visual = results.pop();
  const references = [...(visual?.status === "fulfilled" && visual.value ? [visual.value] : []),
    ...results.flatMap((result) => result.status === "fulfilled" && result.value ? result.value : [])]
    .filter(({ url }, index, list) => list.findIndex((item) => item.url === url) === index).slice(0, 4);
  if (fetcher === fetch && references.length) {
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), references });
  }
  return references;
}
