import type { ElementContent, Root, RootContent } from "hast";

export type SpokenText = { text: string; language: string; resolved?: boolean };

const byteUnits: Record<string, string> = { ms: "millisecond", GB: "gigabyte", MB: "megabyte", KB: "kilobyte" };

export function normalizeNarration(text: string, language: string) {
  const clean = text.replace(/\s+/gu, " ").trim();
  if (!/^en(?:-|$)/i.test(language)) return clean;
  return clean
    .replace(/\bO\(n\s*log\s*n\)/g, "big O of n log n")
    .replace(/\bO\(n\s*\^\s*2\)/g, "big O of n squared")
    .replace(/\bO\((1|n|log n)\)/g, "big O of $1")
    .replace(/\bC\+\+/g, "C plus plus")
    .replace(/\bC#(?=\W|$)/g, "C sharp")
    .replace(/\bHTTP\/(\d+(?:\.\d+)?)\b/g, "H T T P version $1")
    .replace(/\bv(\d+(?:\.\d+){2,3})\b/g, (_, version: string) => "version " + version.replaceAll(".", " point "))
    .replace(/\b0b([01]{1,32})\b/gi, (_, bits: string) => "binary " + [...bits].join(" "))
    .replace(/\b([A-Za-z_$][\w$]*)\[([\w$]+)\]/g, "$1 at index $2")
    .replace(/\b0x([a-f0-9]{1,16})\b/gi, (_, digits) => "hex " + [...digits.toUpperCase()].join(" "))
    .replace(/\bp95\b/gi, "ninety-fifth percentile")
    .replace(/\bp99\b/gi, "ninety-ninth percentile")
    .replace(/\b(\d+(?:\.\d+)?)\s?(ms|GB|MB|KB)\b/g,
      (_, amount, unit) => amount + " " + byteUnits[unit] + (Number(amount) === 1 ? "" : "s"))
    .replace(/\b(LLM|API|CPU|GPU|URL|SDK|CLI|IDE|PDF|CSV|UI|UX|VM|SSD|DB|IP|OS|HTTP|HTTPS|HTML|CSS|JS|TS|ML|AI|MCP|SQL|JSON|GPT)(s?)\b/g,
      (_, acronym: string, plural: string) => [...acronym].join(" ") + plural)
    .replace(/\b(TCP|UDP|DNS|RAM|SSH|SSE|JWT|RNN|CNN|NLP|ASR|TTS|OOP|GPU|DOM|AWS|PHP)(s?)\b/g,
      (_, acronym: string, plural: string) => [...acronym].join(" ") + plural)
    .replace(/\bNode\.js\b/gi, "Node J S")
    .replace(/\b(?:NumPy)\b/g, "Num pie")
    .replace(/\bPyTorch\b/g, "Pie Torch")
    .replace(/\biOS\b/g, "i O S")
    .replace(/\b(\d+(?:\.\d+)?)%(?=\s|[.,?!)]|$)/g, "$1 percent");
}

function markdownText(node: RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  if (node.tagName === "img") return String(node.properties.alt ?? "");
  if (node.tagName === "br") return ". ";
  if (node.tagName === "input") return "";
  return node.children.map(markdownText).join(["table", "thead", "tbody", "tr"].includes(node.tagName) ? " " : "");
}

function readOverride(value: string) {
  const match = /^<!--\s*any:tts(?:\s+([a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3}))?\s*\|\s*([\s\S]{1,1700}?)\s*-->$/u.exec(value);
  return match && { language: match[1], text: match[2].trim() };
}

const narrated = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "table"]);

export function attachNarration(language: string) {
  function visit(parent: Root | Extract<RootContent, { type: "element" }>) {
    if (parent.type === "element" && ["pre", "code", "table", "svg"].includes(parent.tagName)) return;
    let override: ReturnType<typeof readOverride> = null;
    parent.children = parent.children.filter((node: RootContent) => {
      if (node.type === "raw") {
        const annotation = readOverride(node.value.trim());
        if (annotation) { override = annotation; return false; }
      }
      if (node.type === "text" && !node.value.trim()) return true;
      if (node.type === "element") {
        const leaf = node.tagName !== "li" || !node.children.some(child => child.type === "element" && ["p", "ol", "ul"].includes(child.tagName));
        if (narrated.has(node.tagName) && leaf) {
          const locale = override?.language ?? language;
          const text = override?.text || normalizeNarration(markdownText(node), locale);
          if (text) {
            node.properties.dataNarrationText = text;
            node.properties.dataNarrationLang = locale;
          }
        }
        visit(node);
      }
      override = null;
      return true;
    }) as ElementContent[];
  }
  return visit;
}

export function speechChunks(source: SpokenText[], max = 1400): SpokenText[] {
  const groups: SpokenText[] = [];
  for (const { text, language } of source) {
    const clean = text.trim();
    if (!clean) continue;
    const previous = groups.at(-1);
    if (previous?.language === language && previous.text.length + clean.length + 2 <= max) {
      previous.text += (/[.!?؟。:]$/u.test(previous.text) ? " " : ". ") + clean;
    } else groups.push({ text: clean, language });
  }
  return groups.flatMap(({ text, language }) => {
    if (text.length <= max) return [{ text, language }];
    const words = text.split(/\s+/u).filter(Boolean);
    const chunks: SpokenText[] = [];
    let line = "";
    const append = (value: string) => {
      if (line && line.length + value.length + 1 > max) {
        chunks.push({ text: line, language });
        line = "";
      }
      line = line ? line + " " + value : value;
    };
    for (const word of words) {
      if (word.length <= max) append(word);
      else {
        const characters = Array.from(word);
        const size = Math.floor(max / 2);
        for (let i = 0; i < characters.length; i += size) append(characters.slice(i, i + size).join(""));
      }
    }
    if (line) chunks.push({ text: line, language });
    return chunks;
  });
}

// A switch of language inside a sentence should not restart the player.
// Keep a browser-only language in its original position between requests.
export function groupSpeech(chunks: SpokenText[], supported: (chunk: SpokenText) => boolean) {
  const queue: (SpokenText & { segments?: SpokenText[] })[] = [];
  let parts: SpokenText[] = [];
  let length = 0;
  function flush() {
    if (!parts.length) return;
    queue.push(parts.length === 1 ? parts[0] : {
      text: parts.map(part => part.text).join(" "), language: parts[0].language, segments: parts,
    });
    parts = [];
    length = 0;
  }
  for (const chunk of chunks) {
    if (!supported(chunk)) {
      flush();
      queue.push(chunk);
      continue;
    }
    if (length + chunk.text.length > 240 || parts.length >= 12) flush();
    parts.push(chunk);
    length += chunk.text.length + 1;
  }
  flush();
  return queue;
}
