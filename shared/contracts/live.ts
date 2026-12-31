import { lessonAction, type LessonFlow } from "./lessonFlow.ts";
import { z } from "zod";
import { liveBoardSchema, type LiveBoardData } from "./liveBoard.ts";
import { modelSelectionSchema } from "./course.ts";

const key = z.string().trim().min(1).max(180);
const phrase = z.string().trim().min(1).max(400);
const revision = z.number().int().nonnegative();
export const liveStart = z.object({
  id: z.uuid(), goal: z.string().trim().min(1).max(3500), courseId: key.optional(), lessonId: key.optional(),
  resumeLesson: z.boolean().optional(), board: liveBoardSchema.optional(),
});
export const liveNote = z.object({
  id: z.uuid(), quote: z.string().trim().min(1).max(800), source: phrase, sentence: z.string().max(1200),
  correction: z.string().max(1200).optional(), meaning: z.string().max(600).optional(),
});
export const liveActionRecord = z.object({
  id:z.uuid(), boardId:key, stepId:key.optional(), action:z.string().trim().min(1).max(240)
});
export type LiveActionRecord=z.infer<typeof liveActionRecord>;
export const liveEdit = z.object({
  revision, board: liveBoardSchema.nullable(), draft: z.string().max(8000), scroll: z.number().min(0).max(1e7),
  notes: z.array(liveNote).max(200), preference: z.string().trim().max(400),
});
export const liveRequest = z.object({
  id: z.uuid(), revision, message: z.string().trim().min(1).max(12000), spoken: z.boolean().default(false),
  mode: z.enum(["ask","practice","example","hint","answer","advance","shorter","review","aside","fix","meaning"]), noteId:z.uuid().optional(),
  lessonAction: lessonAction.optional(),
  activity: z.object({title:key,action:z.string().trim().min(1).max(240)}).optional(),
  fromLesson: z.boolean().optional(), savedItemId:key.optional(), preview: z.boolean().optional(), model: modelSelectionSchema.partial().optional(),
});
export const liveInstruction = z.object({
  board: liveBoardSchema.nullish(), skill: z.string().trim().min(1).max(100).optional(),
  clue: phrase.optional(), finding: phrase.optional(), next: phrase.optional(), mistake: phrase.optional(),
  result: z.enum(["correct","retry","open"]).default("open"),
  pointer: phrase.optional(), correction: z.string().max(1200).optional(),
  alternative: z.string().max(10000).optional(),
});
export type LiveRequest = z.infer<typeof liveRequest>;
export type LiveEdit = z.infer<typeof liveEdit>;
export type LiveNote = z.infer<typeof liveNote>;
export type LiveEntry = { resumeLesson?: boolean; id?: string; goal?: string; courseId?: string; lessonId?: string; board?: LiveBoardData; start?: LiveRequest["mode"]; languagePractice?: boolean };
export type LiveSource = {
  title: string; url?: string; excerpt: string; sourceId?: string; page?: number; part?: number;
};
export type LiveTurn = {
  id: string; message: string; answer: string; created: number; action?: LiveRequest["lessonAction"]; stepId?: string; boardId?: string; skill?: string; finding?: string;
  mistake?: string; stage?: "assisted" | "independent" | "reviewed" | "retry" | "skipped"; sample?: string;
};
export type LiveSummary = { id: string; revision: number; goal: string; courseId?: string; lessonId?: string; updated: number; next: string; title?: string };
export type LiveSession = LiveSummary & LiveEdit & {
  flow?: LessonFlow;
  sources?: LiveSource[];
  exercises?: { id: string; title: string }[];
  turns: LiveTurn[]; depth: number; boardId?: string; prompt: string; previous?: string; alternative?: string;
  points: string[]; mistake?: string; skills: LiveTurn[]; warning?: string;
};
export type LiveEvent = { sessionId: string; turnId: string; seq: number; boardRevision: number } & (
  {kind: "preview"; payload: string} | {kind: "phrase"; payload: string} | {kind: "ready"; payload: LiveSession} | {kind: "error"; payload: string}
);
