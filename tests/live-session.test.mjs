import { afterEach, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { liveRoutes } from "../server/modules/live/routes.mjs";
import { phraseEnd, spokenLine } from "../server/modules/live/tutor.mjs";

let close;
afterEach(async () => { await close?.(); close = undefined; });

async function studio(lesson) {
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
  if (lesson) store.saveLesson(lesson);
  const first = await (await request(root,{goal,id,...(lesson && {
    courseId:lesson.courseId,lessonId:lesson.id,resumeLesson:true,
  })})).json();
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
    return {saved:events.at(-1).payload,input,events};
  }
  return {store,generate,post,turn,read,first,root,request};
}

const openingLesson = { id:"first",courseId:"comparisons",question:"Compare two values",title:"Two values",
  body:"Which is larger?",activities:[{ id:"a",title:"Compare",skill:"ordering",html:"<p>Compare 1 and 2.</p>" }] };

it("requires writing evidence and accepts a spoken submission without saving its transcript", async () => {
  const {store, first, generate, turn} = await studio(openingLesson);
  const entry = store.live.read(first.id);
  const boardId = randomUUID();
  store.live.save(entry, {...entry.state, boardId, board: {
    kind:"writing", title:"Explain the comparison", prompt:"Which value is larger and why?",
  }, flow:{phase:"practice", steps:[], help:0, practiceId:boardId}});

  const check = {lessonAction:"check", message:"Check my work."};
  const empty = await turn("answer", undefined, check);
  expect(empty.saved.flow.feedback).toBe("Write your response first.");
  expect(empty.saved.flow.outcome).toBeUndefined();
  expect(generate).not.toHaveBeenCalled();

  const spoken = "Six exceeds two by four.";
  const result = await turn("answer", 'Both your comparison and difference are correct.\n{"result":"correct"}', {
    ...check, message:spoken, spoken:true,
  });
  expect(result.saved.flow.outcome).toBe("independent");
  expect(JSON.stringify(result.saved.turns)).not.toContain(spoken);
});

it("opens a prepared first explanation without a second generation request", async () => {
  const {store,turn,generate} = await studio(openingLesson);
  const opening = {explanation:"A baseline is the amount you start with. Compare your result to that first amount.",example:"Going from two to five adds three."};
  vi.spyOn(store.builds,"latest").mockReturnValue({outline:{language:"en",lessons:[{title:openingLesson.title,opening}]}});
  const {saved}=await turn("ask",undefined,{lessonAction:"start",message:"Teach me the first step."});
  expect(saved.flow.steps[0]).toMatchObject({text:opening.explanation,show:{text:opening.example},ready:true});
  expect(generate).not.toHaveBeenCalled();
});

it("recalls a typed question and its answer in a later lesson of the same course", async () => {
  const {store,first,turn,root,request} = await studio(openingLesson);
  await turn("ask",'The baseline is the starting count.\n{}',
    {lessonAction:"aside",message:"What does our baseline mean?"});
  store.saveLesson({...openingLesson,id:"second"});
  const later=await (await request(root,{id:randomUUID(),goal:"Practice",resumeLesson:true,
    courseId:first.courseId,lessonId:"second"})).json();
  expect(store.live.previousQuestions(later,"baseline")).toEqual([{
    lesson:openingLesson.title,question:"What does our baseline mean?",answer:"The baseline is the starting count.",
  }]);
  expect(store.live.previousQuestions({...later,courseId:"another-course"},"baseline")).toEqual([]);
});

it("opens the exact lesson without a turn or history clutter, preserving notes, work and the original activity", async () => {
  const {store,root,request,generate,first} = await studio();
  store.saveLesson(openingLesson);
  store.saveLesson({...openingLesson,id:"second"});
  const start = {id:randomUUID(),goal:"Practice",resumeLesson:true,lessonId:"first",courseId:"comparisons"};
  const open = async changes => (await request(root,{...start,...changes})).json();
  const list = async () => (await fetch(root)).json();
  const [a,b] = await Promise.all([open({}),open({id:randomUUID()})]);
  expect(a).toEqual(b);
  expect(a).toMatchObject({revision:0,turns:[],lessonId:"first"});
  const sibling = await open({id:a.id,lessonId:"second"});
  expect(sibling.id).not.toBe(a.id);
  expect(sibling.lessonId).toBe("second");
  expect((await list()).map(s=>s.id)).toEqual([first.id]);
  expect((await request(root,{...start,lessonId:undefined})).status).toBe(400);
  expect((await request(root,{...start,courseId:"another"})).status).toBe(404);
  const checkpoint = async data => (await request(root+"/"+a.id+"/checkpoint",data,"PUT")).json();
  const scrolled = await checkpoint({...a,scroll:35});
  expect((await list()).map(s=>s.id)).toEqual([first.id]);
  const note = {id:randomUUID(),quote:"larger",source:"First",sentence:"Which is larger?"};
  const edited = await checkpoint({...scrolled,draft:"How about zero?",notes:[note]});
  expect(edited).toMatchObject({draft:"How about zero?",notes:[note]});
  expect(await open({id:sibling.id,goal:"New title"})).toEqual(edited);
  expect(await open({id:randomUUID(),lessonId:"second"})).toEqual(sibling);
  expect((await list()).map(s=>s.id).sort()).toEqual([first.id,a.id].sort());
  expect(store.read("first").activities).toEqual(openingLesson.activities);
  expect(generate).not.toHaveBeenCalled();
  const cleared = await checkpoint({...edited,draft:"",notes:[]});
  expect((await list()).map(s=>s.id)).toEqual([first.id]);
  generate.mockResolvedValueOnce("Look at the sign.\n{}");
  const response = await request(root+"/"+a.id+"/turns",{
    id:randomUUID(),revision:cleared.revision,mode:"ask",message:"Which comes first?",
  });
  expect(await response.text()).toContain('"kind":"ready"');
  expect((await open({id:randomUUID()})).turns).toHaveLength(1);
  expect((await list()).map(s=>s.id)).toContain(a.id);
  expect(generate).toHaveBeenCalledTimes(1);
});

it.each([true,false])("links the first lesson to an existing course conversation, matching ID = %s", async converted => {
  const {store,first,turn,generate,root,request} = await studio();
  const courseId = converted ? first.id : "comparisons";
  store.saveLesson({...openingLesson,courseId});
  store.saveLesson({...openingLesson,courseId,id:"second"});
  const {saved} = await turn("practice",exercise("Original board"));
  const raw = store.live.read(saved.id);
  const previous = store.live.view(store.live.save({...raw,courseId},raw.state));
  const other = converted && store.live.start({id:randomUUID(),courseId,goal:"An unrelated question"});
  const open = async lessonId => (await request(root,{id:randomUUID(),goal:"Practice",lessonId,courseId,resumeLesson:true})).json();
  expect((await open("second")).id).not.toBe(saved.id);
  expect(store.live.read(saved.id).lessonId).toBeNull();
  expect(await open("first")).toEqual({...previous,lessonId:"first"});
  expect(await open("first")).toEqual({...previous,lessonId:"first"});
  if (other) expect(store.live.read(other.id)).toEqual(other);
  expect(generate).toHaveBeenCalledTimes(1);
});

it("never guesses between unrelated course chats or replaces an exact lesson session", async () => {
  const {store,root,request} = await studio();
  const start = {goal:"Practice",courseId:randomUUID()};
  store.saveLesson({...openingLesson,courseId:start.courseId});
  const chats = [randomUUID(),randomUUID()].map(id=>store.live.start({...start,id}));
  const open = async () => (await request(root,{...start,id:randomUUID(),lessonId:"first",resumeLesson:true})).json();
  const lesson = await open();
  expect(chats.map(c=>c.id)).not.toContain(lesson.id);
  for (const chat of chats) expect(store.live.read(chat.id)).toEqual(chat);
  store.live.start({...start,id:start.courseId});
  expect(await open()).toEqual(lesson);
});

it("streams a first example before speech without narrating the board or duplicating a phrase", async () => {
  const {turn, generate} = await studio();
  const first = "“I lost my keys yesterday.”";
  const second = "That tells us when.";
  const line = first + " " + second;
  const raw = line + '\n{"board":{"kind":"writing","title":"A new situation","prompt":"Describe yesterday."}}';
  generate.mockImplementationOnce(async (_selection, _task, prompt, update) => {
    expect(prompt).toContain("The learner just arrived");
    for (const text of ["“I lost",first,first + " That",line,raw]) update(text);
    return raw;
  });
  const {events,saved} = await turn("practice",undefined,{preview:true});
  expect(events[0]).toMatchObject({kind:"preview",payload:"“I"});
  expect(events.filter(e=>e.kind==="phrase").map(e=>e.payload)).toEqual([first,second]);
  expect(events.filter(e=>e.kind==="preview").every(e=>line.startsWith(e.payload))).toBe(true);
  expect(saved.prompt).toBe(line);
  expect(saved.board.kind).toBe("writing");
  expect(phraseEnd("Dr. Lee paid 3.50")).toBe(0);
  expect(phraseEnd("A simple example. “Try")).toBe("A simple example.".length);
});

const exercise = title => "Compare the figures.\n"+JSON.stringify({skill:"Comparison",clue:"Check the sign.",
  board:{kind:"writing",title,prompt:"How did sales change?",draft:"leaked solution",selection:[0,1]}});

it("recalls a specific earlier error across lessons without leaking submissions or unrelated courses",async()=>{
  const {store,first,turn,generate}=await studio(openingLesson);
  store.saveLesson({...openingLesson,id:"second",title:"Later"});
  store.saveLesson({...openingLesson,id:"different",courseId:"different"});
  for (const [lessonId,courseId] of [["second",first.courseId],["different","different"],[undefined,undefined]]) {
    const entry=store.live.start({id:randomUUID(),goal:"Practice",courseId,lessonId});
    const mistake=courseId===first.courseId?"Confuses amount with change":"Not part of this course";
    store.live.save(entry,entry.state,{id:randomUUID(),created:Date.now(),skill:"Comparison",stage:"retry",mistake,
      message:"secret response",answer:"secret feedback",sample:"secret submission"});
  }
  await turn("ask","Try comparing totals.\n{}");
  expect(generate.mock.calls.at(-1)[2]).toContain("Confuses amount with change");
  expect(generate.mock.calls.at(-1)[2]).not.toMatch(/secret|Not part of this course/);
  expect(store.live.history("Comparison",first)).toHaveLength(1);
});

it("retrieves a skill beyond the last 16 turns, then removes that memory with the session",async()=>{
  const {store,first,turn,generate,post,read}=await studio();
  for (let i=0;i<100;i++) {
    const entry=store.live.read(first.id);
    store.live.save(entry,entry.state,{id:randomUUID(),created:Date.now(),message:"Help",answer:"Try it",
      skill:i===0?"Past participles":"Other skill "+i,finding:i===0?"Checks irregular forms":"A new observation"});
  }
  expect((await read()).turns).toHaveLength(16);
  const {saved}=await turn("ask","Use a fresh sentence.\n{}",{message:"Can we revisit participles?"});
  expect(generate.mock.calls.at(-1)[2]).toContain("Checks irregular forms");
  expect((await post("",{revision:saved.revision},"DELETE")).ok).toBe(true);
  expect(store.live.recall(first,"participles")).toEqual([]);
});

it("ties only actual supplied passages to their reply, including a return to a parked board",async()=>{
  const {store,first,turn,generate,post}=await studio(openingLesson);
  const text="Compare fractions using a common denominator.";
  vi.spyOn(store.builds,"references").mockReturnValue([
    {title:"Fractions",url:"https://math.example/fractions",passages:[{heading:"Fractions",text}]},
    {title:"Fractions",url:"http://unsafe.example",passages:[{heading:"Fractions",text}]},
    {title:"Fractions",url:"https://catalog.example",excerpt:"Unverified catalogue snippet"},
  ]);
  store.sources.add(first.courseId,"Workbook","pdf",["Fractions and denominators are related."]);
  const {saved:a}=await turn("practice",exercise("First"),{message:"Compare two fractions."});
  expect(a.sources).toHaveLength(2);
  expect(a.sources).toContainEqual({title:"Fractions",url:"https://math.example/fractions",excerpt:text});
  expect(a.sources).toContainEqual(expect.objectContaining({title:"Workbook",page:1,part:1}));
  expect(generate.mock.calls.at(-1)[2]).toContain(JSON.stringify(a.sources));
  expect(a.turns[0].sources).toBeUndefined();
  const {saved:b}=await turn("hint");
  expect(b.sources).toBeUndefined();
  const restored=await (await post("/back",{revision:b.revision,count:"root"})).json();
  expect(restored.sources).toEqual(a.sources);
});

it("answers from the visible lesson without grading or losing a hidden board", async () => {
  const {post, turn, generate} = await studio(openingLesson);
  const {saved:base}=await turn("practice",exercise("Hidden exercise"));
  const edited = {...base,board:{...base.board,draft:"My unfinished comparison"}};
  await post("/checkpoint",edited,"PUT");
  const activity = {title:"Inspect the trend", action:"Inspected chart point 2"};
  const {saved:reply}=await turn("ask","Look at the first number.\n{}",{fromLesson:true,activity});
  const prompt = generate.mock.calls.at(-1)[2];
  expect(prompt).toContain('"latestAction":'+JSON.stringify(activity));
  expect(prompt).not.toContain("My unfinished comparison");
  expect(reply.board).toBeNull();
  expect(reply.turns.at(-1).stage).toBeUndefined();
  const back=await (await post("/back",{revision:reply.revision,targetBoardId:base.boardId})).json();
  expect(back.board.draft).toBe("My unfinished comparison");
  expect(back.prompt).toBe(base.prompt);
});

it("reopens active, nested and parked boards by ID without losing drafts or changing lesson context", async () => {
  const {root,first,post,turn,generate,read,store} = await studio(openingLesson);
  const url = root.replace("/sessions","/branches");
  const list = async (courseId=openingLesson.courseId) => (await fetch(url+"?courseId="+courseId)).json();
  expect((await fetch(url)).status).toBe(400);
  expect(await list()).toEqual([]);
  await turn("ask","Use a concrete number.\n{}");
  expect(await list()).toEqual([]);
  const {saved:base}=await turn("practice",exercise("Base task"));
  const {saved:side}=await turn("example",exercise("Different example"));
  const {saved:other}=await turn("aside",exercise("Another way"));
  const notes=[{id:randomUUID(),quote:"larger",source:"First",sentence:"Which is larger?"}];
  const edit = {...other,board:{...other.board,draft:"My comparison",selection:[0,2]},draft:"A pending question",scroll:51,notes};
  const saved = await (await post("/checkpoint",edit,"PUT")).json();
  const labels = [other,side,base].map(s=>({id:s.boardId,title:s.board.title,lessonId:first.lessonId}));
  expect(await list()).toEqual(labels);
  expect(await list("different-course")).toEqual([]);
  const jump = async targetBoardId => (await post("/back",{revision:(await read()).revision,targetBoardId})).json();
  expect(await jump(other.boardId)).toEqual(saved);
  const restored = await jump(base.boardId);
  expect(restored).toMatchObject({goal:first.goal,lessonId:first.lessonId,board:base.board,draft:"",notes});
  expect(restored.exercises.map(e=>e.id)).toEqual([base.boardId,side.boardId,other.boardId]);
  expect(restored.exercises).toEqual(saved.exercises);
  expect(await list()).toEqual([labels[2],labels[0],labels[1]]);
  const fromArchive = await jump(other.boardId);
  expect(fromArchive).toMatchObject({board:edit.board,draft:edit.draft,prompt:edit.prompt,scroll:51,notes});
  expect((await post("/back",{revision:saved.revision,targetBoardId:side.boardId})).status).toBe(409);
  expect((await post("/back",{revision:fromArchive.revision,targetBoardId:randomUUID()})).status).toBe(404);
  expect(await read()).toEqual(fromArchive);
  const home=await (await post("/back",{revision:fromArchive.revision,count:"root"})).json();
  expect(home.board).toEqual(base.board);
  expect((await jump(side.boardId)).board).toEqual(side.board);
  expect((await jump(other.boardId)).board).toEqual(edit.board);
  expect(await list()).toHaveLength(3);
  expect(generate).toHaveBeenCalledTimes(4);
  store.removeCourse(openingLesson.courseId);
  expect(await list()).toEqual([]);
  expect(store.live.parked(first.id,side.boardId)).toBeUndefined();
});

it("bounds side boards independently of the active stack and isolates sessions", async () => {
  const {turn,post,store,first} = await studio(openingLesson);
  const {saved:base} = await turn("practice",exercise("Base"));
  const saved = [];
  for (let n=1;n<=33;n++) {
    const {saved:branch} = await turn("aside",exercise("Aside "+n));
    saved.push(branch.boardId);
    expect((await post("/back",{revision:branch.revision,count:1})).ok).toBe(true);
  }
  const branches=store.live.branches(first.courseId);
  expect(branches.map(b=>b.id)).toEqual([base.boardId,...saved.slice(-32).reverse()]);
  expect(store.live.parked(first.id,saved[0])).toBeUndefined();
  expect(store.live.parked(randomUUID(),saved.at(-1))).toBeUndefined();
});

it("keeps the original question through deep detours and reopens parked code with its edits", async () => {
  const {turn,post,read,store,first} = await studio(openingLesson);
  const back = async count => (await post("/back",{revision:(await read()).revision,count})).json();
  const {saved:base}=await turn("practice",exercise("Base"));
  const {saved:code}=await turn("example",'Try one number.\n{"board":{"kind":"code","title":"Compare in code","prompt":"Change the value.","language":"python","code":"a = 1"}}');
  const board={...code.board,draft:"a = 7",selection:[4,5]};
  expect((await post("/checkpoint",{...code,board},"PUT")).ok).toBe(true);
  for (let n=1;n<=18;n++) await turn("aside",exercise("Another way "+n));
  expect((await read()).depth).toBe(16);
  expect((await back("root")).board).toEqual(base.board);
  expect((await back("code")).board).toEqual(board);
  expect((await back(1)).board).toEqual(base.board);
  expect(store.live.branches(first.courseId)).toHaveLength(20);
});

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
    expect(store.live.history("Comparison",end)).toHaveLength(0);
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
