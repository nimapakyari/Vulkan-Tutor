import type { Element, ElementContent, Root, RootContent } from "hast";
import { groupBidi, readingDirection, textRuns, type ReadingDirection, type RunDirection } from "./bidi";

const prose = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "dt", "dd", "figcaption", "th", "td"]);
const containers = new Set(["p", "blockquote", "ul", "ol", "li", "table", "pre", "section", "div", "dl"]);

function textIn(node: Root | RootContent, includeCode = false): string {
  if (node.type === "text") return node.value;
  if (node.type !== "root" && node.type !== "element") return "";
  if (!includeCode && node.type === "element" && (node.tagName === "pre" || node.tagName === "code")) return "";
  return node.children.map((child) => textIn(child, includeCode)).join("");
}

function isolate(children: ElementContent[], base: ReadingDirection): ElementContent[] {
  const runs: { direction: RunDirection; text: string; node?: ElementContent }[] = [];
  for (const child of children) {
    if (child.type === "text") {
      runs.push(...textRuns(child.value));
    } else if (child.type === "element" && child.tagName === "code") {
      child.properties.dir = "ltr";
      const text = textIn(child, true);
      if (text.length <= 20 && !text.includes("\n")) child.properties.dataShortCode = "";
      runs.push({ direction: "ltr", text, node: child });
    } else if (child.type === "element") {
      const text = textIn(child);
      const direction = readingDirection(text, base);
      child.children = isolate(child.children, direction);
      runs.push({ direction: text ? direction : "neutral", text, node: child });
    } else {
      runs.push({ direction: "neutral", text: "", node: child });
    }
  }
  if (runs.every(({ direction }) => direction === base || direction === "neutral")) return children;
  return groupBidi(runs, base).flatMap(({ direction, runs }) => {
    const content = runs.flatMap<ElementContent>((run) => run.node ? [run.node]
      : run.text ? [{ type: "text", value: run.text }] : []);
    return direction ? [{ type: "element", tagName: "bdi", properties: { dir: direction }, children: content }] : content;
  });
}

export function lessonBidi(fallback: ReadingDirection = "ltr") {
  return (tree: Root) => {
    const mainText = tree.children.filter((node): node is Element => node.type === "element" &&
      (prose.has(node.tagName) || node.tagName === "li")).map((node) => textIn(node)).join(" ");
    const documentDirection = readingDirection(mainText, fallback);

    function visit(node: Element, inherited: ReadingDirection) {
      const { tagName } = node;
      if (tagName === "pre" || tagName === "code") {
        node.properties.dir = "ltr";
        return;
      }
      let direction = inherited;
      if (tagName === "table") {
        const header = node.children.find((child): child is Element => child.type === "element" && child.tagName === "thead");
        direction = readingDirection(textIn(header ?? node), inherited);
      } else if (tagName === "ul" || tagName === "ol") {
        const listText = textIn(node);
        const scripts = new Set(textRuns(listText).filter(({ text }) => /\p{Letter}/u.test(text)).map(({ direction }) => direction));
        if (scripts.size === 1 || inherited === "ltr") direction = readingDirection(listText, inherited);
      } else if (prose.has(tagName) || tagName === "blockquote") {
        direction = readingDirection(textIn(node), inherited);
      }

      if (prose.has(tagName) || ["blockquote", "li", "ol", "ul", "table"].includes(tagName)) {
        node.properties.dir = direction;
      }
      if (prose.has(tagName) || tagName === "li") {
        const children: ElementContent[] = [];
        let inline: ElementContent[] = [];
        for (const child of node.children) {
          if (child.type === "element" && containers.has(child.tagName)) {
            children.push(...isolate(inline, direction));
            inline = [];
            visit(child, direction);
            children.push(child);
          } else inline.push(child);
        }
        node.children = [...children, ...isolate(inline, direction)];
        return;
      }
      for (const child of node.children) if (child.type === "element") visit(child, direction);
    }

    for (const child of tree.children) if (child.type === "element") visit(child, documentDirection);
  };
}
