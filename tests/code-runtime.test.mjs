import { expect, it, vi } from "vitest";
import { codeRunRequestSchema, maxCodeSourceBytes } from "../shared/contracts/codeRuntime.ts";
import { lessonTaskParts, runnableLessonLanguage } from "../shared/practice/lessonTasks.ts";
import { compilerImages, createContainerCodeRunner } from "../server/modules/codeRunner/dockerRunner.mjs";

const out = (stdout = "", stderr = "", error = null) => ({ stdout: Buffer.from(stdout), stderr: Buffer.from(stderr), error });
const rustId = "sha256:" + "a".repeat(64);
const goId = "sha256:" + "b".repeat(64);

function localDocker(onRun, { go = true } = {}) {
  return vi.fn(async (args, options) => {
    if (args[0] === "context") return out("unix:///var/run/docker.sock\n");
    switch (args[4]) {
      case "info": return out('linux true true true true ["name=seccomp,profile=builtin"]\n');
      case "image": return args.at(-1) === compilerImages.rust ? out(rustId) : go ? out(goId) : out("", "", { code: 1 });
      case "run": return onRun(args, options);
      case "rm": return out("removed\n");
      default: throw new Error("Unexpected Docker command: " + args[4]);
    }
  });
}

it("accepts only Rust or Go source and keeps their runnable case formats compatible", () => {
  expect(codeRunRequestSchema.safeParse({ language: "rust", source: "fn main() {}" }).success).toBe(true);
  expect(codeRunRequestSchema.safeParse({ language: "go", source: "package main", image: "other" }).success).toBe(false);
  expect(codeRunRequestSchema.safeParse({ language: "sh", source: "echo a" }).success).toBe(false);
  expect(codeRunRequestSchema.safeParse({ language: "go", source: "ش".repeat(maxCodeSourceBytes) }).success).toBe(false);
  const fence = "```";
  const cases = [{ name: "One", check: 'fn main() { println!("{}", 1); }', expected: "1" },
    { name: "Two", check: 'fn main() { println!("{}", 2); }', expected: "2" }];
  const [rust, , go] = lessonTaskParts([
    fence + "task-rust", "Predict a result.", "--- starter ---", "fn value() -> i32 { 1 }",
    "--- cases ---", JSON.stringify(cases), fence, "", fence + "task-code", "language: golang", "Print a value.",
    "--- starter ---", 'package main\nimport "fmt"\nfunc main(){fmt.Println(2)}', fence,
  ].join("\n"));
  expect(rust.cases).toEqual(cases);
  expect(runnableLessonLanguage(rust)).toBe("rust");
  expect(runnableLessonLanguage(go)).toBe("go");
});

it("runs only a resolved image with fixed isolation arguments and sends source on stdin", async () => {
  const source = 'fn main() { println!("Vulkan"); }';
  const docker = localDocker((_args, options) => {
    expect(options.input).toBe(source);
    return out("Vulkan\n", "warning\n");
  }, { go: false });
  const runner = createContainerCodeRunner({ env: {}, execute: docker });
  try {
    expect((await runner.availability()).runtimes).toMatchObject({ rust: { available: true }, go: { available: false } });
    const signal = new AbortController().signal;
    await expect(runner.run({ language: "go", source: "package main" }, signal)).rejects.toMatchObject({ status: 503 });
    expect(await runner.run({ language: "rust", source }, signal)).toEqual({ status: "ok", stdout: "Vulkan\n", stderr: "warning\n" });
    const [run] = docker.mock.calls.find(([args]) => args[4] === "run");
    expect(run).toEqual(expect.arrayContaining(["--network", "none", "--read-only", "--user", "65534:65534", "--cap-drop", "ALL",
      "--security-opt", "no-new-privileges", "--pull", "never", "--log-driver", "none", "--pids-limit", "48", rustId, "rustc"]));
    expect(run).not.toContain(source);
    expect(run).not.toContain("--mount");
    expect(run).not.toContain("--volume");
    const containerName = run[run.indexOf("--name") + 1];
    expect(docker.mock.calls.at(-1)[0].slice(4)).toEqual(["rm", "--force", containerName]);
  } finally { await runner.close(); }
});

it("reports compilation, execution and output limits and removes every container", async () => {
  const results = [
    [20, "compile-error"], [21, "runtime-error"], [22, "timeout"], ["ERR_CHILD_PROCESS_STDIO_MAXBUFFER", "output-limit"],
  ];
  const docker = localDocker(() => out("", "compiler response", { code: results[0][0] }));
  const runner = createContainerCodeRunner({ env: {}, execute: docker });
  try {
    while (results.length) {
      const { status, stderr } = await runner.run({ language: "go", source: "package main" }, new AbortController().signal);
      expect(status).toBe(results.shift()[1]);
      expect(stderr).toBe("compiler response");
    }
    expect(docker.mock.calls.filter(([args]) => args[4] === "rm")).toHaveLength(4);
  } finally { await runner.close(); }
});

it("declines remote Docker hosts and can disable compiled execution without invoking Docker", async () => {
  const execute = vi.fn();
  const remote = createContainerCodeRunner({ env: { DOCKER_HOST: "ssh://remote" }, execute });
  const disabled = createContainerCodeRunner({ env: { ANY_CONTAINER_CODE: "0" }, execute });
  for (const runner of [remote, disabled]) {
    expect((await runner.availability()).runtimes).toMatchObject({ rust: { available: false }, go: { available: false } });
    await runner.close();
  }
  expect(execute).not.toHaveBeenCalled();
});
