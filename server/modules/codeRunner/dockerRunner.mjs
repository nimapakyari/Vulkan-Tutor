import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { containerCodeLanguages } from "../../../shared/contracts/codeRuntime.ts";

export const compilerImages = Object.freeze({
  rust: "docker.io/library/rust:1.100.1-alpine3.24@sha256:18f976945a72e7862f00f6aa3b3c96e4abb0db4316dbb098498b0eb1b936c915",
  go: "docker.io/library/golang:1.27.4-alpine3.24@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280",
});

const languages = {
  rust: { name: "Rust", source: "main.rs", compile: ["rustc", "--edition=2024", "/tmp/main.rs", "-o", "/tmp/program"] },
  go: { name: "Go", source: "main.go", compile: ["go", "build", "-buildvcs=false", "-o", "/tmp/program", "/tmp/main.go"],
    env: { CGO_ENABLED: "0", GOCACHE: "/tmp/cache", GOMODCACHE: "/tmp/mod", GOPATH: "/tmp/go", GOPROXY: "off", GOSUMDB: "off", GOTOOLCHAIN: "local" } },
};

const outputBytes = 16_000;
const executionTimeout = 40_000;
const availabilityLifetime = 10_000;
const maxRuns = 2;
const launch = `
umask 077
cd /tmp
source_file="$1"
shift
cat > "$source_file"
timeout -s KILL 28 "$@" || case $? in 124|137|143) exit 22;; *) exit 20;; esac
timeout -s KILL 5 /tmp/program || case $? in 124|137|143) exit 22;; *) exit 21;; esac
`;

export class CodeRunnerError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function executeDocker(args, { input, signal, timeout = 4_000, maxBuffer = 4_000, env } = {}) {
  return new Promise(resolve => {
    const child = execFile("docker", args, { env, signal, timeout, maxBuffer, encoding: "buffer", windowsHide: true,
      killSignal: "SIGKILL" }, (error, stdout, stderr) => resolve({ error, stdout, stderr }));
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
  });
}

function runArgs(name, language, image) {
  const { source, compile, env } = languages[language];
  const settings = { HOME: "/tmp", TMPDIR: "/tmp", ...env };
  return ["run", "--name", name, "--rm", "--interactive", "--init", "--pull", "never",
    "--network", "none", "--read-only", "--tmpfs", "/tmp:rw,exec,nosuid,nodev,size=256m,mode=1777", "--shm-size", "16m",
    "--user", "65534:65534", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
    "--pids-limit", "48", "--memory", "768m", "--memory-swap", "768m", "--cpus", "1",
    "--ulimit", "nofile=256:256", "--ulimit", "core=0:0", "--log-driver", "none",
    "--no-healthcheck", "--entrypoint", "/bin/sh",
    ...Object.entries(settings).flatMap(([key, value]) => ["--env", `${key}=${value}`]),
    image, "-eu", "-c", launch, "vulkan-runner", source, ...compile];
}

function availableRuntimes(reason) {
  return Object.fromEntries(containerCodeLanguages.map(language => [language, { available: false, reason }]));
}

export function createContainerCodeRunner({ env = process.env, execute = executeDocker } = {}) {
  let configDirectory;
  let lastProbe;
  let active = 0;
  const cliEnv = Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith("DOCKER_")));

  async function inspect() {
    if (env.ANY_CONTAINER_CODE === "0") {
      return { runtimes: availableRuntimes("Compiled code execution is disabled in this workspace.") };
    }
    const configuredHost = env.DOCKER_CONTEXT ? undefined : env.DOCKER_HOST || undefined;
    const context = configuredHost ? null : await execute(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], { env });
    const host = configuredHost ?? context.stdout.toString("utf8").trim();
    if (context?.error || !/^(?:unix:\/\/\/|npipe:\/\/\/\.\/pipe\/)/u.test(host)) {
      return { runtimes: availableRuntimes("Start a local Docker engine to run Rust or Go.") };
    }
    configDirectory ??= mkdtemp(join(tmpdir(), "vulkan-code-docker-"));
    const directory = await configDirectory;
    const docker = (args, options) => execute(["--config", directory, "--host", host, ...args], { ...options, env: cliEnv });
    const engine = await docker(["info", "--format", "{{.OSType}} {{.MemoryLimit}} {{.PidsLimit}} {{.CPUCfsQuota}} {{.SwapLimit}} {{json .SecurityOptions}}"]);
    if (engine.error || !/^linux true true true true \[/u.test(engine.stdout.toString("utf8")) ||
        !/"name=seccomp,profile=builtin"/u.test(engine.stdout.toString("utf8"))) {
      return { runtimes: availableRuntimes("Start a local Linux Docker engine with default seccomp and resource limits enabled.") };
    }
    const imageIds = {};
    const entries = await Promise.all(containerCodeLanguages.map(async language => {
      const { error, stdout } = await docker(["image", "inspect", "--format", "{{.Id}}", compilerImages[language]]);
      const id = stdout.toString("utf8").trim();
      if (!error && /^sha256:[a-f0-9]{64}$/u.test(id)) {
        imageIds[language] = id;
        return [language, { available: true }];
      }
      return [language, { available: false, reason: `The ${languages[language].name} compiler image is missing. Install the pinned image on this machine.` }];
    }));
    return { docker, imageIds, runtimes: Object.fromEntries(entries) };
  }

  function probe() {
    if (!lastProbe || Date.now() >= lastProbe.until) {
      const data = inspect().catch(() => ({ runtimes: availableRuntimes("Local Docker is unavailable.") }));
      lastProbe = { until: Date.now() + availabilityLifetime, data };
    }
    return lastProbe.data;
  }

  async function run({ language, source }, signal) {
    const { docker, imageIds, runtimes } = await probe();
    signal.throwIfAborted();
    if (!runtimes[language]?.available) throw new CodeRunnerError(503, runtimes[language]?.reason ?? "This runtime is unavailable.");
    if (active >= maxRuns) throw new CodeRunnerError(429, "Code runners are busy. Try again in a moment.");
    active++;
    const name = "vulkan-code-" + randomUUID();
    try {
      const { error, stdout, stderr } = await docker(runArgs(name, language, imageIds[language]), {
        input: source, signal, timeout: executionTimeout, maxBuffer: outputBytes,
      });
      signal.throwIfAborted();
      const truncated = stdout.length + stderr.length > outputBytes || error?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER";
      const status = truncated ? "output-limit" : !error ? "ok" : error.code === 20 ? "compile-error" : error.code === 21 ? "runtime-error" :
        error.code === 22 || error.killed && error.code == null ? "timeout" : undefined;
      if (!status) {
        lastProbe = undefined;
        throw new CodeRunnerError(503, "The local compiler could not run. Check Docker and try again.");
      }
      const out = stdout.subarray(0, outputBytes);
      return { status, stdout: out.toString("utf8"), stderr: stderr.subarray(0, outputBytes - out.length).toString("utf8") };
    } finally {
      try { await docker(["rm", "--force", name]); }
      finally { active--; }
    }
  }

  return {
    availability: async () => ({ runtimes: (await probe()).runtimes }), run,
    async languagesFor(topic) {
      const rust = /\brust\b|(?:زبان|با)\s+راست/iu.test(topic);
      const go = /\bGo\b/u.test(topic) || /\b(?:golang|go (?:language|programming|compiler)|(?:learn|teach) go(?=$|[.!?]))\b|گولنگ/iu.test(topic);
      if (!rust && !go) return [];
      const { runtimes } = await probe();
      return containerCodeLanguages.filter(language => (language === "rust" ? rust : go) && runtimes[language].available);
    },
    close: async () => { if (configDirectory) await rm(await configDirectory, { recursive: true, force: true }); },
  };
}
