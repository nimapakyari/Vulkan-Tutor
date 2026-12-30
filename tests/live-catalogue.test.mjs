import {expect, it, vi} from "vitest";
import {createStore} from "../server/adapters/sqlite/store.mjs";
import {liveToolDirections, readActivity} from "../server/modules/live/catalogue.mjs";
import {teach} from "../server/modules/live/tutor.mjs";
import {liveBoardSchema} from "../shared/contracts/liveBoard.ts";
import {recipeRegistry} from "../server/modules/practice/recipeRegistry.mjs";

const quiz = {
  kind:"activity", title:"Compare two fares", prompt:"Which fare is lower?",
  recipe:{kind:"quiz",question:"Which fare is lower?",correct:0,choices:[
    {label:"$3",feedback:"Three is less than five."},
    {label:"$5",feedback:"This fare costs two dollars more."},
  ]},
};

it("offers compact, subject-relevant options without sending the catalogue",()=>{
  for (const [focus,kind] of [
    ["Teach me binary search in Python", "binary-search"], ["English present perfect", "tense-timeline"],
    ["Show me the guitar fretboard", "fretboard"], ["Explain a 3D cross-section", "composed-scene"],
    ["Show me how to connect services in system design","canvas"],
    ["Teach me neural networks", "computing-workbench"],
  ]) expect(liveToolDirections(focus)).toContain(kind+" — ");
  const requested = liveToolDirections("present perfect", "gap-lab", false, "Can I fill the gaps?");
  expect(requested).toContain("gap-lab — ");
  expect(requested).not.toContain("tense-timeline — ");
  for (const kind of recipeRegistry.keys()) {
    const guide = liveToolDirections(kind);
    expect(guide).toContain(kind+" — ");
    expect(guide.length).toBeLessThan(3500);
    expect(guide.match(/ — /g).length).toBeLessThanOrEqual(2);
  }
  expect(liveToolDirections("binary search", "binary-search")).not.toContain("binary-search — ");
  expect(liveToolDirections("binary search", "quiz", true)).toContain("quiz — ");
});

it("accepts only validated renderers, strips invented progress and bounds draft state",()=>{
  const board = readActivity({...quiz,html:"<script>",action:"answered",snapshot:{fake:1},verdict:"correct"});
  expect(Object.keys(board).sort()).toEqual(["kind","prompt","recipe","title"]);
  expect(liveBoardSchema.safeParse({...board,snapshot:"x".repeat(16000)}).success).toBe(false);
  expect(readActivity({...quiz,recipe:{kind:"custom",html:"<script>"}})).toBeUndefined();
  expect(readActivity({...quiz,recipe:{...quiz.recipe,correct:8}})).toBeUndefined();
});

it("teaches a requested example inline, then uses the attempt without exposing drafts or answer keys",async()=>{
  const store = createStore(":memory:");
  try {
    const goal = "Compare ticket prices.";
    let entry = store.live.start({goal,id:crypto.randomUUID()});
    const generate = vi.fn().mockResolvedValueOnce('Look at both fares.\n'+JSON.stringify({board:quiz}))
      .mockResolvedValueOnce("Look at the difference.\n{}");
    const ask = async message => {
      const session = {...store.live.view(entry),state:entry.state};
      const {state,turn}=await teach(store,session,{id:crypto.randomUUID(),mode:"ask",message},
        generate,()=>{},new AbortController().signal);
      entry=store.live.save(entry,state,turn);
    };
    await ask("Show me an example.");
    expect(entry.state.board.recipe.kind).toBe("quiz");
    const board={...entry.state.board,snapshot:{draft:"Private draft"},action:"Chose option 1",
      attempt:{question:quiz.prompt,answer:"$3"},verdict:"correct"};
    entry=store.live.save(entry,{...entry.state,board});
    await ask("Why?");
    expect(generate).toHaveBeenCalledTimes(2);
    const prompt=generate.mock.calls[1][0];
    expect(prompt).toContain("Chose option 1");
    expect(prompt).not.toContain("Private draft");
    expect(prompt).not.toContain(quiz.recipe.choices[0].feedback);
    expect(store.live.read(entry.id).state.board).toEqual(board);
  } finally {store.close();}
});
