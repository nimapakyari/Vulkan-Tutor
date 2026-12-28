import { maxCodeSourceBytes, type CodeRunResult, type RunnableCodeLanguage } from "../../../shared/contracts/codeRuntime";
import { json, post } from "../../app/apiClient";

export async function runLessonCode(language: RunnableCodeLanguage, source: string, signal: AbortSignal, check?: string): Promise<CodeRunResult> {
  const combined = check ? source + "\n\n" + check : source;
  if (new TextEncoder().encode(combined).byteLength > maxCodeSourceBytes) throw new Error("This code is too large to run. Shorten it and try again.");
  if (language === "sql") return runBrowserCode(language, source, signal, check);
  source = combined;
  if (language === "python" || language === "javascript") {
    return runBrowserCode(language, source, signal);
  }
  return json<CodeRunResult>("/api/code-run", post({ language, source }, signal));
}

// The opaque iframe owns the browser worker and gives it no access to the app or its storage.
const files = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "pyodide-lock.json", "python_stdlib.zip"];
let assets: Promise<Blob[]> | undefined;
function pythonAssets() {
  assets ??= Promise.all(files.map(async file => {
    const response = await fetch("/python-runtime/" + file);
    if (!response.ok) throw new Error("Could not load the Python runtime.");
    return response.blob();
  })).catch(reason => { assets = undefined; throw reason; });
  return assets;
}

async function runBrowserCode(language: "python" | "javascript" | "sql", source: string, signal: AbortSignal, check?: string): Promise<CodeRunResult> {
  const blobs = language === "python" ? await pythonAssets() : [];
  const capture = `
    const result = {status:"ok",stdout:"",stderr:""};
    const append = channel => (...args) => {
      const line = args.map(String).join(" ") + "\\n";
      if (result[channel].length + line.length > 8000) result.status = "output-limit";
      result[channel] += line.slice(0, Math.max(0, 8000 - result[channel].length));
    };
    const stdout = append("stdout"), stderr = append("stderr");
    const runtimeError = error => { stderr(String(error)); result.status = "runtime-error"; };
  `;
  const workerSource = language === "sql" ? await (await import("./sqlRuntime")).sqlWorker(capture, blobs) : language === "python" ? `
    self.onmessage = async ({data}) => {
      ${capture}
      try {
        const [loader, glue, wasm, lock, stdlib] = data.blobs;
        const moduleURL = blob => URL.createObjectURL(new Blob([blob], {type:"text/javascript"}));
        const { loadPyodide } = await import(moduleURL(loader));
        const { default: createModule } = await import(moduleURL(glue));
        const base = "https://runtime.invalid/";
        self.fetch = async input => {
          const url = typeof input === "string" ? input : input.url ?? String(input);
          if (url === base + "pyodide.asm.wasm") return new Response(wasm, {headers:{"Content-Type":"application/wasm"}});
          if (url === base + "python_stdlib.zip") return new Response(stdlib);
          throw new Error("Runtime resource unavailable.");
        };
        const py = await loadPyodide({
          indexURL:base, packageBaseUrl:base, lockFileContents:await lock.text(),
          createPyodideModule:createModule,
          stdout, stderr, stdin:()=>null
        });
        await py.runPythonAsync(data.source);
      } catch (error) { runtimeError(error); }
      self.postMessage(result);
    };
  ` : `
    self.onmessage = async ({data}) => {
      ${capture}
      console.log = stdout;
      console.error = console.warn = stderr;
      try { await import(URL.createObjectURL(new Blob([data.source], {type:"text/javascript"}))); }
      catch (error) { runtimeError(error); }
      self.postMessage(result);
    };
  `;
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.setAttribute("sandbox", "allow-scripts");
    const channel = new MessageChannel();
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      channel.port1.close();
      frame.remove();
    };
    const fail = (message: string) => { cleanup(); reject(new Error(message)); };
    const cancel = () => fail("Run stopped.");
    const timer = setTimeout(() => { cleanup(); resolve({ status: "timeout", stdout: "", stderr: "" }); }, language === "sql" ? 5000 : 20000);
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, {once:true});
    channel.port1.onmessage = ({ data }) => {
      if (typeof data.error === "string") return fail(data.error);
      cleanup();
      const result = data.output;
      if (!result || !["ok", "output-limit", "runtime-error"].includes(result.status)) {
        reject(new Error("The runtime could not return a result."));
        return;
      }
      resolve({ status: result.status, stdout: String(result.stdout ?? "").slice(0, 8000), stderr: String(result.stderr ?? "").slice(0, 8000),
        ...(language === "sql" && result.table && { table: result.table }) });
    };
    frame.onload = () => frame.contentWindow?.postMessage({workerSource,source,blobs,check}, "*", [channel.port2]);
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src blob:;">
<script>onmessage = event => {
  if (event.source !== parent || !event.ports[0]) return;
  const port = event.ports[0];
  const worker = new Worker(URL.createObjectURL(new Blob([event.data.workerSource], {type:"text/javascript"})));
  worker.onmessage = e => { port.postMessage({output:e.data}); worker.terminate(); };
  worker.onerror = e => { port.postMessage({error:e.message || "Runtime could not load."}); worker.terminate(); };
  worker.postMessage({source:event.data.source, blobs:event.data.blobs, check:event.data.check});
};</script>`;
    document.body.append(frame);
  });
}
