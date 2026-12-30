import { parse } from "parse5";
import { readFile } from "node:fs/promises";
import { courseReferenceSchema } from "../../../shared/contracts/course.ts";
import { splitPreferences } from "../../../shared/course/learningPreferences.ts";
import { discoverPages, discoveryIntent, evidenceDate } from "./webDiscovery.mjs";
import { explicitDocumentURLs, fetchPublicDocument } from "./publicDocument.mjs";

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
  [/\b(?:historical archives?|primary sources?|archive materials?)\b/iu,
    "https://www.archives.gov/education/lessons/worksheets"],
  [/\b(?:histograms?|descriptive statistics|summary statistics)\b/iu,
    "https://www.itl.nist.gov/div898/handbook/eda/section3/histogra.htm"],
  [/\b(?:linear regression|least squares|regression diagnostics)\b/iu,
    "https://ocw.mit.edu/courses/18-650-statistics-for-applications-fall-2016/pages/syllabus/"],
  [/\b(?:directional lights?|cast shadows?|shadow direction|shadow length)\b/iu,
    "https://docs.blender.org/manual/en/latest/render/lights/light_object.html"],
  [/\b(?:projectiles?|ballistic motion|launch angles?)\b/iu,
    "https://openstax.org/books/university-physics-volume-1/pages/4-3-projectile-motion"],
  [/\b(?:Kepler|eccentricity|elliptical orbits?)\b/iu, "https://science.nasa.gov/solar-system/orbits-and-keplers-laws/"],
  [/\bbinary search\b/iu, "https://docs.python.org/3/library/bisect.html"],
  [/\b(?:numpy|data science)\b/iu, "https://numpy.org/doc/stable/user/absolute_beginners.html"],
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

const hiddenContent = new Set(["script", "style", "nav", "header", "footer", "aside", "template", "svg", "noscript"]);
const hiddenNode = (node) => hiddenContent.has(node.nodeName) || node.attrs?.some(attr => attr.name === "hidden" ||
  attr.name === "aria-hidden" && attr.value === "true");
const plain = (node) => hiddenNode(node) ? "" : node.nodeName === "#text" ? node.value : (node.childNodes ?? []).map(plain).join(" ");
const documentText = (node) => hiddenNode(node) ? "" : node.nodeName === "#text" ? node.value :
  node.nodeName === "br" ? "\n" : (node.childNodes ?? []).map(documentText).join("");
const normalize = (text) => String(text ?? "").replace(/\s+/gu, " ").trim();
const tokens = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
const searchNoise = new Set("about application beginner complete exactly first from guided include lesson lessons model practice simple than that their them then this three using want what when where which while will with worked".split(" "));
const topicTokens = (text) => [...new Set([...tokens(text)].filter(word => !searchNoise.has(word)).map(word => {
  if (word.length <= 4) return word;
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  return /[^s]s$/.test(word) ? word.slice(0, -1) : word;
}))];
const pickReference = (title, url, excerpt) => courseReferenceSchema.safeParse({
  title: normalize(title).slice(0, 180), url, excerpt: normalize(excerpt).slice(0, 780),
}).data;

function findNode(node, matches) {
  if (matches(node)) return node;
  for (const child of node.childNodes ?? []) {
    const match = findNode(child, matches);
    if (match) return match;
  }
}
const named = (document, name) => findNode(document, node => node.nodeName === name);
const headingsSelector = /^h[1-4]$/;

function anchoredContent(document, url) {
  const fragment = new URL(url).hash.slice(1);
  if (!fragment) return;
  let id;
  try { id = decodeURIComponent(fragment); } catch { return; }
  const node = findNode(document, item => item.attrs?.some(attr => (attr.name === "id" || attr.name === "name") && attr.value === id));
  if (!node) return;
  if (["dt", "summary"].includes(node.nodeName)) {
    const siblings = node.parentNode.childNodes;
    const related = siblings.slice(siblings.indexOf(node) + 1).filter(item => item.nodeName !== "#text");
    const description = related[0]?.nodeName === "dd" ? related[0] : undefined;
    return { roots: description ? [description] : [node.parentNode], heading: normalize(documentText(node)).replace(/¶$/u, "").trim() };
  }
  if (headingsSelector.test(node.nodeName)) {
    const siblings = node.parentNode.childNodes;
    const rest = siblings.slice(siblings.indexOf(node));
    const boundary = rest.findIndex((item, index) => index > 0 && headingsSelector.test(item.nodeName) && item.nodeName <= node.nodeName);
    return { roots: boundary < 0 ? rest : rest.slice(0, boundary), heading: "" };
  }
  return { roots: [node.childNodes?.length ? node : node.parentNode], heading: "" };
}

function pageDates(document, passages) {
  const dates = {};
  for (const meta of named(document, "head")?.childNodes ?? []) {
    if (meta.nodeName !== "meta") continue;
    const attrs = Object.fromEntries(meta.attrs.map(({ name, value }) => [name, value]));
    const key = attrs.property ?? attrs.name ?? attrs.itemprop;
    const day = evidenceDate(attrs.content);
    if (!day) continue;
    if (/^(article:published_time|datePublished|publishdate)$/i.test(key)) dates.published = day;
    if (/^(article:modified_time|dateModified|og:updated_time)$/i.test(key)) dates.updated = day;
  }
  // Some documentation sites stamp the template separately from the article.
  const label = passages.slice(0, 3).map(p => p.text).join(" ").match(
    /\blast updated:?\s+(\d{4}-\d{2}-\d{2}|[A-Za-z]{3,9} \d{1,2}, \d{4})/i)?.[1];
  if (label) {
    const time = Date.parse(label + " UTC");
    const day = Number.isFinite(time) && evidenceDate(new Date(time).toISOString());
    if (day) dates.updated = day;
  }
  return dates;
}

async function readDocument(url, query, signal, fetcher, candidate) {
  const response = await fetcher(candidate?.read ?? url, { signal, headers, redirect: "error" });
  const type = response.headers.get("content-type") ?? "";
  if (!/^(?:text\/(?:html|plain|markdown)|application\/xhtml\+xml)\b/i.test(type)) {
    await response.body?.cancel().catch(() => {});
    return;
  }
  let body = await boundedText(response, candidate ? 210_000 : 450_000);
  if (candidate && !/html/i.test(type)) {
    body = body.replace(/^---\r?\n[\s\S]{0,2000}?\r?\n---\r?\n/u, "")
      .replace(/!\[[^\]\n]{0,200}\]\([^)\n]+\)/gu, "")
      .replace(/\[([^\]\n]{0,200})\]\([^)\n]+\)/gu, "$1").replace(/<[^>\n]{1,400}>/gu, "");
  }
  if (!body.trim()) return;
  const parsed = /html/i.test(type) ? parse(body) : undefined;
  const landing = parsed && anchoredContent(parsed, url);
  const sections = [];
  const passages = [];
  let heading = landing?.heading?.slice(0, 120) ?? "";
  function addHeading(value) {
    heading = normalize(value).replace(/[¶#]+$/u, "").trim().slice(0, 120);
    if (heading && sections.length < 18 && !sections.includes(heading)) sections.push(heading);
  }
  function addPassage(value, keepLines = false) {
    const text = (keepLines ? value.trim() : normalize(value)).slice(0, 440);
    if (candidate && /^(?:!\[|https?:\/\/|\[!\[)/u.test(text)) return;
    if (text.length >= 24 && passages.length < 210 && !passages.some(item => item.text === text)) passages.push({ heading, text });
  }
  function visit(node) {
    if (hiddenNode(node)) return;
    if (headingsSelector.test(node.nodeName) || node.nodeName === "dt") { addHeading(documentText(node)); return; }
    if (node.nodeName === "tr") {
      addPassage((node.childNodes ?? []).filter(child => child.nodeName === "td" || child.nodeName === "th").map(plain).join(" | "));
      return;
    }
    if (["p", "pre", "li", "blockquote"].includes(node.nodeName)) {
      addPassage(documentText(node), node.nodeName === "pre");
      return;
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  if (heading) addHeading(heading);
  if (parsed) for (const root of landing?.roots ?? [named(parsed, "main") ?? named(parsed, "article") ?? parsed]) visit(root);
  else for (const block of body.split(/\r?\n\s*\r?\n/)) {
    const first = /^#{1,4}\s+([^\r\n]+)(?:\r?\n|$)/.exec(block);
    if (first) addHeading(first[1]);
    addPassage(first ? block.slice(first[0].length) : block);
  }
  if (!passages.length && !sections.length) return;
  const terms = new Set(topicTokens(query));
  const ranked = passages.map((item, index) => ({ ...item, index,
    score: topicTokens(item.heading + " " + item.text).filter(word => terms.has(word)).length }));
  const matches = ranked.toSorted((a, b) => b.score - a.score);
  const title = normalize(parsed ? plain(named(parsed, "title") ?? {}) : sections[0]) || candidate?.title || new URL(url).hostname;
  if (candidate) {
    // Use the page itself, never a search snippet or a repository description.
    const best = matches.slice(0, 4)
      .sort((a, b) => a.index - b.index).map(({ heading, text }) => ({ heading, text }));
    if (best.reduce((size, item) => size + item.text.length, 0) < 70) return;
    return courseReferenceSchema.safeParse({
      title: title.slice(0, 180), url, discovery: { ...candidate.discovery, ...(parsed && pageDates(parsed, passages)) },
      excerpt: best.map(item => item.text).join(" ").slice(0, 780), passages: best,
    }).data;
  }
  const samples = [...new Set([...ranked.slice(0, 2), ...matches])].slice(0, 8)
    .sort((a, b) => a.index - b.index).map(({ heading, text }) => ({ heading, text }));
  return courseReferenceSchema.safeParse({
    title: title.slice(0, 180), url, supplied: true,
    excerpt: (samples.slice(0, 2).map(item => item.text).join(" ") || sections.join(" · ")).slice(0, 780),
    sections: sections.slice(0, 18), passages: samples,
  }).data;
}

async function readGuide(url, query, signal, fetcher) {
  const response = await fetcher(url, { signal, headers, redirect: "error" });
  if (!response.headers.get("content-type")?.includes("text/html")) return;
  const pages = [];
  const syllabusTopics = [];
  const headings = [];
  const document = parse(await boundedText(response));
  const title = plain(named(document, "title") ?? {});
  let topicList = false;
  let heading = "";
  const visit = (node) => {
    if (hiddenNode(node) || ["nav", "header", "footer"].includes(node.nodeName)) return;

    if (["h2", "h3"].includes(node.nodeName)) {
      heading = normalize(plain(node)).slice(0,120);
      topicList = /topics|contents|schedule|outline|curriculum/i.test(heading);
      if (heading.length >= 4 && heading.length <= 110 && headings.length < 12) headings.push(heading);
    }
    if (node.nodeName === "p" || node.nodeName === "li") {
      const text = normalize(plain(node));
      if (topicList && node.nodeName === "li" && text.length >= 4 && text.length <= 220) syllabusTopics.push(text);
      if (text.length >= 60) pages.push({ heading, text:text.slice(0,440) });
    }
    for (const child of node.childNodes ?? []) visit(child);
  };
  visit(named(document, "main") ?? named(document, "article") ?? document);
  const terms = tokens(query);
  const rank = p => [...tokens(p.heading+" "+p.text)].filter(word => terms.has(word)).length;
  const passages = pages.map(p=>({...p,score:rank(p)})).sort((a,b)=>b.score-a.score)
    .slice(0,5).map(({heading,text})=>({heading,text}));
  const ref = pickReference(title,url,[...syllabusTopics.slice(0,7), ...headings.slice(0,6),
    ...passages.slice(0,2).map(p=>p.text)].join(" · "));
  return ref && passages.length ? { ...ref, passages } : ref;
}

async function searchWiki(query, signal, fetcher, host = "en.wikipedia.org", useImage = false) {
  const url = new URL("https://" + host + "/w/api.php");
  url.search = new URLSearchParams({ action: "query", generator: "search", gsrsearch: query, gsrlimit: "3",
    prop: useImage ? "extracts|info|pageimages" : "extracts|info",
    ...(useImage ? { piprop: "name", pilicense: "free" } : {}),
    ...(host === "en.wikipedia.org" ? { exintro: "1" } : {}), explaintext: "1", exchars: "780", inprop: "url", format: "json", formatversion: "2" });
  const response = await fetcher(url, { signal, headers, redirect: "error" });
  const pages = JSON.parse(await boundedText(response, 32_000)).query?.pages ?? [];
  const terms = new Set(topicTokens(query));
  for (const page of pages.toSorted((a, b) => a.index - b.index)) {
    if (!URL.canParse(page.fullurl) || new URL(page.fullurl).hostname !== host) continue;
    const titleMatches = topicTokens(page.title).filter(word => terms.has(word)).length;
    if (!titleMatches) continue;
    const matches = topicTokens(page.title + " " + (page.extract ?? "")).filter(word => terms.has(word));
    if (matches.length < Math.min(2, terms.size)) continue;
    const item = pickReference(page.title, page.fullurl, page.extract);
    if (!item) continue;
    const filename = typeof page.pageimage === "string" && page.pageimage.length <= 240 &&
      /\.(?:jpe?g|png|webp)$/iu.test(page.pageimage) ? page.pageimage : "";
    const visual = useImage && filename && titleMatches >= Math.min(2, terms.size)
      ? await searchImage(filename, () => true, signal, fetcher, { exact: true, subject: item.title }).catch(() => undefined) : undefined;
    return visual ? [visual, item] : [item];
  }
  return [];
}

async function searchSyllabus(topic, signal, fetcher) {
  const url = new URL("https://api.learn.mit.edu/api/v1/learning_resources_search/");
  url.search = new URLSearchParams({ q:topic, resource_type:"course", platform:"ocw", limit:"6" });
  const response = await fetcher(url, { signal, headers, redirect:"error" });
  const { results = [] } = JSON.parse(await boundedText(response, 64_000));
  const terms = topicTokens(topic);
  const score = item => topicTokens(item.title).filter(word => terms.includes(word)).length;
  const match = results.filter(item => typeof item?.title === "string" &&
    /^https:\/\/ocw\.mit\.edu\/courses\/[a-z0-9-]+\/$/.test(item.url) &&
    terms.length && score(item) >= Math.min(2, terms.length))
    .sort((a, b) => score(b) - score(a))[0];
  if (!match) return;
  const overview = pickReference(match.title, match.url, match.description);
  const syllabus = await readGuide(match.url + "pages/syllabus/", topic, signal, fetcher).catch(() => undefined);
  return syllabus || overview;
}

const boilerplate = /\b(?:teach me|teach|i want to|create me|i need to|help me|learn how to|a course on|from scratch|explain|build|create|comprehensive|beginner-to-project|beginner|advanced|introduction to|course|learn)\b/giu;
const shortTopics = new Map([["go", "Go programming"], ["c#", "C# programming"], ["ml", "machine learning"],
  ["ai", "artificial intelligence"], ["js", "JavaScript"], ["ui", "user interface"], ["ux", "user experience"]]);
const focusedTopics = [
  /\bbinary search\b/iu, /\bIELTS(?: Academic| General Training)? (?:Writing|Reading|Speaking|Listening)\b/iu,
  /\bsupervised learning\b|\b(?:logistic|linear) regression\b|\btransformer(?:s)?\b|\bneural networks?\b/iu,
  /\bhistograms?\b|\bsummary statistics\b|\bcast shadows?\b|\bprimary sources?\b|\bhistorical archives?\b/iu,
];
// Keep discovery queries about the subject, even when the request starts
// with background or contains a long list of downstream goals.
function courseTopic(text) {
  const clean = text.replace(/پایتون/gu, " Python ").replace(/الگوریتم/gu, " algorithms ")
    .replace(/ساختمان داده|ساختار داده/gu, " data structures ").replace(/آیلتس/gu, " IELTS ")
    .replace(/رایتینگ/gu, " writing ").replace(/دیتا ساینس|علم داده/gu, " data science ");
  const subject = normalize(clean.split(/[.!?؟\n]/u)[0]);
  const focus = focusedTopics.map(pattern => subject.match(pattern)?.[0]).find(Boolean);
  if (focus) return { query: focus, topic: focus };
  const python = /\bpython\b/i.exec(clean);
  const algorithms = /\b(?:algorithms?|data structures?)\b/i.exec(clean);
  if (algorithms && (!python || algorithms.index < python.index) &&
      /\b(?:interviews?|data structures?)\b|مصاحبه|ساختار داده/iu.test(subject)) {
    const interview = /interview|مصاحبه/iu.test(clean);
    return { query: "algorithms data structures", topic: "algorithms", web: interview ? "algorithms data structures interview" : undefined };
  }
  if (python && /\b(?:foundations?|fundamentals?|basics?|programming)\b|مبانی|پایه|صفر/iu.test(clean)) {
    const data = /\b(?:numpy|data science)\b/i.test(clean);
    return { query: data ? "Python programming NumPy" : "Python programming", topic: "Python programming",
      web: data ? "Python data science" : undefined };
  }
  return {};
}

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

async function searchImage(title, relevant, signal, fetcher, { exact = false, subject } = {}) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  const lookup = exact ? { titles: "File:" + title } : { generator: "search", gsrsearch: title, gsrnamespace: "6", gsrlimit: "3" };
  url.search = new URLSearchParams({ action: "query", ...lookup,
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
    if (!URL.canParse(image.thumburl)) continue;
    const source = new URL(image.thumburl);
    if (!["thumb.wikimedia.org", "upload.wikimedia.org"].includes(source.hostname) ||
        source.protocol !== "https:" || source.port || source.username || source.password || !source.pathname.startsWith("/wikipedia/commons/")) continue;
    source.hostname = "upload.wikimedia.org";
    source.search = "";
    source.hash = "";
    const label = normalize(file.title.replace(/^File:/i, "").replace(/\.[^.]+$/, "").replaceAll("_", " ")).slice(0, 150);
    const title = subject ? (subject + " · visual reference").slice(0, 170) : label;
    const result = courseReferenceSchema.safeParse({
      title, url: image.descriptionurl, excerpt: "Licensed visual reference. Use the file page to verify the subject, attribution and context.",
      image: { source: source.href, alt: title, credit: [artist, license, "Wikimedia Commons"].filter(Boolean).join(" · "),
        width: image.thumbwidth, height: image.thumbheight },
    });
    if (result.success && result.data.image) return result.data;
  }
}

function photoTopic(query, request, exact = false) {
  const known = !exact && subjectImages.find(([matcher]) => matcher.test(query));
  if (known) return { title: known[1], relevant: (file) => known[2].test(file) };
  if (!/\b(?:photos?|photographs?|images?|museum objects?|paintings?|sculptures?|historical maps?)\b/i.test(request)) return;
  const generic = new Set(["about", "lesson", "lessons", "show", "complete", "photo", "photos", "photograph", "photographs",
    "image", "images", "painting", "paintings", "object", "objects", "history", "visual", "picture", "pictures"]);
  const subject = [...tokens(query)].filter(term => !generic.has(term)).slice(0, 5);
  if (!subject.length) return;
  return { title: subject.join(" "), relevant: (file) => {
    const name = tokens(file.replaceAll("_", " "));
    return subject.filter(term => name.has(term)).length >= (exact ? subject.length : Math.min(2, subject.length));
  } };
}

export async function scenePhoto(subject, references = [], { signal, research = true, fetcher = fetch, exact = false } = {}) {
  const topic = photoTopic(subject, "image", exact);
  if (!topic) return;
  const approved = references.map(value => courseReferenceSchema.safeParse(value)).flatMap(result =>
    result.success && result.data.image && topic.relevant(result.data.title) ? [result.data.image] : []);
  const withinTime = AbortSignal.any([signal, AbortSignal.timeout(6000)].filter(Boolean));
  const source = approved[0] ?? (research ? (await searchImage(topic.title, topic.relevant, withinTime, fetcher))?.image : undefined);
  if (!source) return;
  if (source.source === "bedroom") {
    const bytes = await readFile(new URL("../../../shared/practice/assets/the-bedroom.jpg", import.meta.url));
    return { id: "bedroom", ...source, mediaType: "image/jpeg", bytes: bytes.toString("base64") };
  }
  const url = new URL(source.source);
  if (url.origin !== "https://upload.wikimedia.org" || url.username || url.password) return;
  const response = await fetcher(url, { signal: withinTime, redirect: "error", headers: { ...headers, Accept: "image/jpeg,image/png,image/webp" } });
  const limit = 750_000;
  const mediaType = response.headers.get("content-type")?.split(";")[0].toLowerCase();
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit ||
      !["image/jpeg", "image/png", "image/webp"].includes(mediaType)) return;
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) return;
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  if (length) return { id: "lesson-reference", ...source, mediaType, bytes: Buffer.concat(chunks).toString("base64") };
}

export async function researchCourse(question, { signal, fetcher = fetch, metrics, discover = true, suppliedBy = [], programming = false } = {}) {
  const { topic: request } = splitPreferences(question);
  const explicitURLs = explicitDocumentURLs([request, ...suppliedBy].join("\n"));
  const topicText = request
    .replace(/\bbearer\s+\S+|\b(?:password|api[_ -]?key|token|secret)\s*[:=]\s*\S+|\b(?:sk-|ghp_|github_pat_)[\w-]{8,}/giu, " ")
    .replace(/(?:https?:\/\/|www\.)\S+|[\w.%+-]+@[\w.-]+\.\w+|\b\d{7,}\b/gu, " ");
  const focus = courseTopic(topicText.slice(0, 500));
  const subject = focus.query ?? (topicText.split(/[\n!?؟]|\.(?=\s|$)/u).map(part => normalize(part.replace(boilerplate, " ")
    .replace(/\b(?:for me|with my|using my|at my)\b.*$/iu, " ")))
    .find(part => part.length >= 2 && !/^(?:plan\s+)?(?:exactly\s+)?(?:one|two|three|four|\d+|a|an)\s+(?:complete\s+)?lessons?\b/i.test(part)) ?? "").slice(0, 140);
  const query = shortTopics.get(subject.toLowerCase()) ?? subject;
  const lookup = discover && query.length >= 3;
  if (!lookup && !explicitURLs.length) return [];
  const intent = discoveryIntent(focus.web ?? query, topicText, programming);
  const key = JSON.stringify([lookup, query.toLowerCase(), explicitURLs, intent]);
  const prior = cache.get(key);
  if (metrics) Object.assign(metrics, { cached: false, requests: 0, bytes: 0 });
  if (fetcher === fetch && prior && Date.now() - prior.at < 20 * 60_000) {
    if (metrics) metrics.cached = true;
    return prior.references;
  }
  const observed = (transport) => async (...args) => {
    if (metrics) metrics.requests++;
    const response = await transport(...args);
    if (metrics) measurements.set(response, metrics);
    return response;
  };
  const fetchReference = observed(fetcher);
  const publicFetch = observed(fetcher === fetch ? fetchPublicDocument : fetcher);
  const withinTime = AbortSignal.any([signal, AbortSignal.timeout(lookup ? 5500 : 4300)].filter(Boolean));
  const explicitResults = Promise.allSettled(explicitURLs.map(url => readDocument(url, query, withinTime, publicFetch)));
  const known = guides.filter(([matcher]) => matcher.test(query)).slice(0, 2);
  const photo = photoTopic(query, topicText);
  const localPhoto = bedroomReference(query);
  const topic = focus.topic ?? photo?.title ?? query;
  const introductory = topic === "Python programming";
  const urls = known.map(([, url]) => url);
  if (introductory) urls.unshift("https://docs.python.org/3/tutorial/introduction.html");
  const guidesToRead = urls.filter(url => !explicitURLs.includes(url)).slice(0, 2);
  const syllabus = lookup && !photo && !localPhoto && (intent.academic || !known.length || introductory || /^algorithms?$/i.test(topic));
  const web = lookup && !localPhoto ? discoverPages(intent, {
    exclude: [...explicitURLs, ...guidesToRead],
    json: async url => {
      const response = await fetchReference(url, { signal: withinTime, headers, redirect: "error" });
      return JSON.parse(await boundedText(response, 90_000));
    },
    read: item => readDocument(item.url, intent.topic, withinTime, publicFetch, item),
  }) : [];
  const sources = syllabus ? [searchSyllabus(topic, withinTime, fetchReference)] : [];
  if (syllabus && !known.length) sources.push(searchWiki(topic, withinTime, fetchReference, "en.wikibooks.org"));
  const results = await Promise.allSettled([
    ...(lookup ? [...guidesToRead.map(url => readGuide(url, query, withinTime, fetchReference)),
      ...sources, searchWiki(topic, withinTime, fetchReference, "en.wikipedia.org", !photo && !localPhoto),
      localPhoto ?? (photo && searchImage(photo.title, photo.relevant, withinTime, fetchReference))] : []),
  ]);
  const supplied = await explicitResults;
  const suppliedReferences = supplied.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
  const unavailable = explicitURLs.flatMap((url, index) => {
    if (supplied[index].status === "fulfilled" && supplied[index].value) return [];
    const { hostname, pathname } = new URL(url);
    return [(hostname + (pathname === "/" ? "" : pathname)).slice(0, 240)];
  });
  if (metrics && unavailable.length) metrics.unavailable = [...new Set(unavailable)];
  const visual = results.pop();
  const background = [...(visual?.status === "fulfilled" && visual.value ? [visual.value] : []),
    ...results.flatMap(result => result.status === "fulfilled" && result.value ? result.value : [])]
    .sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)));
  const discovered = await web;
  const priority = background.filter(ref => ref.image || guidesToRead.includes(ref.url) ||
    (intent.academic && new URL(ref.url).hostname === "ocw.mit.edu"));
  // A second result from an already represented site should not crowd out
  // an independent example in the small course reference budget.
  const host = ref => new URL(ref.url).hostname.replace(/^www\./, "");
  const represented = new Set([...suppliedReferences, ...priority].map(host));
  const independent = discovered.filter(ref => !represented.has(host(ref)));
  const references = mergeCourseReferences(suppliedReferences, [...priority, ...independent, ...discovered, ...background]);
  if (fetcher === fetch && references.length && !unavailable.length) {
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), references });
  }
  return references;
}

export function mergeCourseReferences(incoming = [], previous = []) {
  return [...incoming, ...previous].sort((a, b) => Number(Boolean(b.supplied)) - Number(Boolean(a.supplied)))
    .filter(({ url }, index, list) => list.findIndex((item) => item.url === url) === index).slice(0, 4);
}
