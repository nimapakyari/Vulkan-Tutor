export type LiveCommand = {
  kind: "return-course" | "return-root" | "back" | "pause" | "replay" | "resume" | "practice" | "advance" |
    "example" | "aside" | "shorter" | "hint" | "plan" | "ask" | "answer";
  count?: number;
};

const numbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function steps(words: string) {
  if (/^(?:[1-9]\d?|100)$/.test(words)) return Number(words);
  if (words === "one hundred") return 100;
  if (numbers.includes(words)) return numbers.indexOf(words) || undefined;
  const [ten, one, extra] = words.split(/[ -]/);
  if (extra !== undefined) return;
  const unit = one ? numbers.indexOf(one) : 0;
  if (tens.includes(ten) && (!one || unit > 0 && unit < 10)) return 10 * (tens.indexOf(ten) + 2) + unit;
}

// Match navigation against the whole request. In particular, "how do I go
// back?" is a question, not consent to discard a detour or close the tutor.
function navigation(text: string): LiveCommand | undefined {
  const request = text.replace(/^(?:(?:take|bring|put|get) (?:me|us)|go|come|get|jump|move|step) /, "");
  const target = request.replace(/^(?:back (?:to|into)|return (?:me |us )?to|resume|reopen) /, "");
  if (target !== request) {
    const place = target.replace(/^(?:the|my|our|this|that) /, "");
    if (/^(?:(?:main|original|current|actual) )?(?:course|lesson|course page|course material)$/.test(place)) return { kind: "return-course" };
    if (/^(?:(?:original|main|initial|starting|first) )?(?:exercise|problem|task|assignment|question|activity|topic|challenge)$/.test(place) ||
        /^(?:original board|main board|where we started|where we left off|what we were working on|where we were|what we were doing)$/.test(place)) return { kind: "return-root" };
    if (/^(?:(?:previous|last|original) )?(?:code|code editor|code board|editor|board)$/.test(place) ||
        /^(?:previous|last) (?:step|example|exercise|task|screen)$/.test(place)) return { kind: "back" };
    return;
  }
  if (/^previous(?: board| step| screen)?$/.test(text) ||
      /^(?:back|to (?:the )?previous (?:board|step|screen))$/.test(request)) return { kind: "back" };
  const counted = /^(?:back (.+?)(?: (?:steps?|boards?|levels?))?|(.+?) (?:steps?|boards?|levels?) back)$/.exec(request.replace(/\ba step\b/, "one step"));
  if (counted) {
    const count = steps(counted[1] ?? counted[2]);
    if (count) return { kind: "back", count };
  }
}

const courtesy = /^(?:(?:okay|ok|all right|alright|yes|yeah|yep|sure|actually|well|so|now|hey|vul[ck]an|please|um+|uh+|erm+|hmm+) )+/;
const requestFrame = /^(?:(?:can|could|would|will) (?:we|you|i)|let's|lets|let us|i(?:'d| would) like to|i (?:want|need) to) /;
const question = /^(?:what|why|how|which|where|when|who|whose|can|could|should|would|will|does|do|did|is|are|am|was|were|has|have|had|explain|clarify|tell me|help me|i (?:don't|do not|can't|cannot) (?:get|understand|follow|see)|i(?:'m| am) (?:lost|confused|stuck))\b/;

export function parseLiveCommand(text: string): LiveCommand | undefined {
  const input = text.normalize("NFKC").trim().toLowerCase().replace(/[‘’]/g, "'");
  if (!input) return;
  // Keep the original transcript untouched for the model. Leave quotes,
  // parentheses and operators intact so code and quoted examples stay data.
  const sentence = input.replace(/[,.!?…:—–]+/g, " ").replace(/\b(?:um+|uh+|erm+)\b/g, " ").replace(/\s+/g, " ").trim()
    .replace(courtesy, "").replace(/(?: (?:please|thanks|thank you|right now|now|for me))+$/, "");
  const request = sentence.replace(/^(?:i (?:get it|understand)|got it|that makes sense)(?: now)? (?:so )?(?=(?:let's |lets |let us )?(?:continue|keep going|move on|next lesson|go on)\b)/, "").replace(requestFrame, "").replace(courtesy, "").replace(/^mind going /, "go ")
    .replace(/^just (?=go |return |take |bring |get |make |give |show |pause|wait)/, "");
  const command = navigation(request);
  if (command) return command;
  if (/^(?:wait|wait wait|hold on|hang on|pause|stop|stop talking)(?: (?:for )?(?:a|one) (?:sec|second|minute|moment))?$/.test(request) ||
      /^(?:one moment|just a second|pause here|pause there|pause the session|give me a moment)$/.test(request)) return { kind: "pause" };
  if (/^(?:repeat (?:that|it|your last sentence)|say (?:that|it) again|play (?:it|that) again|replay (?:it|that))$/.test(request)) return { kind: "replay" };
  if (/^(?:resume|resume the session|pick up where we left off|continue where we left off|resume speaking)$/.test(request)) return { kind: "resume" };

  if (/^(?:make|turn|convert) (?:this|that|it|this session|this conversation|this chat) (?:into )?a course$/.test(request) ||
      /^(?:build|create|make|plan) a course (?:from|out of|based on) (?:this|this session|this conversation|this chat)$/.test(request)) {
    return { kind: /^(?:can|could) i /.test(sentence) ? "ask" : "plan" };
  }
  if (/^(?:continue(?: (?:the |our |my )?(?:course|lesson))?|keep going|go on|move on|carry on|advance)$/.test(request) ||
      /^(?:(?:move (?:on )?to|go to|continue to|give me|show me) (?:the )?)?next(?: (?:one|step|question|task|exercise|lesson|challenge))?$/.test(request)) {
    return { kind: "advance" };
  }

  const prompt = request.replace(/^(?:(?:give|tell|show|offer) (?:me|us)|get|have|take|i want|i need|i'd like) /, "").replace(/^just /, "");
  if (/^(?:a |one |another )?(?:small |little |quick |tiny )?(?:hint|clue|nudge)$/.test(prompt)) return { kind: "hint" };
  const example = prompt.replace(/^(?:try|see|use|work through) /, "");
  if (/^(?:another|one more|a new|a different|a simpler|an|a concrete|a better|new|different) example(?: (?:of|for|using|with|in|about) .+)?$/.test(example) ||
      /^(?:change|replace|switch) (?:the|this|that) example$/.test(request)) return { kind: "example" };
  if (/^(?:simpler|shorter|more simply|simplify(?: it| that| this)?|break (?:it|that|this) down)$/.test(request) ||
      /^(?:make|keep) (?:it|this|that) (?:shorter|simpler|simple|short)$/.test(request) ||
      /^(?:say|explain|put)(?: it| that| this)?(?: again)? (?:more simply|in (?:simple|simpler|plain|fewer) (?:words|terms|english)|in one sentence)$/.test(request)) {
    return { kind: "shorter" };
  }
  const topic = request.replace(/^(?:teach|show|explain|review|cover|go over)(?: me)? /, "");
  if (/^(?:the )?(?:prerequisites?|basics?|background)(?: (?:of|for|behind|on) .+| first)?$/.test(topic) ||
      /^what (?:do i|should i) (?:need to )?(?:know|learn|understand) (?:first|before (?:this|that))$/.test(request)) return { kind: "aside" };
  const practice = request.split(/ (?:on|about|with|for|using|in) /, 1)[0];
  if (/^(?:practi[cs]e(?: this| that| it| writing| speaking| reading| listening| coding)?|(?:quiz|test|challenge) me)$/.test(practice) ||
      /^(?:(?:give|set|show) (?:me|us)|try|do|get|have|i want|i need|i'd like) (?:a|an|another|one more|one)(?: short| quick| practice| new)? (?:task|exercise|challenge|problem|question|quiz)$/.test(practice)) {
    return { kind: "practice" };
  }
  if (/^(?:check|review|grade|evaluate|correct) (?:this|that|my (?:answer|work|solution|code|response|writing|sentence))$/.test(request) ||
      /^(?:is (?:that|this|my answer) (?:right|correct)|did i get (?:it|that|this) right)$/.test(request) ||
      /^(?:(?:my|the) answer is|my answer's|i (?:choose|pick)|i(?:'ll| will) go with|i think it(?:'s| is)) .+/.test(sentence) ||
      /^(?:my )?answer:\s*\S/.test(input)) return { kind: "answer" };
  if (input.endsWith("?") || question.test(sentence.replace(/^(?:wait|hold on) /, ""))) return { kind: "ask" };
}
