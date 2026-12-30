import { afterEach, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { liveRoutes } from "../server/modules/live/routes.mjs";
import { spokenLine } from "../server/modules/live/tutor.mjs";

let close;
afterEach(async () => { await close?.(); close = undefined; });

async function studio() {
  const store = createStore(":memory:");
  const registry = { selectionFor: () => ({}), generate: vi.fn() };
  const conversations = new Map();
  const interrupted = new Map();
  const shutdown = new AbortController();
  const server = createServer((request,response)=>{
    const url = new URL(request.url,"http://localhost");
    void liveRoutes({ request,response,url,store,registry,conversations,interrupted,shutdownSignal:shutdown.signal })
      .catch(error=>{ response.writeHead(400); response.end(error.message); });
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  close = async () => {
    shutdown.abort();
    await new Promise(resolve=>server.close(resolve));
    store.close();
  };
  const root = "http://127.0.0.1:"+server.address().port+"/api/live/sessions";
  function request(url, body, method="POST") {
    return fetch(url, {method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  }
  const goal = "Learn to compare values.";
  const id = randomUUID();
  const first = await (await request(root,{goal,id})).json();
  const url = root+"/"+id;
  const read = async () => (await fetch(url)).json();
  const post = (suffix,body,method) => request(url+suffix,body,method);
  const generate = registry.generate;
  async function turn(mode,model,extra={}) {
    const {revision} = await read();
    const input={id:randomUUID(), mode, revision, message:"my question", ...extra};
    if (model) generate.mockResolvedValueOnce(model);
    const response=await post("/turns",input);
    expect(response.status).toBe(200);
    const events=(await response.text()).trim().split("\n").map(line=>JSON.parse(line));
    expect(events.map(e=>e.seq)).toEqual(events.map((_,i)=>i+1));
    expect(events.at(-1).kind).toBe("ready");
    return {saved:events.at(-1).payload,input};
  }
  return {store,generate,post,turn,read,first};
}

const exercise = title => "Compare the figures.\n"+JSON.stringify({skill:"Comparison",clue:"Check the sign.",
  board:{kind:"writing",title,prompt:"How did sales change?",draft:"leaked solution",selection:[0,1]}});

it("returns to the original task across five digressions without calling the model again", async () => {
  const {turn,post,read,generate} = await studio();
  const {saved} = await turn("practice",exercise("Original"));
  const edit = {...saved,board:{...saved.board,draft:"My comparison",selection:[0,2]},scroll:75};
  expect((await post("/checkpoint",edit,"PUT")).ok).toBe(true);
  for (let n=1; n<=5; n++) await turn("aside",exercise("Example "+n));
  const {revision}=await read();
  const restored=await (await post("/back",{revision,count:"root"})).json();
  expect(restored).toMatchObject({board:edit.board,prompt:saved.prompt,depth:0,scroll:75});
  expect(generate).toHaveBeenCalledTimes(6);
});

it("restores nested work, selection and scroll without replaying the detour", async () => {
  const {turn,post,read,generate} = await studio();
  const {saved} = await turn("practice",exercise("Original"));
  expect(saved.board.draft).toBeUndefined();
  const edit={...saved,board:{...saved.board,draft:"It rose",selection:[3,4]},draft:"Explain it",scroll:45};
  expect((await post("/checkpoint",edit,"PUT")).ok).toBe(true);
  expect((await post("/checkpoint",edit,"PUT")).status).toBe(409);
  await turn("example",exercise("Side example"));
  const {saved:branch}=await turn("aside",exercise("Side detail"));
  expect(branch.depth).toBe(2);
  for (const title of ["Side example","Original"]) {
    const {revision}=await read();
    const res=await (await post("/back",{revision})).json();
    expect(res.board.title).toBe(title);
  }
  expect(await read()).toMatchObject({depth:0,board:{draft:"It rose",selection:[3,4]},draft:"Explain it",scroll:45});
  await turn("ask","Read from left to right.\n{}");
  expect(generate.mock.calls.at(-1)[2]).not.toContain("Side detail");
});

it("checks a new attempt once, distinguishes hints and delayed transfer and never persists raw voice", async () => {
  const {turn,generate,post,read,store} = await studio();
  await turn("practice",exercise("First"));
  const hit='That comparison works.\n{"result":"correct"}';
  const {saved,input}=await turn("answer",hit,{spoken:true,message:"private transcript"});
  expect(saved.skills[0].stage).toBe("independent");
  expect(JSON.stringify(saved)).not.toContain("private transcript");
  expect((await (await post("/turns",input)).text())).toContain('"kind":"ready"');
  expect((await read()).turns).toHaveLength(2);
  const now=vi.spyOn(Date,"now").mockReturnValue(Date.now()+90_000_000);
  try {
    expect((await turn("answer",hit)).saved.skills[0].stage).toBe("independent");
    await turn("review",exercise("Second"));
    expect((await turn("answer",hit)).saved.skills[0].stage).toBe("reviewed");
    await turn("practice",exercise("Third"));
    const calls=generate.mock.calls.length;
    expect((await turn("hint")).saved.prompt).toBe("Check the sign.");
    expect(generate.mock.calls.length).toBe(calls);
    const end=(await turn("answer",hit)).saved;
    expect(end.skills[0].stage).toBe("assisted");
    expect((await post("",{revision:end.revision},"DELETE")).ok).toBe(true);
    expect(store.live.history("Comparison")).toHaveLength(0);
  } finally { now.mockRestore(); }
});

it("cancels both a late arrival and an in-flight provider without committing text or evidence", async () => {
  const {generate,read,post} = await studio();
  const input={id:randomUUID(),revision:0,message:"Explain",mode:"ask"};
  await post("/interrupt",{id:input.id});
  expect((await post("/turns",input)).status).toBe(409);
  expect(generate).not.toHaveBeenCalled();
  const started=Promise.withResolvers();
  generate.mockImplementationOnce((_s,_task,_prompt,emit,{signal})=>new Promise((resolve)=>{
    emit("A new idea.\n");
    started.resolve();
    signal.addEventListener("abort",()=>resolve("Late reply.\n{}"),{once:true});
  }));
  input.id=randomUUID();
  const running=post("/turns",input);
  await started.promise;
  await post("/interrupt",{id:input.id});
  expect(await (await running).text()).not.toContain("Late reply");
  expect(await read()).toMatchObject({revision:0,turns:[],skills:[]});
});

it("never sends a board or a code block to the voice queue",()=>{
  expect(spokenLine('{"board":{}}')).toBe("");
  expect(spokenLine("`print(1)`")).toBe("");
  expect(spokenLine("Just compare them.\n{}")).toBe("Just compare them.");
});
