import { z } from "zod";
import { liveStart, liveRequest, liveEdit } from "../../../shared/contracts/live.ts";
import { beginStream, sendJson, readBody, responseSignal } from "../../http/transport.mjs";
import { teach } from "./tutor.mjs";

const identity = z.object({ id: z.uuid() });
const version = z.object({ revision: z.number().int().nonnegative() });
const stale = response => sendJson(response,409,{ error: "This session changed. Reload it before continuing." });

export async function liveRoutes({ request, response, url, store, registry, conversations, interrupted, shutdownSignal }) {
  if (!url.pathname.startsWith("/api/live/sessions")) return;
  const { method } = request;
  const live = store.live;
  const root = "/api/live/sessions";
  function show(entry) {
    return entry ? sendJson(response,200,live.view(entry)) : stale(response);
  }
  if (url.pathname === root) {
    if (method === "GET") return sendJson(response,200,live.list());
    if (method !== "POST") return;
    const input = liveStart.parse(await readBody(request,96_000));
    if ((input.courseId && !store.course(input.courseId)) ||
        (input.lessonId && (!input.courseId || store.read(input.lessonId)?.courseId !== input.courseId))) {
      return sendJson(response,404,{error:"Choose a lesson in this course."});
    }
    const entry = live.start(input);
    if (input.courseId && input.courseId !== entry.courseId) return stale(response);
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
    current()?.abort.abort();
    return show(live.save(entry,{...state,...edit},undefined,body.updatePreference === true ? preference : undefined));
  }
  if (method !== "POST") return;
  if (action === "back") {
    const count=z.union([z.literal("code"),z.literal("root"),z.int().min(1).max(100)]).default(1).parse(body.count);
    const frames=[...state.stack,state];
    const index=count==="code" ? frames.findLastIndex(frame=>frame.board?.kind==="code") :
      count==="root" ? Math.max(0,frames.findLastIndex(frame=>!frame.branch && frame.board)) :
      Math.max(0,state.stack.length-count);
    if (index<0) return sendJson(response,400,{error:"This session has no code board yet."});
    current()?.abort.abort();
    const previous=frames[index];
    const prompt=typeof count==="string" || index===state.stack.length ? previous.anchor || previous.prompt : previous.prompt;
    return show(live.save(entry,{...state,...previous,prompt,warning:undefined,stack:state.stack.slice(0,index)}));
  }
  if (action === "course") {
    // Conversion uses the session ID as the durable /learn request key.
    const build = store.builds.get(id);
    if (entry.courseId || !build?.options.live || build.courseId !== id || build.question !== entry.goal) return stale(response);
    return show(live.save({...entry,courseId:id},state));
  }
  if (action !== "turns") return;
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
    const settings = input.model?.provider ? input.model : build?.options;
    let selection = registry.selectionFor(settings,build?.provider);
    if (!settings?.effort && selection?.provider === "codex") {
      // Prefer a short live turn when supported, respecting explicit model settings.
      try { selection = registry.selectionFor({...selection,effort:"low"}); } catch { /* Keep this model's supported default. */ }
    }
    const generate = (prompt,update) => registry.generate(selection,"live",prompt,update,{signal,maxOutputTokens:1700});
    const change = await teach(store,{...live.view(entry),state},input,generate,text => event("phrase",text),signal);
    signal.throwIfAborted();
    if (current() === turn) {
      const updated = live.save(entry,change.state,change.turn);
      if (updated) event("ready",live.view(updated));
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
