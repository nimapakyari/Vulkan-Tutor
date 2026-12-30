import { createHash } from "node:crypto";
import { coachMessageSchema } from "../../../shared/contracts/study.ts";
import { modelSelectionSchema } from "../../../shared/contracts/course.ts";
import { readBody, responseSignal, sendJson } from "../../http/transport.mjs";
import { isInteractionAvailable } from "../practice/interactionAvailability.mjs";
import { compileSceneRecipe } from "../practice/recipe.mjs";
import { buildCoachPrompt, readCoaching } from "../practice/coach.mjs";

// A bookmark can outlive a deployment. Compile the board the learner is
// actually on, using this installation's supported recipes and local assets.
export const publishedVersion = activity => createHash("sha256").update(activity.html).digest("hex");

export async function liveActivity({request,response,url,entry,registry,store,shutdownSignal}) {
  const {board,boardId} = entry.state;
  if (!["published","activity"].includes(board?.kind) || (boardId ?? entry.id) !== url.searchParams.get("boardId")) {
    return sendJson(response,409,{error:"This activity changed. Reload your session to continue."});
  }
  let activity;
  if (board.kind === "published") {
    const lesson=store.read(entry.lessonId);
    activity=lesson?.courseId===entry.courseId && lesson.activities.find((a,i)=>(a.id ?? String(i))===board.activityId);
    if (!activity || publishedVersion(activity)!==board.version) return sendJson(response,409,{error:"This exercise was revised. Ask for another exercise to continue."});
  } else {
    if (!isInteractionAvailable(board.recipe.kind)) return sendJson(response,404,{error:"This exercise is unavailable. Ask for another example."});
    activity=compileSceneRecipe(board.recipe);
    if (entry.state.validatedBoardId === boardId) activity.validation = {state:"verified",keyCheck:"scene"};
  }
  if (request.method === "GET") return sendJson(response,200,activity);
  if (request.method !== "POST") return;
  // Only an explicit request for open-ended feedback needs a model call.
  const body = await readBody(request,64_000);
  const assessment = coachMessageSchema.parse(body);
  const model = modelSelectionSchema.partial().optional().parse(body.model);
  const task = assessment.writing && activity.recipe?.task1;
  if (task) Object.assign(assessment,{prompt:task.prompt,chart:task.chart,rubric:task.criteria.join("\n"),
    writing:{...assessment.writing,focus:"task1"}});
  const build = entry.courseId && store.builds.latest(entry.courseId);
  const selection = registry.selectionFor(model ?? build?.options,build?.provider);
  const signal = responseSignal(response,shutdownSignal,AbortSignal.timeout(90_000));
  const prompt = buildCoachPrompt({course:{title:entry.goal,language:"en"}},assessment);
  const raw = await registry.generate(selection,"coach",prompt,()=>{},{signal,maxOutputTokens:assessment.writing ? 1600 : 500});
  signal.throwIfAborted();
  return sendJson(response,200,readCoaching(raw,assessment.writing ? assessment.answer : undefined));
}
