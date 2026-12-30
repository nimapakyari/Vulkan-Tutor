import { expect, test } from "vitest";
import { parseLiveCommand, type LiveCommand } from "../shared/contracts/liveCommands";

const cases: [LiveCommand["kind"], string[]][] = [
  ["return-course", [
    "Okay, now can we go back to the course please?",
    "Could we just go back to, um, the course, please?",
    "YES… um, could you please take me back to my course?",
    "All right. Let’s get back to the lesson.",
    "Vulkan, bring me back to our main course, thanks!",
    "Return to the course.",
    "I’d like to go back to my course now, please.",
  ]],
  ["return-root", [
    "Go back to the original exercise.", "Back to my original task!", "Could we return to the main problem?",
    "Okay, back to where we started.", "Take me back to what we were working on",
  ]],
  ["back", [
    "back to my code", "Please go back to the previous board.", "previous board",
    "Let's go back.", "Would you mind going back to the code editor?",
  ]],
  ["pause", ["Wait!", "ok, pause here", "Hang on a sec.", "Hold on for a minute", "Stop talking, please."]],
  ["replay", ["Can you repeat that please?", "Say it again", "Play that again."]],
  ["resume", ["Resume", "Can we pick up where we left off?", "resume the session"]],
  ["advance", ["Next.", "Okay, let’s move on!", "Give me the next task", "Can we go to the next step?", "Keep going", "Continue the lesson", "Move to the next lesson", "I get it now. Let’s continue."]],
  ["practice", ["Give me a task.", "Let's practise.", "Can you give me a quick exercise on loops?", "quiz me on evidence", "Give me one more quiz on arrays",
    "Can I try another exercise?", "Let's practice speaking.", "I'd like a task."]],
  ["shorter", ["Simpler!", "Could you explain that in simpler words?", "Break it down", "Please say it more simply"]],
  ["hint", ["Hint", "Can I get a small hint?", "Just a hint, please.", "Could you give me a clue?"]],
  ["example", ["A different example, please.", "Show me another example", "Try a new example with a queue", "Change the example"]],
  ["aside", ["Teach me the prerequisite.", "What do I need to know first?", "Go over the basics of sets"]],
  ["plan", ["Make this a course", "Could you turn this session into a course?", "Let’s create a course from this conversation."]],
  ["answer", ["My answer is B.", "My answer: 42", "I think it’s the second one.", "Check my solution", "Did I get this right?"]],
  ["ask", [
    "What if I go back to the course?", "How do I return a list?", "Wait, what does that mean?",
    "How do I make this a course?", "Could this be a course?", "Can I make this a course?", "Should we create a course from this?",
    "Is the previous board saved?", "What would happen if I said next?", "How do I get a hint",
    "Does a queue wait", "Can you explain why the loop stops", "I don't understand this line",
  ]],
];

for (const [kind, messages] of cases) {
  test("recognizes " + kind + " without relying on punctuation", () => {
    for (const text of messages) expect(parseLiveCommand(text), text).toEqual({ kind });
  });
}

test("keeps explicit step counts within the supported history range", () => {
  for (const [text, count] of [
    ["Go back two steps.", 2], ["Go 3 steps back", 3], ["Go back a step", 1],
    ["Okay, take me back five boards, please", 5], ["Back 10", 10], ["Go back twenty-one steps", 21],
    ["Can we go back one hundred levels?", 100],
  ] as const) expect(parseLiveCommand(text), text).toEqual({ kind: "back", count });
});

test("doesn't act on quotes, embedded instructions, negations, code, ambiguous answers or unsupported distances", () => {
  for (const text of [
    "", "   ", "Okay", "42", "B", "I might make this a course someday.", "My teacher said wait",
    "Don't go back to the course", "No, don't pause", "Please don't make this a course.",
    "If we move on, we'll lose my work", "Please go back to the course after I finish",
    "Go back 101 steps", "Go back 0 steps", "Back twenty one more steps", "Go back two minutes",
    "next()", "wait();", "return a list", "return course;", "print('next')", '"Make this a course."',
    "a different example would help eventually", "I am taking a course", "when_ready = True",
  ]) expect(parseLiveCommand(text), text).toBeUndefined();
});
