import { isActivityLibrary, type ActivityLibrary } from "../../../shared/practice/libraries";

const bundles = new Map<ActivityLibrary, Promise<string>>();

function load(name: ActivityLibrary) {
  const cached = bundles.get(name);
  if (cached) return cached;
  const promise = fetch("/activity-libs/" + name + ".js", { signal: AbortSignal.timeout(8000) }).then((response) => {
    if (!response.ok || !response.headers.get("content-type")?.includes("javascript")) {
      throw new Error("Unable to load " + name + ".");
    }
    return response.text();
  }).catch((error) => {
    bundles.delete(name);
    throw error;
  });
  bundles.set(name, promise);
  return promise;
}

export async function loadActivityLibraries(key: string) {
  const names = key.split(",");
  if (!names.every(isActivityLibrary)) throw new Error("Unknown activity tool.");
  const fallback = names.includes("composed");
  return Promise.all(names.map(name => fallback && name === "three" ? load(name).catch(() => "") : load(name)));
}
