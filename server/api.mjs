import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { ZodError } from "zod";
import { createStore, createProviderRegistry, createPracticeValidator } from "./adapters/index.mjs";
import { startCourseWorker } from "./modules/generation/engine.mjs";
import { InputError, sendJson } from "./http/transport.mjs";
import { courseRoutes } from "./modules/courses/routes.mjs";
import { generationRoutes } from "./modules/generation/routes.mjs";
import { liveRoutes } from "./modules/live/routes.mjs";
import { learnerRoutes } from "./modules/learner/routes.mjs";
import { proposalRoutes } from "./modules/learner/proposals.mjs";
import { practiceRoutes } from "./modules/practice/routes.mjs";
import { questionPracticeRoutes } from "./modules/practice/questionPractice.mjs";
import { createPracticeBuilder } from "./modules/practice/engine.mjs";
import { savedRoutes } from "./modules/saved/routes.mjs";
import { sourceRoutes } from "./modules/sources/routes.mjs";
import { englishStudyRoutes } from "./modules/subjects/english/routes.mjs";
import { programmingAssessmentRoutes } from "./modules/subjects/programming/arrayAssessment.mjs";
import { createContainerCodeRunner } from "./modules/codeRunner/dockerRunner.mjs";
import { codeRunnerRoutes } from "./modules/codeRunner/routes.mjs";
import { createVoiceRoutes, readVoiceSettings } from "./http/voiceRoutes.mjs";
import { scenePhoto } from "./modules/sources/research.mjs";

const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;
const routes = [courseRoutes, generationRoutes, liveRoutes, learnerRoutes, questionPracticeRoutes, practiceRoutes, savedRoutes, sourceRoutes, proposalRoutes,
  englishStudyRoutes, programmingAssessmentRoutes, codeRunnerRoutes];

function inside(directory, location) {
  const path = relative(directory, location);
  return path === "" || (!isAbsolute(path) && path !== ".." && !path.startsWith(".." + sep));
}

export function resolveStateDirectory(directory, stateDir) {
  const location = resolve(stateDir);
  mkdirSync(location, { recursive: true, mode: 0o700 });
  const data = realpathSync(location);
  for (const name of ["public", "dist", "dist-preview", "storybook-static", ".demo-state/builds"]) {
    const path = resolve(directory, name);
    const served = existsSync(path) ? realpathSync(path) : path;
    if (inside(served, data)) throw new Error("Set ANY_STATE_DIR outside the app’s static directories.");
  }
  return data;
}

export function createApi({ directory, stateDir = process.env.ANY_STATE_DIR, providerAdapters }) {
  const defaultState = process.env.ANY_DEMO === "1" ? join(directory, ".demo-state", "connected") : join(directory, ".any-state");
  const data = resolveStateDirectory(directory, stateDir || defaultState);
  const voiceRoutes = createVoiceRoutes(data);
  const apiRoutes = [voiceRoutes, ...routes];
  const agentDir = join(data, "agent");
  mkdirSync(agentDir, { recursive: true, mode: 0o700 });
  const store = createStore(join(data, "any.sqlite"));
  const registry = createProviderRegistry({ cwd: agentDir, usage: store.records.usage, adapters: providerAdapters });
  const validator = createPracticeValidator(directory);
  const codeRunner = createContainerCodeRunner();
  const coaching = new Map();
  const practices = new Map();
  const preparePractice = createPracticeBuilder({ store, registry, validator, practices, resolvePhoto: scenePhoto });
  const courseWorker = startCourseWorker(store, registry, preparePractice, codeRunner, async () =>
    (await readVoiceSettings(data)).playback.provider !== "off");
  const conversations = new Map();
  const interrupted = new Map();
  const pending = new Set();
  const shutdown = new AbortController();
  let closing;

  function cancelStudy(courseId) {
    for (const turn of [...practices.values(), ...conversations.values()]) {
      if (turn.courseId === courseId) turn.abort.abort();
    }
    coaching.get(courseId)?.abort();
  }

  function findActivity(lessonId, index, activityId) {
    if (typeof lessonId !== "string" || !Number.isInteger(index)) return null;
    const lesson = store.read(lessonId);
    if (!lesson) return null;
    let activity = lesson.activities[index];
    if (index === 0 && typeof activityId === "string" && activity?.id !== activityId) {
      const quiz = store.quizForActivity(lesson.id, activityId);
      activity = quiz?.activity ?? store.questionActivity(lesson.id, activityId);
    }
    return activity && (activityId === undefined || activity.id === activityId) ? { courseId: lesson.courseId, activity } : null;
  }

  async function api(request, response, next) {
    if (!request.url?.startsWith("/api/")) return next();
    const host = request.headers.host ?? "";
    const origin = request.headers.origin;
    if (!localHost.test(host) || (origin && origin !== "http://" + host) ||
        (request.method !== "GET" && origin !== "http://" + host) ||
        ["cross-site", "same-site"].includes(request.headers["sec-fetch-site"])) {
      return sendJson(response, 403, { error: "Local access only." });
    }
    if (closing) return sendJson(response, 503, { error: "Vulkan is shutting down." });

    const task = routeRequest(request, response);
    pending.add(task);
    try { await task; }
    finally { pending.delete(task); }
  }

  async function routeRequest(request, response) {
    try {
      const url = new URL(request.url, "http://localhost");
      const context = { request, response, url, store, registry, courseWorker, coaching, practices, validator, preparePractice, conversations, interrupted, findActivity, cancelStudy, codeRunner,
        shutdownSignal: shutdown.signal };
      for (const route of apiRoutes) {
        if (await route(context)) return;
      }
      sendJson(response, 404, { error: "Page not found." });
    } catch (error) {
      if (response.destroyed || response.headersSent) { response.end(); return; }
      if (error instanceof ZodError || error instanceof URIError) return sendJson(response, 400, { error: "Check your inputs and try again." });
      if (error instanceof InputError) return sendJson(response, 400, { error: error.message });
      console.error("[Vulkan] request failed:", error.name);
      sendJson(response, 500, { error: "Unable to complete this request. Try again." });
    }
  }

  api.close = () => closing ??= (async () => {
    shutdown.abort();
    for (const turn of [...practices.values(), ...conversations.values()]) turn.abort.abort();
    for (const controller of coaching.values()) controller.abort();
    await Promise.allSettled([courseWorker.close(), ...pending]);
    try { await Promise.all([registry.close(), validator.close(), codeRunner.close()]); }
    finally { store.close(); }
  })();
  return api;
}
