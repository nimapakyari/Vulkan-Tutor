const areas = [
  { cue: /\b(?:runtime|execution|function calls?|recursion|heap|stack frames?|pointers?|debug(?:ging|ger)?)\b|پشتهٔ فراخوانی|اشاره.?گر|بازگشت|اشکال.?زدایی/iu,
    references: [{ title: "Python Tutor · Code visualizer", url: "https://pythontutor.com/visualize.html",
      excerpt: "An editable program can be stepped forward and backward to inspect variables, frame changes, references, and objects." }] },

  { cue: /\b(?:array|arrays|buffers?|index|indexes|stack|queue|backlog)\b|آرایه|اندیس|پشته|صف/iu,
    references: [{ title: "MIT 6.006 · Introduction to Algorithms",
      url: "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/",
      excerpt: "An introductory university course on data structures, sorting, graphs and algorithm analysis. Use its lectures and problem sets to sequence prerequisites and derive new practice cases." }] },
  { cue: /\b(?:graph|graphs|dijkstra|bfs|shortest path|tree traversal)\b|گراف|دایکسترا|مسیر کوتاه/iu,
    references: [{ title: "VisuAlgo · Single-Source Shortest Paths", url: "https://visualgo.net/en/sssp",
      excerpt: "VisuAlgo compares shortest-path algorithms under different graph assumptions. Follow the algorithm and the evolving distances on the same input." }] },
  { cue: /\b(?:binary|logic|hardware|cpu|register|bitwise|bits|alu|assembly)\b|دودویی|سخت.افزار|رجیستر|منطق دیجیتال/iu,
    references: [{ title: "Nand to Tetris · Projects", url: "https://www.nand2tetris.org/course",
      excerpt: "The course progresses from Boolean logic and arithmetic through memory, machine language, computer architecture and an assembler." }] },
  { cue: /\b(?:gradient|optimization|loss|activation|neural|neuron|regression|backpropagation)\b|گرادیان|نورون|شبکه.? عصبی|زیان|رگرسیون/iu,
    references: [{ title: "TensorFlow Playground", url: "https://playground.tensorflow.org/",
      excerpt: "An interactive neural-network playground exposes weights, biases, activations, feature inputs and training and test loss." },
    { title: "Distill · Why Momentum Really Works", url: "https://distill.pub/2017/momentum/",
      excerpt: "An interactive mathematical explanation of optimization trajectories, gradient descent and momentum." }] },
  { cue: /\b(?:classification|classifier|decision tree|gini)\b|درخت تصمیم|طبقه.?بندی/iu,
    references: [{ title: "scikit-learn · Decision Trees", url: "https://scikit-learn.org/stable/modules/tree.html",
      excerpt: "Decision-tree models split on feature values to learn decision rules. The guide covers classification, splitting criteria and tree depth." }] },
  { cue: /\b(?:attention|transformer|transformers|tokens?|tokenization|tokenizers?|llm|gpt|chatgpt|decoder)\b|توجه علّی|ترنسفورمر|توکن|مدل زبانی/iu,
    references: [{ title: "Transformer Explainer", url: "https://poloclub.github.io/transformer-explainer/",
      excerpt: "An interactive GPT-2 explanation connects tokenization, embedding, attention and the distribution for the next token." },
    { title: "Hugging Face LLM Course · Byte-Pair Encoding", url: "https://huggingface.co/learn/llm-course/chapter6/5",
      excerpt: "An introduction to learning BPE merge rules and applying learned rules to tokenize new text." }] },
  { cue: /\b(?:tensor|transformer internals|spatial computing|three-dimensional)\b|تنسور|سه.?بعدی/iu,
    references: [{ title: "LLM Visualization", url: "https://bbycroft.net/llm",
      excerpt: "A composed spatial model follows data and intermediate states across a small language model. Use spatial views when distinguishing layers or tracing a path benefits from depth." }] },
  { cue: /\b(?:javascript|frontend|microtask|event loop)\b|جاوااسکریپت|حلقهٔ رویداد/iu,
    references: [{ title: "WHATWG HTML · Event loops", url: "https://html.spec.whatwg.org/multipage/webappapis.html#event-loops",
      excerpt: "The HTML standard specifies browser tasks, microtask checkpoints and the event loop." }] },
];

const tokens = text => new Set(text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

export function programmingReferences(focus = "") {
  return areas.filter(({ cue }) => cue.test(focus)).flatMap(({ references }) => references).slice(0, 4);
}

export function programmingEvidence(store, focus) {
  const relevant = tokens(focus);
  const related = areas.filter(({ cue }) => cue.test(focus));
  if (!relevant.size) return [];
  const courses = (store.courses?.() ?? []).filter(course => course.subjectModule?.id === "programming").slice(0, 12);
  const matches = [];
  for (const course of courses) {
    for (const item of store.records?.evidence(course.id) ?? []) {
      const topic = item.skill + " " + item.question;
      const score = [...tokens(topic)].filter(word => relevant.has(word)).length * 2 +
        related.filter(({ cue }) => cue.test(topic)).length;
      if (score) matches.push({ item, score, course });
    }
  }
  const seen = new Set();
  return matches.sort((a, b) => b.score - a.score || b.item.id - a.item.id).filter(({ item }) => {
    const key = item.skill + ":" + item.question;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6).map(({ item, course }) => ({
    evidenceId: item.id, course: course.title.slice(0, 95), skill: item.skill.slice(0, 125),
    result: item.correct ? item.help === "none" ? "unassisted-success" : "success-with-unknown-or-used-help" : "needs-review",
    ...(item.misconception && { misconception: item.misconception.slice(0, 100) }),
  }));
}
