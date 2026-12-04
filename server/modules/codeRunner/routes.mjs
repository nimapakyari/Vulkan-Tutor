import { codeRunRequestSchema } from "../../../shared/contracts/codeRuntime.ts";
import { readBody, responseSignal, sendJson } from "../../http/transport.mjs";
import { CodeRunnerError } from "./dockerRunner.mjs";

export async function codeRunnerRoutes({ request, response, url, codeRunner, shutdownSignal }) {
  if (request.method === "GET" && url.pathname === "/api/code-runtimes") {
    return sendJson(response, 200, await codeRunner.availability());
  }
  if (request.method !== "POST" || url.pathname !== "/api/code-run") return false;
  const input = codeRunRequestSchema.parse(await readBody(request, 200_000));
  const signal = responseSignal(response, shutdownSignal);
  try {
    return sendJson(response, 200, await codeRunner.run(input, signal));
  } catch (error) {
    if (response.destroyed) return true;
    if (signal.aborted) return sendJson(response, 503, { error: "The code run was stopped." });
    if (error instanceof CodeRunnerError) return sendJson(response, error.status, { error: error.message });
    throw error;
  }
}
