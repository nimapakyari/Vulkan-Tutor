import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createServer } from "node:net";
import { setTimeout as pause } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { isScenePlot } from "../shared/contracts/sceneSpec.ts";

const panel = {
  language: "Teach an English learner who writes simple sentences to combine a concession with a supported claim. Use a new workplace example and a short rewrite with feedback.",
  programming: "Teach JavaScript zero-based array boundaries to a beginner with an editable example, a normal test and an empty-array test.",
  art: "Teach how to follow sightlines and repeated color in Van Gogh’s The Bedroom of 1889. Distinguish an observed detail from its interpretation.",
  history: "Teach how wind-tunnel measurements changed the Wright brothers’ design decisions between 1900 and 1903. Contrast evidence from a glider trial and a wind-tunnel test.",
  perfumery: "Teach proportional reasoning for a fictional perfume trial using three abstract accords. Compare a 10 g and 20 g batch while preserving a 50:30:20 ratio.",
  sewing: "Teach seam allowance on a simple rectangular fabric pocket. Draw the cut and stitch lines and calculate the cut width for a 12 cm finished width.",
  sport: "Explain the takeoff and finishing footwork for a beginner’s right-handed basketball layup. Use a sourced footwork sequence and clearly label the takeoff foot.",
  astronomy: "Explain why the Moon shows different phases using Sun–Earth–Moon geometry. Include a prediction that distinguishes phases from eclipses.",
};
const compositionPanel = {
  rings: "Teach why Saturn's rings can look almost edge-on. Let the student change the ring tilt against a fixed viewpoint and check a measurable prediction.",
  stitching: "Teach how a running stitch differs on the front and back of fabric. Let the learner draw a stitch path on a grid, flip the fabric and inspect what that same path looks like.",
  linkage: "Teach how a simple inspection-arm linkage moves. Let the learner see its articulated joints from different viewpoints and change the angle between two links while checking a numeric prediction.",
  cutaway: "Teach why a double-wall insulated drink container has a gap. Use a readable 3D cutaway whose opening can change so the learner can compare the section with the assembled shape.",
  linked: "Teach how far an ideal cable drum of radius 2 cm pays out line. Connect its 3D motion to a length-versus-angle graph and a numeric length readout while the learner varies the angle.",
  signal: "Teach a beginner how a sinusoidal signal differs after adding a phase delay. Let the student change the delay and compare the displacement against the unchanged wave on one diagram.",
};
const args = process.argv.slice(2);
const quick = args.includes("--quick");
const prompts = quick ? {
  programming: panel.programming,
  language: panel.language,
  art: "Teach a beginner how neighboring colors change the perceived brightness of one paint swatch. Let me test it.",
} : args.includes("--composed") ? compositionPanel : panel;
const topics = args.find(arg => arg.startsWith("--topics="))?.slice(9).split(",") ?? Object.keys(prompts);
if (topics.some(topic => !Object.hasOwn(prompts, topic))) throw new Error("Unknown evaluation topic.");
const live = args.includes("--live");
const planOnly = args.includes("--plan-only");
const selection = live ? { provider: "codex", model: "gpt-6.2-sol", effort: quick ? "low" : "medium", research: !quick } : { research: false };
const state = await mkdtemp(join(tmpdir(), "vulkan-evaluation-"));
const socket = createServer().listen(0, "127.0.0.1");
await once(socket, "listening");
const port = socket.address().port;
await new Promise(done => socket.close(done));
const origin = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, ["--import", resolve("scripts/codex-benchmark-usage.mjs"), "server/start.mjs"], {
  env: { ...process.env, PORT: String(port), ANY_STATE_DIR: state, ANY_DEMO: live ? "0" : "1", ANY_CODEX_REUSE: "0" },
  stdio: ["ignore", "pipe", "ignore"],
});
const closed = once(child, "exit");
const usage = [];
let buffer = "";
child.stdout.setEncoding("utf8").on("data", chunk => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) if (line.startsWith("[any-benchmark] ")) usage.push(JSON.parse(line.slice(16)));
});

async function request(path, data) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(100_000), ...(data && {
    method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(data),
  }) });
  if (!response.ok) throw new Error(path + " returned " + response.status + " " + await response.text());
  return response.json();
}

try {
  for (let attempt = 0;; attempt++) {
    try { await request("/api/bootstrap"); break; }
    catch (error) { if (attempt === 60 || child.exitCode !== null) throw error; await pause(150); }
  }
  for (const topic of topics) {
    const prompt = (planOnly ? "Plan exactly three lessons with a worked model, guided practice and a new application. " : "Create exactly one complete lesson. ") + prompts[topic];
    const turn = usage.length;
    const start = performance.now();
    try {
      if (planOnly) {
        const { outline } = await request("/api/course-plans", { question: prompt, options: selection });
        console.log(JSON.stringify({ topic, prompt, mode: live ? "live-plan" : "fixture-plan", selection,
          state: "complete", totalMs: Math.round(performance.now() - start), providerTurns: usage.slice(turn),
          plan: outline.lessons, references: outline.references?.map(({ title, url, image }) => ({ title, url, image })), research: outline.research }));
        continue;
      }
      const requestId = crypto.randomUUID();
      await request("/api/learn", { requestId, question: prompt, options: { ...selection, buildAll: true } });
      let view;
      let firstLessonMs;
      let verifiedMs;
      do {
        view = await request("/api/course/" + requestId);
        if (view.lesson) firstLessonMs ??= Math.round(performance.now() - start);
        if (view.lesson?.activities.some(activity => activity.validation?.state === "verified")) verifiedMs ??= Math.round(performance.now() - start);
        if (["complete", "failed", "stopped"].includes(view.build?.state)) break;
        await pause(250);
      } while (performance.now() - start < 240_000);
      const lessonArtifacts = [];
      const database = new DatabaseSync(join(state, "any.sqlite"), { readOnly: true });
      try {
        const scenePlan = database.prepare("SELECT scene_plan FROM lessons WHERE id = ?");
        for (const { id } of [...view.lessons].reverse()) {
          const { lesson } = await request("/api/course/" + requestId + "?lesson=" + encodeURIComponent(id));
          if (lesson) lessonArtifacts.push({ title: lesson.title, body: lesson.body,
            draft: JSON.parse(scenePlan.get(id)?.scene_plan ?? "null"),
            activities: lesson.activities.map(activity => ({
              kind: activity.recipe?.kind ?? (activity.scene ? "scene-engine" : "custom"), title: activity.title,
              medium: activity.scene?.medium, experience: activity.scene?.experience, renderer: activity.validation?.renderer,
              sceneNodes: activity.scene?.spec.nodes.length, verified: activity.validation?.state === "verified",
              plots: activity.scene?.spec.nodes.filter(isScenePlot).map(node => ({ id: node.id, binding: node.binding, cursor: node.cursor })),
              measurements: activity.scene?.spec.measurements?.map(({ id, unit }) => ({ id, unit })),
            })) });
        }
      } finally { database.close(); }
      console.log(JSON.stringify({ topic, prompt, mode: live ? "live" : "fixture", selection, state: view.build?.state,
        firstLessonMs, verifiedMs, totalMs: Math.round(performance.now() - start), providerTurns: usage.slice(turn),
        plan: view.build?.outline?.lessons, references: view.references?.map(({ title, url, image }) => ({ title, url, image })),
        research: view.build?.outline?.research, lessons: lessonArtifacts }));
    } catch (error) {
      console.log(JSON.stringify({ topic, prompt, selection, error: error.message }));
      process.exitCode = 1;
    }
  }
} finally {
  child.kill("SIGTERM");
  await closed;
  await rm(state, { recursive: true, force: true });
}
