import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { cp, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { createServer } from "node:net";

const args = new Set(process.argv.slice(2));
const runs = Number(process.argv.find((arg) => arg.startsWith("--runs="))?.slice(7) ?? 1);
if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw new Error("Use 1 to 10 runs.");
const live = args.has("--codex");
const compare = process.argv.find(arg => arg.startsWith("--compare="))?.slice(10);
if (compare && !live) throw new Error("Baseline comparison requires --codex. The baseline has no demo provider.");
const goals = {
  IELTS: "Teach me IELTS Academic Writing Task 1 graph overviews and comparisons in exactly two lessons. I confuse 'rose by' and 'rose to'.",
  Rust: "Teach me Rust borrowing and mutable references in exactly two lessons. I understand ownership of String and Vec; start from there and include a novel compiler reasoning task.",
};
const temporary = await mkdtemp(join(tmpdir(), "any-benchmark-"));
const candidate = process.cwd();
const telemetry = resolve("scripts/codex-benchmark-usage.mjs");
const report = [];
const median = (values) => {
  const ordered = values.filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length ? ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2 : null;
};

async function freePort() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((done) => socket.close(done));
  return port;
}

async function sample(label, site, topic, question, index) {
  const stateDir = join(temporary, label + "-" + topic + "-" + index);
  const port = await freePort();
  const origin = "http://127.0.0.1:" + port;
  const usage = [];
  const child = spawn(process.execPath, ["--import", telemetry, "server/start.mjs"], {
    cwd: site, env: { ...process.env, PORT: String(port), ANY_STATE_DIR: stateDir, ANY_DEMO: live ? "0" : "1",
      ANY_CODEX_REUSE: args.has("--reuse") ? "1" : "0" }, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.setEncoding("utf8").on("data", (data) => {
    log += data;
    const lines = log.split("\n");
    log = lines.pop() ?? "";
    for (const line of lines) if (line.startsWith("[any-benchmark] ")) usage.push(JSON.parse(line.slice(16)));
  });
  child.stderr.resume();
  const closed = once(child, "exit");
  const deadline = () => AbortSignal.timeout(285_000);
  const request = async (path, data) => {
    const result = await fetch(origin + path, {
      signal: deadline(),
      ...(data && { method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(data) }),
    });
    if (!result.ok) throw new Error(path + " returned " + result.status);
    return result.json();
  };
  try {
    for (let tries = 0;; tries++) {
      try { await request("/api/bootstrap"); break; }
      catch (error) { if (tries === 100 || child.exitCode !== null) throw error; await setTimeout(100); }
    }
    const courseId = randomUUID();
    const start = performance.now();
    await request("/api/learn", { requestId: courseId, question });
    let firstLessonMs;
    let practiceStarted;
    let practice;
    let view;
    const until = Date.now() + 315_000;
    do {
      view = await request("/api/course/" + courseId);
      if (view.lesson && !practice) {
        firstLessonMs = Math.round(performance.now() - start);
        practiceStarted = performance.now();
        practice = request("/api/practice", { lessonId: view.lesson.id }).then(
          ({ activities }) => ({ practiceMs: Math.round(performance.now() - practiceStarted), practiceState: activities[0]?.validation?.state || "legacy" }),
          (error) => ({ practiceError: error.message }),
        );
      }
      if (["complete", "failed", "stopped"].includes(view.build?.state)) break;
      await setTimeout(150);
    } while (Date.now() < until);
    const exercise = await practice;
    const metrics = await request("/api/model-usage").catch(() => null);
    const row = { label, topic, run: index, firstLessonMs, lessons: view.lessons.length, build: view.build?.state,
      ...exercise, inputTokens: usage.length ? usage.reduce((sum, item) => sum + (item.inputTokens ?? 0), 0) : null,
      providerUsage: metrics?.usage, failure: view.build?.state !== "complete" || !exercise?.practiceMs || exercise.practiceState === "fallback" };
    report.push(row);
    console.log(JSON.stringify(row));
  } catch (error) {
    const row = { label, topic, run: index, failure: true, error: error.message };
    report.push(row);
    console.log(JSON.stringify(row));
  } finally {
    child.kill("SIGTERM");
    await closed;
  }
}

try {
  const sites = [[args.has("--reuse") ? "candidate-reuse" : "candidate", candidate]];
  if (compare) {
    const base = join(temporary, "baseline");
    await mkdir(base);
    const archive = join(temporary, "baseline.tar");
    execFileSync("git", ["archive", "--output", archive, compare]);
    execFileSync("tar", ["-xf", archive, "-C", base]);
    await symlink(join(candidate, "node_modules"), join(base, "node_modules"), "dir");
    await cp(join(candidate, "dist"), join(base, "dist"), { recursive: true });
    sites.unshift(["baseline", base]);
  }
  for (let run = 1; run <= runs; run++) {
    for (const [topic, goal] of Object.entries(goals)) {
      for (const [label, site] of sites) await sample(label, site, topic, goal, run);
    }
  }
  const aggregates = Object.fromEntries(sites.map(([label]) => {
    const rows = report.filter((row) => row.label === label);
    return [label, { runs: rows.length, medianFirstLessonMs: median(rows.map((row) => row.firstLessonMs)),
      medianPracticeMs: median(rows.map((row) => row.practiceMs)), medianInputTokens: median(rows.map((row) => row.inputTokens)),
      failureRate: rows.filter((row) => row.failure).length / rows.length }];
  }));
  console.log(JSON.stringify({ aggregates }, null, 2));
  if (report.some((row) => row.failure)) process.exitCode = 1;
} finally {
  await rm(temporary, { recursive: true, force: true });
}
