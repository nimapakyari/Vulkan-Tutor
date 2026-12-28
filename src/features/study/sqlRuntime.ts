import sqlite from "sql.js/dist/sql-wasm-browser.js?raw";
import binary from "sql.js/dist/sql-wasm-browser.wasm?url";

// The compiled runtime can be reused. Each execution gets a fresh worker and
// a new in-memory database, independent of Vulkan's server and learner files.
let wasm: Promise<Blob> | undefined;
export async function sqlWorker(capture: string, blobs: Blob[]) {
  wasm ??= fetch(binary).then(response => {
    if (!response.ok) throw new Error("Could not load SQLite.");
    return response.blob();
  }).catch(error => { wasm = undefined; throw error; });
  blobs.push(await wasm);
  return `${sqlite}
    self.onmessage = async ({data}) => {
      ${capture}
      let db;
      try {
        const SQL = await initSqlJs({wasmBinary:new Uint8Array(await data.blobs[0].arrayBuffer())});
        db = new SQL.Database();
        db.run("PRAGMA foreign_keys=ON; PRAGMA hard_heap_limit=33554432;");
        // A preview SELECT must never supply the answer to an empty test.
        if (data.check) db.run(data.source);
        let queries = 0;
        for (const statement of db.iterateStatements(data.check || data.source)) {
          const columns = statement.getColumnNames();
          if (columns.length && !data.check) {
            queries++;
            result.table = queries === 1 && columns.length <= 24 && columns.join("").length <= 1500
              ? { columns, rows:[] } : undefined;
          }
          while (statement.step()) {
            const row = statement.get().map(x => x === null ? "NULL" : String(x));
            stdout(row.join(" | "));
            if (result.status === "output-limit") break;
            if (result.table?.rows.length >= 120) result.table = undefined;
            result.table?.rows.push(row);
          }
          if (result.status === "output-limit") break;
        }
      } catch (error) { runtimeError(error); }
      finally { db?.close(); }
      self.postMessage(result);
    };
  `;
}
