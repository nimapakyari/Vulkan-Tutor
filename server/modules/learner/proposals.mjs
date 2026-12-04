import { sendJson } from "../../http/transport.mjs";

export async function proposalRoutes({ request, response, url, store, registry, courseWorker }) {
  const match = url.pathname.match(/^\/api\/course\/([^/]+)\/proposals(?:\/([^/]+)\/(apply|dismiss))?$/);
  if (!match) return false;
  const course = store.course(decodeURIComponent(match[1]));
  if (!course) return sendJson(response, 404, { error: "Open an available course." });
  const courseId = course.id;
  if (request.method === "GET" && !match[2]) return sendJson(response, 200, { proposals: store.records.proposals(courseId) });
  if (request.method !== "POST") return false;
  if (!match[2]) {
    const evidence = store.records.evidence(courseId).filter((item) => !item.correct);
    const first = evidence[0];
    if (!first) return sendJson(response, 409, { error: "Try a practice question before asking the tutor for a course change." });
    const relevant = evidence.filter((item) => item.skill === first.skill).slice(0, 5);
    const skill = first.skill.replaceAll("-", " ").slice(0, 85);
    const lessonId = store.read(first.lessonId)?.courseId === courseId ? first.lessonId : null;
    const reason = relevant.length > 1 ? `${relevant.length} recent answers point to difficulty with ${skill}.` :
      `A recent attempt showed difficulty with ${skill}.`;
    const proposal = store.records.propose(courseId, lessonId, "Review " + skill, reason, relevant.map((item) => item.id));
    return sendJson(response, 201, { proposal });
  }
  const id = decodeURIComponent(match[2]);
  const proposal = store.records.proposals(courseId).find((item) => item.id === id);
  if (!proposal) return sendJson(response, 404, { error: "This proposal is unavailable." });
  if (match[3] === "dismiss") {
    store.records.changeProposal(courseId, id, "dismissed");
    return sendJson(response, 200, { proposals: store.records.proposals(courseId) });
  }
  if (proposal.state !== "pending") return sendJson(response, 200, { proposals: store.records.proposals(courseId) });
  const latest = store.builds.latest(courseId);
  const selection = registry.selectionFor(latest?.options, latest?.provider);
  const { build, busy } = store.builds.enqueue({
    id, courseId, question: `Teach only one lesson, "${proposal.title}". ${proposal.reason} Give a new worked example and a transfer question. Preserve the completed lessons.`,
    provider: selection.provider, options: { ...selection, lessonCount: 1, size: "auto", language: course.teachingLanguage },
    previousId: proposal.lessonId, previousActivity: null,
  }, true);
  if (busy) return sendJson(response, 409, { error: "Apply this proposal after the current build finishes." });
  store.records.changeProposal(courseId, id, "applied", build.id);
  courseWorker.wake();
  return sendJson(response, 202, { proposals: store.records.proposals(courseId), build });
}
