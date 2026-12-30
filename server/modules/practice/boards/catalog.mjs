// Offer the planner a short action, then give the writer just the relevant group of rules.
// The complete descriptions remain available to the verifier and to repair requests.
export const boards = [
  {
    kind:"rule-lab",
    action:"Invent a set of moves. Let the learner compose one rule that transforms two different examples to their targets",
    fields:"examples:two distinct equal-length rows of 1–5 short strings ≤12 or integers −99…99. actions:2–5 {label ≤24, ONE operation} objects. solution:2–4 zero-based action indices, reuse allowed. The compiler runs these on both inputs to derive goals. Change both inputs, avoid shortcuts. Operations:",
    options:[
      [/./u,"order","permutation of indices, e.g. [1,0] to swap two columns"],
      [/./u,"replace","1–8 string pairs [[from,to],…] applied simultaneously, other values stay"],
      [/./u,"add or multiply","add a nonzero integer ±20 or multiply by 2–5. Numeric rows only, omit replace"],
    ],
    cue:/\b(?:compos\w+ (?:a |one )?(?:rule|function)|function composition|rule induction|successive transformations?|transformation rules?|word formation|substitution rules?|linear transformations?|pipeline of operations|rewrite rules?)\b|ترکیب توابع|قاعدهٔ تبدیل/iu,
  },
  {
    kind:"network-lab",
    action:"Touch a fixed undirected graph for ONE goal: cheapest route, spanning tree, cut, BFS or DFS visit order, pairs, critical links or conflict groups. One start, fixed costs. Use a new case for changed inputs",
    fields:"nodes:3–6 unique labels ≤6 in alphabetical order, edges:2–9 unique undirected [nodeIndex,nodeIndex,cost?] forming one connected graph. Positive integer costs 1–999 default to 1. One fixed challenge. Never promise editable edges, a new start on reset or changing costs. Traversal has a fork and a solution different from node order. Keep the visit order hidden.",
    options:[
      [/\b(?:shortest|cheapest|weighted|dijkstra|paths?|routing|routes?|networks?|graphs?)\b|کوتاه.?ترین|گراف|مسیر/iu,"path","from,to · cheapest route. Set contrast:true for fewest hops vs lowest cost. Then every cheapest route must use more hops. Feedback sums actual costs"],
      [/\b(?:cut|disconnect|isolation|bottleneck|capacity|sever)\b|قطع|گلوگاه/iu,"cut","from,to · cheapest disconnection"],
      [/\b(?:mst|kruskal|prim|spanning|cables?|wiring)\b|درخت پوشا/iu,"span","connect all nodes for least cost"],
      [/\b(?:matching|pairs?|partners?|pairing)\b|جفت/iu,"match","most disjoint pairs"],
      [/\b(?:colo[u]?ring|slots?|conflicts?|scheduling|interference|register allocation)\b|رنگ.?آمیزی|تداخل/iu,"separate","groups:2 or 3 · assign adjacent nodes different groups"],
      [/\b(?:travers\w+|bfs|dfs|breadth|depth.first|visit|queue|stack|trees?)\b|پیمایش/iu,"visit",'start,order:"depth"|"breadth" · DFS or BFS visiting neighbors by node index'],
      [/\b(?:bridges?|resilien\w+|fragile|single point of failure)\b|تاب.?آوری/iu,"bridges","mark individually indispensable links, include at least one"],
    ],
  },
  {
    kind:"field-lab",
    action:"Paint a transformation or overlap, grow a region, sweep a filter, apply a local rule or trace a route on a grid",
    fields:'grid:2–5 equal binary strings of width 2–5 e.g. ["100","011","000"]. Positions are [row,column]. Require a non-empty result.',
    options:[
      [/\b(?:rotate|rotation|reflection|mirror|symmetry|transpose|transform\w*|orientation|pattern|tiling|embroidery)\b|تبدیل|تقارن|چرخش/iu,"transform","operation:turnRight|turnLeft|halfTurn|flipRows|flipColumns|transpose · asymmetric input"],
      [/\b(?:region|flood.?fill|neighbou?r\w*|islands?|connected components?|connectivity|pixels?)\b|ناحیه|همسای/iu,"region","start,neighbors:4|8 · select all connected cells equal to start"],
      [/\b(?:stencils?|convolution|kernels?|filters?|image processing|computer vision)\b|فیلتر|کانولوشن/iu,"stencil","weights:2×2 integer matrix (−9…9) · locate patch maximizing the unflipped weighted sum"],
      [/\b(?:mask\w*|intersection|union|difference of sets|xor|overlap|boolean|sets?)\b|اشتراک|اجتماع|هم.?پوشانی/iu,"mask","other:second grid of same size,operation:union|intersection|difference|xor"],
      [/\b(?:mazes?|obstacles?|pathfinding|grid|map navigation|robotics?)\b|مانع|شبکهٔ مربعی/iu,"route","start,end · shortest orthogonal path through zeros, ≥2 steps"],
      [/\b(?:cellular|automata|emergence|local rules?|next generation)\b|خودکار سلولی/iu,"neighbors","born,survive:lists of 1–4 neighbor counts 0–8 for one update, outside dead"],
    ],
  },
  {
    kind:"move-lab",
    action:"Move pieces by hand. Swap, merge two runs, split by a pivot, repair a heap or find a pair or increasing subsequence",
    fields:"pieces:3–10 integers −99…99. Only swap also accepts short strings ≤12.",
    options:[
      [/\b(?:swap|reorder|permutation|arrang\w*|shuffle|exchange|adjacent|bubble sort|word order|revers\w*)\b|جابه.?جا|جایگشت/iu,"swap","target:permutation of pieces,adjacent?:true · swap pairs to reach it"],
      [/\b(?:merge|merging|sorted lists?|queues?)\b|ادغام/iu,"merge","split:first run length · two ascending runs ≥2 each, take left first for ties"],
      [/\b(?:partition|pivot|quicksort|quickselect|sorting)\b|محور|افراز/iu,"partition","pivot:integer · select values strictly below it"],
      [/\b(?:increasing|subsequence|lis)\b|زیردنباله/iu,"subsequence","longest strictly increasing subsequence, length ≥2, use mixed order"],
      [/\b(?:two.sum|pair sum|pairs?|complement|two pointers?)\b|مکمل/iu,"pair","target:integer · use two distinct positions with that sum"],
      [/\b(?:heaps?|priority queue|heapify|parent.child|tree invariant)\b|هیپ|صف اولویت/iu,"heap","order:min|max · repair a broken heap given in level order"],
    ],
  },
  {
    kind:"constraint-lab",
    action:"Choose a combination under a budget, trace a trade-off frontier, isolate one variable or select supporting evidence",
    fields:"Put task-specific fields inside goal. Use labels ≤20. Items are 3–8 unique [name,cost,gain] rows with positive integers 1–999, axes:[costLabel,gainLabel].",
    options:[
      [/\b(?:budget|knapsack|pack\w*|capacity|allocat\w+|constraint\w*|optimi[sz]\w*)\b|بودجه|کوله.?پشتی/iu,"budget","items,axes,limit:integer ≤999 · maximize total gain under cost limit, each item fits but all together exceed limit"],
      [/\b(?:frontier|pareto|trade.?offs?|efficien\w*|dominat\w+|cost.benefit)\b|موازنه/iu,"frontier","items,axes · select all non-dominated rows, minimize cost and maximize gain, include a dominated row"],
      [/\b(?:compar\w*|experiment\w*|variables?|confound\w*|ablation|controlled|caus\w+|isolate|evidence)\b|آزمایش|متغیر/iu,"isolate","factors:2–3 names,vary:factor index,outcome:label,rows:3–6 arrays of strings for factors then outcome · include one controlled pair and one confound"],
      [/\b(?:claim|argu\w+|evidence|supporting|relevance|details|essay)\b|ادعا|استدلال|شواهد/iu,"support","claim ≤95,excerpts:3–6 [text ≤78,boolean supports] · include plausible irrelevant details, avoid debatable labels"],
    ],
  },
];

export function matchingBoards(focus) {
  return boards.filter(board => board.cue ? board.cue.test(focus) : board.options.some(([match])=>match.test(focus))).map(board=>board.kind);
}

export function boardDirections(board, focus = "") {
  const relevant = board.options.filter(([match])=>match.test(focus));
  const options = relevant.length ? relevant : board.options;
  return "prompt ≤120 (single concrete task, keep target answers hidden), why ≤155 (the principle), zero-based indices. " + board.fields +
    (board.kind==="rule-lab" ? " " : " Use one goal object {type,...} from: ") + options.map(([,kind,fields]) => kind+" ("+fields+")").join(", ") +
    ". Solutions computed locally. No other fields.";
}
