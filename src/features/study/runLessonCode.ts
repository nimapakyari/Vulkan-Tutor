// The opaque iframe owns the worker. Learner code cannot access the app, its API or storage.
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

export async function runLessonCode(language: "python" | "javascript", source: string, signal: AbortSignal): Promise<string> {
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
