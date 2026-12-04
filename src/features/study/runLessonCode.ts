import { maxCodeSourceBytes, type CodeRunResult, type RunnableCodeLanguage } from "../../../shared/contracts/codeRuntime";
import { json, post } from "../../app/apiClient";

export async function runLessonCode(language: RunnableCodeLanguage, source: string, signal: AbortSignal): Promise<{ stdout: string; stderr: string }> {
  if (language === "python" || language === "javascript") {
    return { stdout: await runBrowserCode(language, source, signal), stderr: "" };
  }
  if (new TextEncoder().encode(source).byteLength > maxCodeSourceBytes) throw new Error("This code is too large to run. Shorten it and try again.");
  const result = await json<CodeRunResult>("/api/code-run", post({ language, source }, signal));
  const messages = {
    "compile-error": "The compiler found an error.",
    "runtime-error": "The program exited with an error.",
    timeout: "Time limit reached. Check the loop or try a smaller input.",
    "output-limit": "Output limit reached. Print fewer values and try again.",
  };
  if (result.status !== "ok") throw new Error([messages[result.status], result.stderr || result.stdout].filter(Boolean).join("\n"));
  return result;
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

async function runBrowserCode(language: "python" | "javascript", source: string, signal: AbortSignal): Promise<string> {
  const blobs = language === "python" ? await pythonAssets() : [];
  const workerSource = language === "python" ? `
    self.onmessage = async ({data}) => {
      let text = "";
      const append = line => { if (text.length < 12000) text += line.slice(0,12000) + "\\n"; };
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
          stdout:append, stderr:append, stdin:()=>null
        });
        await py.runPythonAsync(data.source);
      } catch (error) { append(String(error)); }
      self.postMessage(text.slice(0,16000));
    };
  ` : `
    self.onmessage = async ({data}) => {
      let text = "";
      const append = (...args) => { if (text.length < 12000) text += args.map(String).join(" ").slice(0,12000) + "\\n"; };
      console.log = console.error = console.warn = append;
      try { await import(URL.createObjectURL(new Blob([data.source], {type:"text/javascript"}))); }
      catch (error) { append(String(error)); }
      self.postMessage(text.slice(0,16000));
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
    const timer = setTimeout(() => fail("Time limit reached. Check the loop or try a smaller input."), 20000);
    if (signal.aborted) return cancel();
    signal.addEventListener("abort", cancel, {once:true});
    channel.port1.onmessage = ({ data }) => {
      if (typeof data.error === "string") return fail(data.error);
      cleanup();
      resolve(String(data.output ?? "").slice(0,16000));
    };
    frame.onload = () => frame.contentWindow?.postMessage({workerSource,source,blobs}, "*", [channel.port2]);
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src blob:;">
<script>onmessage = event => {
  if (event.source !== parent || !event.ports[0]) return;
  const port = event.ports[0];
  const worker = new Worker(URL.createObjectURL(new Blob([event.data.workerSource], {type:"text/javascript"})));
  worker.onmessage = e => { port.postMessage({output:e.data}); worker.terminate(); };
  worker.onerror = e => { port.postMessage({error:e.message || "Runtime could not load."}); worker.terminate(); };
  worker.postMessage({source:event.data.source, blobs:event.data.blobs});
};</script>`;
    document.body.append(frame);
  });
}
