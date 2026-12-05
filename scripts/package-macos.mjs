import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { cp, mkdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const arch = process.argv[2] ?? process.arch;
const runtimes = {
  arm64: "4826b81554389e505b393282725544a0dbf3604701d6a1f3701810632200c017",
  x64: "8013a7c72370838f725c1bd38ca6929b80c55feec57a0503b0eae0ed979558b0",
};
if (process.platform !== "darwin" || !Object.hasOwn(runtimes, arch)) {
  throw new Error("Build on macOS and choose arm64 or x64.");
}

const run = (file, args, capture = false) => execFileSync(file, args, {
  cwd: root, encoding: "utf8", stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
});
const digest = async (path) => {
  const hash = createHash("sha256");
  for await (const data of createReadStream(path)) hash.update(data);
  return hash.digest("hex");
};

const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const work = join(root, ".demo-state", "desktop");
const output = join(work, "release");
const cache = join(work, "cache");
const staging = join(work, "stage-" + arch);
const distribution = join(staging, "dmg");
const bundle = join(distribution, "Vulkan Tutor.app");
const contents = join(bundle, "Contents");
const resources = join(contents, "Resources");
const runtime = join(resources, "vulkan");
const assets = join(root, "desktop", "macos");
const nodeArchiveName = "node-v24.23.0-darwin-" + arch;
const archive = join(cache, nodeArchiveName + ".tar.xz");
const disk = join(output, "Vulkan-Tutor-" + version + "-macOS-" + arch + ".dmg");

await rm(staging, { force: true, recursive: true });
await Promise.all([mkdir(join(resources, "bin"), { recursive: true }), mkdir(join(contents, "MacOS"), { recursive: true }),
  mkdir(cache, { recursive: true }), mkdir(output, { recursive: true }), mkdir(runtime, { recursive: true })]);
if (await digest(archive).catch(() => "") !== runtimes[arch]) {
  const temporary = archive + ".download";
  try {
    run("curl", ["--fail", "--silent", "--show-error", "--location", "--retry", "2", "--max-time", "360",
      "https://nodejs.org/dist/v24.23.0/" + basename(archive), "--output", temporary]);
    if (await digest(temporary) !== runtimes[arch]) throw new Error("The Node.js archive checksum differs from the pinned release.");
    await rename(temporary, archive);
  } finally {
    await rm(temporary, { force: true });
  }
}
run("tar", ["-xJf", archive, "-C", resources, "--strip-components", "1", nodeArchiveName + "/bin/node", nodeArchiveName + "/LICENSE"]);
await rename(join(resources, "LICENSE"), join(resources, "Node-License.txt"));

const bundles = ["dist", "server", "shared", "package.json", "LICENSE", "src/theme.css", "public/activity-libs", "public/lesson-media"];
for (const path of bundles) {
  const destination = join(runtime, path);
  await mkdir(dirname(destination), { recursive: true });
  await cp(join(root, path), destination, { recursive: true });
}
// npm lists nested runtime dependencies as separate paths. Copy each package once from the installed lockfile tree.
const modules = resolve(root, "node_modules") + sep;
const dependencies = run("npm", ["ls", "--all", "--omit=dev", "--parseable"], true).split("\n");
for (const source of dependencies.filter(path => path.startsWith(modules)).sort()) {
  const destination = join(runtime, relative(root, source));
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination, { recursive: true, dereference: true, filter: entry => entry === source || basename(entry) !== "node_modules" });
}

await cp(join(assets, "Info.plist"), join(contents, "Info.plist"));
for (const key of ["CFBundleShortVersionString", "CFBundleVersion"]) {
  run("/usr/libexec/PlistBuddy", ["-c", "Set :" + key + " " + version, join(contents, "Info.plist")]);
}
run("swiftc", ["-O", "-target", (arch === "arm64" ? "arm64" : "x86_64") + "-apple-macos13.5",
  "-o", join(contents, "MacOS", "VulkanTutor"), join(assets, "main.swift")]);
const iconset = join(staging, "Vulkan.iconset");
run("swift", [join(assets, "MakeIcon.swift"), iconset, join(root, "public", "vulkan-mark.png")]);
run("iconutil", ["-c", "icns", iconset, "-o", join(resources, "Vulkan.icns")]);
await symlink("/Applications", join(distribution, "Applications"));

const identity = process.env.VULKAN_SIGN_IDENTITY || "-";
const notary = process.env.VULKAN_NOTARY_PROFILE;
if (notary && identity === "-") throw new Error("Notarization requires a Developer ID signing identity.");
run("codesign", ["--force", "--sign", identity, ...(identity === "-" ? [] : ["--timestamp", "--options", "runtime"]), bundle]);
run("codesign", ["--verify", "--deep", "--strict", bundle]);
await cp(join(resources, "Vulkan.icns"), join(distribution, ".VolumeIcon.icns"));
const writableDisk = join(staging, "Vulkan-writable.dmg");
const mount = join(staging, "volume");
await mkdir(mount);
try {
  run("hdiutil", ["create", "-volname", "Vulkan Tutor", "-srcfolder", distribution, "-format", "UDRW", writableDisk]);
  run("hdiutil", ["attach", writableDisk, "-nobrowse", "-mountpoint", mount]);
  try {
    run("xcrun", ["SetFile", "-a", "C", mount]);
  } finally {
    run("hdiutil", ["detach", mount]);
  }
  run("hdiutil", ["convert", writableDisk, "-format", "UDZO", "-ov", "-o", disk]);
} finally {
  await rm(writableDisk, { force: true });
}
if (identity !== "-") run("codesign", ["--force", "--sign", identity, "--timestamp", disk]);
if (notary) {
  run("xcrun", ["notarytool", "submit", disk, "--keychain-profile", notary, "--wait"]);
  run("xcrun", ["stapler", "staple", disk]);
  run("xcrun", ["stapler", "validate", disk]);
}
await writeFile(disk + ".sha256", await digest(disk) + "  " + basename(disk) + "\n");
console.log(disk);
