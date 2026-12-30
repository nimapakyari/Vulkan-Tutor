import { createContext, use, useContext, useId, useState } from "react";
import { Bookmark, Check } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ElementContent, Root, RootContent } from "hast";
import { NarrationButton, NarrationLanguage, NarrationPlayer, readNarration, selectNarrationBlock } from "./Narration";
import { attachNarration } from "./narrationText";
import { lessonBidi } from "./lessonBidi";
import type { ReadingDirection } from "./bidi";
import type { SavedCategory } from "../../../shared/contracts/study";
import { inferEnglishNotebookKind, type EnglishNotebookKind } from "../../../shared/contracts/englishNotebook";

export const LessonReferences = createContext<readonly string[]>([]);
export const LessonGlossary = createContext<{
  save: (term: string, category: SavedCategory, kind: EnglishNotebookKind, note?: string) => Promise<boolean>;
  englishNotebook?: boolean;
} | undefined>(undefined);

function nodeText(node: RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(nodeText).join("");
  return "";
}

function GlossaryCell({ node, children, ...props }: React.ComponentProps<"td"> & { node?: Extract<RootContent, { type: "element" }> }) {
  const glossary = useContext(LessonGlossary);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const category = node?.properties.dataGlossary as "vocabulary" | "structure" | undefined;
  const term = node && category ? nodeText(node).trim() : "";
  if (!term || !glossary || !category) return <td {...props}>{children}</td>;
  const { save, englishNotebook } = glossary;
  const declared = node?.properties.dataGlossaryKind;
  const kind = declared === "pattern" || declared === "sentence" ? declared : inferEnglishNotebookKind(term);
  const note = typeof node?.properties.dataGlossaryNote === "string" ? node.properties.dataGlossaryNote : undefined;
  const label = state === "saved" ? "Saved" : englishNotebook ? "Save to notebook" : "Save";
  const name = englishNotebook ? `${label}: ${term}` : `${label} ${term}`;
  return <td {...props} data-english-target={englishNotebook ? term : undefined} data-english-kind={englishNotebook ? kind : undefined}>
    <div className="glossary-cell"><span>{children}</span>
    <button type="button" className="icon-button" aria-label={name} title={label} disabled={state !== "idle"}
      onClick={async () => {
        setState("saving");
        setState(await save(term, category, kind, note) ? "saved" : "idle");
      }}>{state === "saved" ? <Check size={15} /> : <Bookmark size={15} />}</button>
  </div></td>;
}

function markGlossaryCells() {
  const columns: Record<string, "vocabulary" | "structure"> = {
    word: "vocabulary", vocabulary: "vocabulary", term: "vocabulary", collocation: "vocabulary",
    phrase: "structure", sentence: "structure", structure: "structure", pattern: "structure", form: "structure",
  };
  function visit(node: Root | RootContent) {
    if (node.type === "element" && node.tagName === "table") {
      const head = node.children.find((child) => child.type === "element" && child.tagName === "thead");
      const row = head?.type === "element" ? head.children.find((child) => child.type === "element" && child.tagName === "tr") : undefined;
      const headings = row?.type === "element" ? row.children.filter(child => child.type === "element" && child.tagName === "th") : [];
      const first = headings[0];
      const key = first ? nodeText(first).trim().toLowerCase() : "";
      if (!Object.hasOwn(columns, key)) return;
      const noteColumn = headings.findIndex(cell => /^(?:meaning|definition|use|usage|when to use|explanation)$/i.test(nodeText(cell).trim()));
      const body = node.children.find((child) => child.type === "element" && child.tagName === "tbody");
      if (body?.type !== "element") return;
      for (const row of body.children) {
        if (row.type !== "element") continue;
        const cells = row.children.filter((child) => child.type === "element" && child.tagName === "td");
        const cell = cells[0];
        if (cell?.type === "element" && nodeText(cell).trim().length <= 120) {
          cell.properties.dataGlossary = columns[key];
          if (["pattern", "structure", "form"].includes(key)) cell.properties.dataGlossaryKind = "pattern";
          else if (key === "sentence") cell.properties.dataGlossaryKind = "sentence";
          if (noteColumn > 0 && cells[noteColumn]) cell.properties.dataGlossaryNote = nodeText(cells[noteColumn]).trim().slice(0, 800);
        }
      }
      return;
    }
    if (node.type === "root" || node.type === "element") node.children.forEach(visit);
  }
  return visit;
}

function ReferenceLink({ children, href }: { children?: React.ReactNode; href?: string }) {
  const approvedUrls = useContext(LessonReferences);
  return href && (/^\/api\/course\/[\w%.-]+\/sources\/[\w-]+\?page=\d+&part=\d+$/.test(href) || approvedUrls.includes(href))
    ? <a href={href} target="_blank" rel="noreferrer">{children}</a> : <span>{children}</span>;
}

function NarratedMarkdownBlock({ tag: Tag, node, children, className, ...props }: React.HTMLAttributes<HTMLElement> & {
  tag: "p" | "h2" | "h3" | "li" | "div"; node?: Extract<RootContent, { type: "element" }>;
}) {
  const labelId = useId();
  const localePreference = useContext(NarrationLanguage);
  const language = useContext(NarrationPlayer)?.narrationEnabled && localePreference;
  const text = node?.properties.dataNarrationText;
  const locale = node?.properties.dataNarrationLang;
  if (!language || typeof text !== "string" || typeof locale !== "string") {
    return <Tag className={className} {...props}>{children}</Tag>;
  }
  const heading = Tag === "h2" || Tag === "h3";
  if (Tag === "p" || Tag === "li") {
    return <Tag {...props} className={className} data-narration-text={text} data-narration-lang={locale}>{children}</Tag>;
  }
  const revealOnSelect = heading;
  const fa = language.startsWith("fa");
  const kind = heading ? (fa ? "خواندن این بخش" : "Read this section") :
    (fa ? "خواندن این جدول" : "Read this table");
  return <Tag {...props} aria-labelledby={heading ? labelId : props["aria-labelledby"]} className={[className, heading ? "narrated-heading" : "narrated-block"].filter(Boolean).join(" ")}
    tabIndex={revealOnSelect ? -1 : props.tabIndex} data-narration-on-select={revealOnSelect ? "" : undefined}
    onClick={revealOnSelect ? selectNarrationBlock : props.onClick}
    data-narration-text={text} data-narration-lang={locale}>
    {heading ? <span id={labelId}>{children}</span> : children}
    <NarrationButton label={kind} content={button => {
      const section = heading && button.closest("[data-lesson-section]");
      return section ? readNarration(section, button.parentElement) : [{ text, language: locale }];
    }} />
  </Tag>;
}

const components: Components = {
  p: props => <NarratedMarkdownBlock tag="p" {...props} />,
  li: props => <NarratedMarkdownBlock tag="li" {...props} />,
  h1: props => <NarratedMarkdownBlock tag="h2" {...props} />,
  h2: props => <NarratedMarkdownBlock tag="h2" {...props} />,
  h3: props => <NarratedMarkdownBlock tag="h2" {...props} />,
  h4: props => <NarratedMarkdownBlock tag="h3" {...props} />,
  h5: props => <NarratedMarkdownBlock tag="h3" {...props} />,
  h6: props => <NarratedMarkdownBlock tag="h3" {...props} />,
  table: ({ node, dir, ...props }) => <NarratedMarkdownBlock tag="div" node={node} className="narration-table">
    <div className="lesson-table" dir={dir} role="region" aria-label="Lesson table" tabIndex={0}><table dir={dir} {...props} /></div>
  </NarratedMarkdownBlock>,
  th: ({ node: _node, ...props }) => <th scope="col" {...props} />,
  td: GlossaryCell,
  a: ReferenceLink,
  img: ({ alt }) => alt ? <span>{alt}</span> : null,
};

type MathPlugins = {
  remarkMath: typeof import("remark-math").default;
  rehypeKatex: typeof import("rehype-katex").default;
};

function lessonHighlights() {
  const markers = /==(?:(mint|blue|violet|amber|rose)\|)?([^=|\r\n]{1,90})==/g;
  function visit(parent: Root | Extract<RootContent, { type: "element" }>) {
    if (parent.type === "element" && ["code", "pre"].includes(parent.tagName)) return;
    parent.children = parent.children.flatMap((node): ElementContent[] => {
      if (node.type === "element") visit(node);
      if (node.type === "doctype") return [];
      if (node.type !== "text" || !node.value.includes("==")) return [node];
      const content: ElementContent[] = [];
      let cursor = 0;
      for (const match of node.value.matchAll(markers)) {
        if (!match[2].trim()) continue;
        if (match.index > cursor) content.push({ type: "text", value: node.value.slice(cursor, match.index) });
        content.push({ type: "element", tagName: "mark", properties: { dataTone: match[1] ?? "mint" },
          children: [{ type: "text", value: match[2] }] });
        cursor = match.index + match[0].length;
      }
      if (cursor < node.value.length) content.push({ type: "text", value: node.value.slice(cursor) });
      return content;
    });
  }
  return visit;
}

function protectTableHighlights(markdown: string) {
  if (!markdown.includes("==") || !markdown.includes("|")) return markdown;
  let fence = "";
  return markdown.split("\n").map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = "";
      return line;
    }
    if (fence || /^ {4}|^\t/.test(line)) return line;
    // GFM separates cells before the highlight renderer sees their inline text.
    return line.replace(/(==(?:mint|blue|violet|amber|rose))\|(?=[^=|\r\n]{1,90}==)/g, "$1\\|");
  }).join("\n");
}

let mathPlugins: Promise<MathPlugins | null> | undefined;
const loadMath = () => mathPlugins ??= Promise.all([
  import("remark-math"), import("rehype-katex"), import("katex/dist/katex.min.css"),
]).then(([remark, rehype]) => ({ remarkMath: remark.default, rehypeKatex: rehype.default })).catch(() => null);

export function LessonMarkdown({ body, direction, references }: {
  body: string; direction: ReadingDirection; references?: readonly string[];
}) {
  const text = protectTableHighlights(body).replace(/\\\((.+?)\\\)/g, (_, formula) => "$" + formula + "$")
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, formula) => "\n\n$$\n" + formula.trim() + "\n$$\n\n");
  const content = /\$\$|\$[^$\n]+\$/.test(text) ? <MathMarkdown text={text} direction={direction} /> :
    <Markdown text={text} direction={direction} />;
  return references ? <LessonReferences.Provider value={references}>{content}</LessonReferences.Provider> : content;
}

function MathMarkdown({ text, direction }: { text: string; direction: ReadingDirection }) {
  const math = use(loadMath());
  return <Markdown text={text} direction={direction} math={math} />;
}

function Markdown({ text, direction, math }: { text: string; direction: ReadingDirection; math?: MathPlugins | null }) {
  const locale = useContext(NarrationLanguage);
  const narration = locale ? [() => attachNarration(locale)] : [];
  return <ReactMarkdown skipHtml components={components}
    remarkPlugins={math ? [[remarkGfm, { singleTilde: false }], math.remarkMath] : [[remarkGfm, { singleTilde: false }]]}
    rehypePlugins={math ? [markGlossaryCells, lessonHighlights, ...narration, [lessonBidi, direction], [math.rehypeKatex, { strict: "ignore" }]]
      : [markGlossaryCells, lessonHighlights, ...narration, [lessonBidi, direction]]}>{text}</ReactMarkdown>;
}
