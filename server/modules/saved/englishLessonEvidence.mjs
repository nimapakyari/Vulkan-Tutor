import { englishNotebookTextPresent, normalizeEnglishNotebookText, studyLanguageForCourse } from "../../../shared/contracts/englishNotebook.ts";
import { courseChapters } from "../../../shared/practice/courseChapters.ts";
import { englishLessonParts } from "../../../shared/practice/englishLessonBlocks.ts";
import { lessonSections } from "../../../shared/practice/lessonSections.ts";
import { markdownLines } from "../../../shared/practice/slots.ts";
import { englishNotebookAvailable } from "./routes.mjs";

const languageActivities = new Set(["word", "flashcards", "language-lab"]);
const highlights = /==(?:(?:mint|blue|violet|amber|rose)\\?\|)?([^=|\r\n]{1,90})==/g;
const glossaryHeaders = /^(word|vocabulary|term|collocation|phrase|sentence|structure|pattern|form)$/i;

function fromPlan(store, lesson) {
  const chapter = lesson.chapter?.id?.match(/^(.*):([1-9]\d*)$/);
  const build = chapter ? store.builds.get(chapter[1]) : store.builds.latest(lesson.courseId);
  const outline = build?.courseId === lesson.courseId ? build.outline : undefined;
  if (!outline) return [];
  const range = chapter && courseChapters(outline)[Number(chapter[2]) - 1];
  const position = range && outline.lessons[range.start + lesson.chapter.position - 1];
  if (position?.title === lesson.title) return position.learning?.languageTargets ?? [];
  const matches = outline.lessons.filter(item => item.title === lesson.title &&
    (!lesson.objective || item.objective === lesson.objective));
  return matches.length === 1 ? matches[0].learning?.languageTargets ?? [] : [];
}

export function recordCompletedEnglishLesson(store, course, lesson) {
  if (!lesson || !englishNotebookAvailable(course)) return;
  const language = studyLanguageForCourse(course);
  const entries = new Map();
  const add = (text, blockId, kind) => {
    if (typeof text !== "string" || !/\p{L}/u.test(text) || !text.trim() || text.length > 280) return;
    const key = normalizeEnglishNotebookText(text, language);
    const previous = entries.get(key);
    if (!previous || (kind && !previous.kind)) entries.set(key, { text: text.trim(), blockId, kind });
  };
  const sections = lessonSections(lesson.body).map(({ id, body }) => ({ id,
    text: markdownLines(body).filter(line => !line.inCode).map(line => line.text).join("\n"),
    patterns: englishLessonParts(body).filter(block => (block.kind === "pattern" || block.kind === "study")) }));
  for (const target of fromPlan(store, lesson)) {
    const found = sections.find(section => englishNotebookTextPresent(section.text, target, language) ||
      section.patterns.some(pattern => englishNotebookTextPresent(pattern.pattern, target, language)));
    if (found) add(target, found.id);
  }
  for (const { id, text, patterns } of sections) {
    for (const { pattern } of patterns) add(pattern, id, "pattern");
    for (const match of text.matchAll(highlights)) add(match[1], id);
    let header = "";
    let table = false;
    for (const line of text.split("\n")) {
      const cell = /^\s*\|\s*([^|]+?)\s*\|/.exec(line)?.[1];
      if (!cell) { header = ""; table = false; continue; }
      if (table) {
        const kind = /^(structure|pattern|form)$/i.test(header) ? "pattern" : /^sentence$/i.test(header) ? "sentence" : undefined;
        add(cell.replace(/[*_`~]/g, ""), id, kind);
      }
      else if (header && /^:?-{3,}:?$/.test(cell)) table = true;
      else header = glossaryHeaders.test(cell) ? cell : "";
    }
  }
  for (const [index, activity] of lesson.activities.entries()) {
    const recipe = activity.recipe;
    if (activity.validation?.state !== "verified" || !languageActivities.has(recipe?.kind)) continue;
    add(recipe.term, `activity-${index}`);
    for (const bookmark of recipe.bookmarks ?? []) add(bookmark?.term, `activity-${index}`);
  }
  if (entries.size) store.saved.english.encounter(course, lesson, [...entries.values()].slice(0, 24));
}
