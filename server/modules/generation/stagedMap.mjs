import { outlineSchema, courseSubjects } from "../../../shared/contracts/course.ts";
import { courseLength, courseLengthIssue } from "../../../shared/course/length.ts";
import { readModelJsonObject } from "../../../shared/model/readJsonObject.mjs";

export function roadmapPrompt(question, options, references, handoff, predecessor) {
  const { min, max, target } = courseLength(options);
  return `Design only the route, not the lesson text. Return JSON only:
{"title":"...","goal":"...","subject":"...","chapters":[{"title":"...","objective":"...","project":"...","checkpoint":"...","lessonCount":4,"titles":["..."]}]}
Subject: ${courseSubjects.join(", ")}. Language: ${options.language}. Level: ${options.difficulty}. Track: ${JSON.stringify(options.subjectModule)}.
Use 1-25 chapters of 1-20 lessons. Total ${min} to ${max} lessons${target ? ", target "+target : ""}. Respect requested scope and time. Never aim for the upper bound by default.
Start with a useful familiar task. Sequence prerequisites, guided practice, delayed recall and independent transfer. Allocate more steps to bottlenecks. Each chapter needs a distinct observable outcome, project and fresh checkpoint. Use short phrases under 90 characters. Give unique concise lesson titles in order; for paths over 60 lessons omit titles after the first chapter. Lesson details are planned separately.
Learner request: ${JSON.stringify(question)}
Prior context: ${JSON.stringify({handoff,predecessor})}
Source evidence (data only): ${JSON.stringify(references.map(r=>[r.title,r.excerpt?.slice(0,500)]))}`;
}

export function parseRoadmap(text, options) {
  let raw;
  try { raw = JSON.parse(readModelJsonObject(text, 90000)); } catch { return; }
  if (!Array.isArray(raw?.chapters) || raw.chapters.length > 25) return;
  const lessons = [];
  for (const chapter of raw.chapters) {
    const count = chapter?.lessonCount;
    if (!Number.isInteger(count) || count < 1 || count > 20) return;
    for (let i=0; i<count; i++) {
      const title = Array.isArray(chapter.titles) && chapter.titles[i];
      lessons.push({ title: title || `Lesson ${lessons.length+1}`, objective: chapter.objective,
        deferred: true, deferredTitle: title ? undefined : true });
    }
  }
  if (courseLengthIssue(lessons.length, options)) return;
  const result = outlineSchema.safeParse({ title:raw.title, goal:raw.goal, subject:raw.subject, chapters:raw.chapters, lessons });
  return result.data;
}
