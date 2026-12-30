import { liveWorkChanged } from "../../../shared/contracts/liveBoard.ts";
import { z } from "zod";
import { liveStart, liveRequest, liveEdit, liveActionRecord } from "../../../shared/contracts/live.ts";
import { beginStream, sendJson, readBody, responseSignal } from "../../http/transport.mjs";
import { compileSceneRecipe } from "../practice/recipe.mjs";
import { liveActivity } from "./activity.mjs";
import { teach } from "./tutor.mjs";

const identity = z.object({ id: z.uuid() });
const version = z.object({ revision: z.number().int().nonnegative() });
const keyText = z.string().trim().min(1).max(180);
const stale = response => sendJson(response,409,{ error: "This session changed. Reload it before continuing." });

export async function liveRoutes({ request, response, url, store, registry, conversations, interrupted, shutdownSignal, validator }) {
  if (!url.pathname.startsWith("/api/live/")) return;
  const { method } = request;
  const live = store.live;
  if (method === "GET" && url.pathname === "/api/live/branches") {
    const courseId = keyText.parse(url.searchParams.get("courseId"));
    return sendJson(response,200,live.branches(courseId));
  }
  const root = "/api/live/sessions";
  function show(entry) {
    return entry ? sendJson(response,200,live.view(entry)) : stale(response);
  }
  if (url.pathname === root) {
    if (method === "GET") return sendJson(response,200,live.list());
    if (method !== "POST") return;
    const input = liveStart.parse(await readBody(request,96_000));
    if (input.resumeLesson && (!input.courseId || !input.lessonId)) {
      return sendJson(response,400,{error:"Choose a course and lesson to resume."});
    }
    if (input.lessonId ? !input.courseId || !store.lessonPosition(input.courseId,input.lessonId)
                       : input.courseId && !store.course(input.courseId)) {
      return sendJson(response,404,{error:"Choose a lesson in this course."});
    }
    const entry = live.start(input);
    if ((input.courseId && input.courseId !== entry.courseId) ||
        (input.lessonId && input.lessonId !== entry.lessonId)) return stale(response);
    return show(entry);
  }
  const match = url.pathname.match(/^\/api\/live\/sessions\/([\da-f-]+)(?:\/([a-z]+))?$/i);
  if (!match) return;
  const [,id,action] = match;
  const key = "live:" + id;
  const current = () => conversations.get(key);
  const entry = live.read(id);
  if (!entry) return sendJson(response,404,{error:"This session is no longer available."});
  if (!action && method === "GET") return show(entry);
  if (action === "activity") return liveActivity({request,response,url,entry,registry,store,shutdownSignal});
  if (!["DELETE","PUT","POST"].includes(method)) return;
  const body = await readBody(request,1_400_000);
  if (action === "interrupt" && method === "POST") {
    const turn = identity.parse(body);
    if (current()?.id === turn.id) current().abort.abort();
    // A fast cancellation can arrive before its turn on another connection.
    if (interrupted.size >= 256) interrupted.delete(interrupted.keys().next().value);
    interrupted.set(key+turn.id, Date.now()+60_000);
    return sendJson(response,200,{ stopped: turn.id });
  }
  const input = action === "turns" ? liveRequest.parse(body) : version.parse(body);
  if (action === "turns" && live.has(id,input.id)) {
    const send = beginStream(response);
    send({sessionId:id,turnId:input.id,seq:1,boardRevision:input.revision,kind:"ready",payload:live.view(live.read(id))});
    response.end(); return true;
  }
  if (entry.revision !== input.revision || live.read(id)?.revision !== input.revision) return stale(response);
  if (!action && method === "DELETE") {
    current()?.abort.abort();
    return live.forget(id,input.revision) ? sendJson(response,200,{removed:true}) : stale(response);
  }
  const { state } = entry;
  if (method === "PUT" && action === "checkpoint") {
    const { revision, preference, ...edit } = liveEdit.parse(body);
    if (state.board?.kind !== edit.board?.kind) return stale(response);
    if (state.board?.kind === "activity" && JSON.stringify(state.board.recipe) !== JSON.stringify(edit.board.recipe)) return stale(response);
    if (state.board?.kind === "published" && (state.board.activityId !== edit.board.activityId || state.board.version !== edit.board.version)) return stale(response);
    if (state.board?.kind === "sequence" && (JSON.stringify(state.board.answerIndices)!==JSON.stringify(edit.board.answerIndices) || state.board.explanation!==edit.board.explanation)) return stale(response);
    if (state.board?.kind === "code" && JSON.stringify(state.board.cases) !== JSON.stringify(edit.board.cases)) return stale(response);
    const actions=z.array(liveActionRecord).max(256).default([]).parse(body.actions);
    if (actions.some(event=>event.boardId!==(state.boardId ?? entry.id))) return stale(response);
    const changedWork = state.flow?.phase === "practice" && liveWorkChanged(state.board, edit.board);
    current()?.abort.abort();
    return show(live.save(entry,{...state,...edit,...(changedWork && {flow:{...state.flow,outcome:undefined,feedback:undefined}})},undefined,body.updatePreference === true ? preference : undefined,actions));
  }
  if (method !== "POST") return;
  if (action === "back") {
    const target = keyText.optional().parse(body.targetBoardId);
    const count=z.union([z.literal("code"),z.literal("root"),z.int().min(1).max(100)]).default(1).parse(body.count);
    const {stack,notes,unopened,...active} = state;
    const frames=[...stack,active];
    const index=target ? frames.findLastIndex(frame=>frame.board && (frame.boardId ?? id)===target) :
      count==="code" ? frames.findLastIndex(frame=>frame.board?.kind==="code") :
      count==="root" ? Math.max(0,frames.findLastIndex(frame=>!frame.branch && frame.board)) :
      Math.max(0,stack.length-count);
    const previous=index<0 ? live.parked(id,target) : frames[index];
    if (!previous && !target) return sendJson(response,400,{error:"This session has no code board yet."});
    if (!previous) return sendJson(response,404,{error:"This board is no longer available in this lesson."});
    if (target && index===stack.length && (state.flow?.phase==="practice" || !state.flow && !body.guided)) return show(entry);
    current()?.abort.abort();
    const anchor=!target && (typeof count==="string" || index===stack.length) && previous.anchor;
    const prompt=anchor || previous.prompt;
    const sourceTurn=anchor ? previous.anchorSourceTurn : previous.sourceTurn;
    // A parked board opens as a detour from the active question. Keep edits
    // and notes, but never leak a clue or code suggestion from another board.
    const samePractice=previous.board && (previous.boardId ?? id)===state.flow?.practiceId;
    const flow=state.flow && samePractice ? {...state.flow,phase:"practice",aside:undefined} : state.flow && previous.board ? {...state.flow,phase:"practice",practiceId:previous.boardId ?? id,aside:undefined,
      help:previous.lessonHelp ?? (previous.assisted ? 1 : 0), outcome:previous.lessonOutcome,feedback:previous.lessonFeedback} : state.flow;
    const selectedFlow=body.guided && previous.board && !flow ? {phase:"practice",steps:[],help:0,practiceId:previous.boardId ?? id} : flow;
    return show(live.save(entry,{...previous,flow:selectedFlow,prompt,sourceTurn,notes,unopened,
      stack:index<0 ? frames.slice(-16) : stack.slice(0,index)}));
  }
  if (action === "course") {
    // Conversion uses the session ID as the durable /learn request key.
    const build = store.builds.get(id);
    if (entry.courseId || !build?.options.live || build.courseId !== id || build.question !== entry.goal) return stale(response);
    return show(live.save({...entry,courseId:id},state));
  }
  if (action !== "turns") return;
  if (input.lessonAction && !entry.lessonId) return sendJson(response,400,{error:"Open a course lesson first."});
  if (input.savedItemId) {
    const saved = entry.lessonId && store.saved.get(entry.courseId,input.savedItemId);
    if (!saved || saved.lessonId !== entry.lessonId) {
      return sendJson(response,404,{error:"That saved item is unavailable. Remove it to continue."});
    }
    input.savedMaterial = {heading:saved.heading || saved.lessonTitle, excerpt:saved.excerpt.slice(0,2400)};
  }
  if (interrupted.get(key+input.id) > Date.now()) return sendJson(response,409,{error:"That reply was stopped."});
  if (current() && !current().abort.signal.aborted) return sendJson(response,409,{error:"A reply is already in progress."});
  const abort = new AbortController();
  const signal = responseSignal(response,abort.signal,shutdownSignal,AbortSignal.timeout(95_000));
  const turn = { courseId:entry.courseId,id:input.id,abort,lane:"live" };
  conversations.set(key,turn);
  const emit = beginStream(response);
  let seq = 0;
  function event(kind,payload) {
    emit({sessionId:id,turnId:input.id,seq:++seq,boardRevision:entry.revision,kind,payload});
  }
  try {
    const build = entry.courseId && store.builds.latest(entry.courseId);
    // A linked course's saved planner effort should not slow down speech.
    // Keep an explicit provider, including local endpoints. The registry checks
    // the live reasoning setting against Codex's actual model catalog.
    const settings = input.model?.provider ? input.model :
      build?.provider === "codex" ? { provider: "codex", speed: build.options.speed } : build?.options;
    const selection = registry.selectionFor(settings,build?.provider);
    const generate = (prompt,update) => registry.generate(selection,"live",prompt,update,{signal,maxOutputTokens:1700});
    const preparing = input.lessonAction==="practice" || input.lessonAction==="replace";
    const phrases = [];
    const change = await teach(store,{...live.view(entry),state},input,generate,
      text => preparing ? phrases.push(text) : event("phrase",text),signal,
      input.preview && !preparing ? text => event("preview",text) : undefined);
    if (input.lessonAction && change.state.boardId===input.id && change.state.board.kind==="activity") {
      await validator.validate(compileSceneRecipe(change.state.board.recipe),signal);
      change.state.validatedBoardId = input.id;
    }
    signal.throwIfAborted();
    if (current() === turn) {
      const updated = live.save(entry,change.state,change.turn);
      if (updated) {
        for (const text of phrases) event("phrase",text);
        event("ready",live.view(updated));
      }
      else event("error","Your work changed during the reply. Reload this session.");
    }
  } catch (error) {
    if (!abort.signal.aborted) event("error",signal.aborted ? "The reply timed out. Try again." :
      "The tutor couldn’t finish. Check your model connection and try again.");
  } finally {
    if (current() === turn) conversations.delete(key);
    response.end();
  }
  return true;
}
