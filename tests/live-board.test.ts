import { expect, test } from "vitest";
import { liveBoardSchema, type LiveBoardData } from "../shared/contracts/liveBoard";
import { motionFor } from "../src/features/live/LiveSimulation";
import { boardAttempt, boardCopy } from "../src/features/live/liveBoardWork";

const task = { title:"Keep zero", prompt:"Which readings are known?" };
const boards: LiveBoardData[] = [
  { ...task, kind:"code", language:"python", code:"print(0)", draft:"print(18)", selection:[8,6],
    run:{status:"ok",output:"18"}, steps:[{focus:"print",note:"Print the reading.",variables:[["reading",0]]}],step:0 },
  { ...task, kind:"reading",text:"A free seat costs zero.",evidence:[18,22],draft:"The ticket is free." },
  { ...task, kind:"writing",draft:"Zero is a measured value.",selection:[0,4] },
  { ...task, kind:"data",rows:[["Mon",-2],["Tue",0],["Wed",null]],unit:"°C" },
  { ...task, kind:"diagram",nodes:["Collector","Validator","Storage"],edges:[[0,1],[1,2]] },
  { ...task, kind:"sequence",items:["free","missing",0],mode:"order",selected:[2,0] },
  { ...task, kind:"scene",parts:[{label:"Sensor",shape:"sphere",at:[1,0,1]}],part:0,rotation:30,spread:.75 },
  { ...task, kind:"physics",model:"pendulum",length:1.125,measurements:[[.5],[1.125]],progress:.7 },
  { ...task, kind:"physics",model:"projectile",angle:35,speed:14,measurements:[[30,8],[35,14]] },
];

test("live board snapshots preserve learner edits, measurements, and exact selection on round trip", () => {
  for (const board of boards) {
    const snapshot = JSON.parse(JSON.stringify({ ...board, html: "<b>ignored</b>" }));
    expect(liveBoardSchema.parse(snapshot)).toEqual(board);
  }
});

test("board references cannot point outside the current text, node list, trace or model", () => {
  const cases = [
    { ...boards[0], selection:[10,1] },
    { ...boards[0], step:1 },
    { ...boards[0], steps:[{focus:"print",note:"Print.",variables:[["x",0],["x",1]]}] },
    { ...boards[1], evidence:[3,3] },
    { ...boards[1], evidence:[2,50] },
    { ...boards[3], rows:[["Wed",Infinity]] },
    { ...boards[4], edges:[[0,3]] },
    { ...boards[4], edges:[[0,1],[0,1]] },
    { ...boards[5], selected:[2,2] },
    { ...boards[6], part:1 },
    { ...boards[7], measurements:[[30,8]] },
    { ...boards[8], measurements:[[.5]] },
  ];
  for (const board of cases) expect(liveBoardSchema.safeParse(board).success).toBe(false);
});

test("pendulum period scales with square root of length, and the graph covers one cycle", () => {
  const a = motionFor({ ...task, kind:"physics", model:"pendulum", length:.5 });
  const b = motionFor({ ...task, kind:"physics", model:"pendulum", length:2 });
  expect(b.duration/a.duration).toBeCloseTo(2);
  expect(a.point(0)[1]).toBeCloseTo(a.point(1)[1]);
  expect(a.point(.5)[1]).toBeGreaterThan(a.point(0)[1]);
});

test("projectile path has level endpoints and complementary angles give equal ranges", () => {
  const flight = (angle:number, speed = 14) => motionFor({ ...task, kind:"physics", model:"projectile", angle, speed });
  expect(flight(30).distance).toBeCloseTo(flight(60).distance);
  expect(flight(45).distance).toBeGreaterThan(flight(30).distance);
  expect(flight(45,28).distance).toBeCloseTo(4*flight(45).distance);
  expect(flight(45).point(0)[1]).toBeCloseTo(flight(45).point(1)[1]);
  expect(flight(45).point(.5)[1]).toBeLessThan(flight(45).point(0)[1]);
});

test("the first action appears once, including when a model repeats it in notes", () => {
  const copy = boardCopy({kind:"writing", title:"Compare the totals", prompt:"Compare  the totals.",
    text:"Monday had 12 visitors, Tuesday had 18.",
    steps:[{focus:"Monday",note:"Compare the totals!"},{focus:"12",note:"Start with the smaller value."}]});
  expect(copy.title).toBeUndefined();
  expect(copy.reference).toContain("12 visitors");
  expect(copy.steps).toEqual(["","Start with the smaller value."]);
});

test("selecting evidence is enough to identify a phrase, but cannot answer an explanation", () => {
  const passage: LiveBoardData = {kind:"reading",title:"A change",prompt:"Highlight the amount.",
    text:"Sales rose by twelve units.",evidence:[14,26]};
  expect(boardAttempt(passage).message).toContain("twelve units");
  const question = { ...passage, prompt:"Select a phrase and explain the change." };
  expect(boardAttempt(question).message).toBe("");
  expect(boardAttempt({...question, draft:"It went up."}).message).toContain("It went up.");
  expect(boardAttempt({...question, draft:"It went up."}).message).toContain("twelve units");
});

test("table edits, selected parts and recorded runs can be submitted directly without a second answer", () => {
  const table: LiveBoardData = {kind:"data",title:"Missing value",prompt:"Set January to zero.",rows:[["Jan",0]]};
  expect(boardAttempt(table).message).toBe("");
  expect(boardAttempt(table,true).label).toBe("Check table");
  expect(boardAttempt({...table,editable:false},true).message).toBe("");
  expect(boardAttempt({...boards[6], prompt:"Select the sensor."}).message).toContain("Sensor");
  expect(boardAttempt({...boards[7], prompt:"Record the period."}).message).toContain("recorded");
  expect(boardAttempt({...boards[7], prompt:"Test two lengths. Which swings faster?"}).message).toBe("");
  expect(boardAttempt({...boards[7],prompt:"Explain what changed."}).message).toBe("");
  expect(boardAttempt({...boards[7],draft:"The period increased."}).message).toBe("The period increased.");
});
