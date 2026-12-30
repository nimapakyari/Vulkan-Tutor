# Interaction review for Vulkan 1.0

The course and live selectors share the recipe registry. It contained 76 kinds at verification. Each row below represents a separate compiled fixture. The Chromium validator exercised each fixture’s own declared operations and checked the resulting DOM. For scene fixtures it repeated the operations by keyboard at 320 CSS pixels with reduced motion and checked horizontal overflow. The media fixture used the media validator. These checks establish observable renderer behaviour for specific inputs.

The control column lists identifiers from the actual exercise, with a count for further controls used by that fixture. **Frame** indicates that the renderer implements a save-state call. The guided host also checkpoints the board identity, snapshot, submission, verdict and help. **Session** means only the enclosing session has a checkpoint. The render run did not replay every possible combination of error, hint, skip and restore for every variant. Course-level return, replacement, explicit help, skipping and recovery are exercised separately.

| Kind | Task and observable operation | Fixture inputs | Assessment or readout | State | Controls exercised | Decision for new guided courses | Browser |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rule-lab | Infer a rule from examples and verify a counterexample | `examples`, `actions`, `solution` | rule and solution | Frame | `move-1`, `move-0`, `board-check` | Keep as checked practice | Passed |
| network-lab | Build a route through a graph | `nodes`, `edges`, `goal` | graph goal | Frame | `move-1`, `move-2`, `board-check` | Keep as checked practice | Passed |
| move-lab | Rearrange pieces into a target state | `pieces`, `goal` | piece goal | Frame | `move-3`, `move-2`, `board-check` | Keep as checked practice | Passed |
| field-lab | Reach a target on a constrained grid | `grid`, `goal` | grid goal | Frame | `move-2`, `move-1`, `move-4` + 2 | Keep as checked practice | Passed |
| constraint-lab | Choose a set satisfying simultaneous constraints | `goal` | constraint solver | Frame | `move-1`, `move-2`, `board-check` | Keep as checked practice | Passed |
| cascade-lab | Predict how changing one input affects later stages | `input`, `values`, `steps` | per-stage prediction | Frame | `cascade-answer`, `cascade-check`, `cascade-next` + 1 | Keep as checked practice | Passed |
| transition-lab | Apply events to a running state | `fields`, `start`, `events` | expected field values | Frame | `transition-field-1`, `transition-check`, `transition-next` | Keep as checked practice | Passed |
| trend-lab | Find a trend across groups and time periods | `unit`, `periods`, `rows`, `targets` | target cells | Frame | `trend-row-0`, `trend-check` | Keep as checked practice | Passed |
| cohort-lab | Compare outcomes across grouped records | `rows`, `group`, `outcome` | group calculation | Frame | `option-0`, `lab-check`, `option-2` | Keep as checked practice | Passed |
| pipeline-lab | Put data transformations into dependency order | `stages` | stage order | Frame | `lab-check`, `option-0`, `option-1` + 1 | Keep as checked practice | Passed |
| stack-lab | Predict a variable in a stack frame | `lines`, `fields`, `frames`, `predict` | computed frame | Frame | `lab-step`, `lab-answer`, `lab-check` | Keep as checked practice | Passed |
| schedule-lab | Choose jobs that meet the deadline | `deadline`, `jobs` | feasibility and schedule | Frame | `lab-check`, `job-1` | Keep as checked practice | Passed |
| compare-lab | Choose a run meeting a resource budget | `inputs`, `metrics`, `runs`, `budget`, `target` | run metrics | Frame | `lab-step`, `option-1`, `lab-check` + 1 | Keep as checked practice | Passed |
| coverage-lab | Choose tests that distinguish faulty implementations | `variants`, `cases` | coverage of variants | Frame | `lab-check`, `option-0`, `option-1` | Keep as checked practice | Passed |
| window-lab | Select a contiguous window satisfying a condition | `values`, `goal` | window constraint | Frame | `lab-check`, `option-0`, `option-2` | Keep as checked practice | Passed |
| grid-lab | Compute a cell from its neighbours | `grid`, `cell`, `rule` | grid recurrence | Frame | `option-3`, `lab-answer`, `lab-check` | Keep as checked practice | Passed |
| composed-scene | Change geometry and read a derived quantity | `view`, `extent`, `controls`, `measures`, `marks`, `readings`, `tests` | optional goal expression | Session | `composition-tilt` | Use as practice with explicit check | Passed |
| table-lab | Group and aggregate a table | `columns`, `rows`, `group`, `filter`, `operation` | aggregation | Frame | `table-group-0`, `table-cell-0-1`, `table-operation` + 1 | Keep as checked practice | Passed |
| plot-lab | Select evidence on named axes | `view`, `axes`, `checkpoint`, `marks` | optional checkpoint | Session | `workshop-pick-1`, `workshop-checkpoint`, `workshop-pick-0` | Use as practice with explicit check | Passed |
| timeline-lab | Locate a turning point in a series of events | `events` | optional checkpoint | Session | `workshop-pick-1`, `workshop-pick-0` | Use as practice with explicit check | Passed |
| phase-lab | Move the Moon and identify the resulting phase | `start`, `target` | optional target | Session | `phase-angle` | Use as practice with explicit check | Passed |
| event-lab | Repeat an event and compare a guarded register | `register`, `events` | observe state | Session | `event-send-0`, `event-guard`, `event-send-1` | Keep for demonstration or review | Passed |
| match-lab | Link related items and explain the relationship | `exampleLang`, `pairs` | pair identity | Frame | `match-left-0`, `match-right-1`, `match-right-0` | Keep as checked practice | Passed |
| recall-lab | Retrieve a phrase in two contexts | `exampleLang`, `items` | accepted equivalents | Frame | `phrase-input`, `phrase-check` | Keep as checked practice | Passed |
| edit-lab | Find and repair an erroneous chunk | `exampleLang`, `items` | location and alternatives | Frame | `phrase-part-2`, `phrase-input`, `phrase-check` | Keep as checked practice | Passed |
| gap-lab | Complete a constrained gap | `rounds` | accepted alternatives | Frame | `gap-answer`, `gap-check` | Keep as checked practice | Passed |
| listening-set | Extract details from an original recording | `context`, `audioLanguage`, `script`, `questions` | accepted answers | Frame | `listening-0-1`, `listening-check` | Keep as checked practice | Passed |
| inspect-lab | Separate observation from interpretation at a marked location | `image`, `pins` | optional checkpoint | Session | `workshop-pick-1`, `workshop-pick-0` | Use as practice with explicit check | Passed |
| parameter-lab | Vary an input and inspect the calculated quantity | `visual`, `operation`, `result`, `inputs` | derived measure | Session | `workshop-level-0`, `workshop-reset` | Keep for demonstration or review | Passed |
| motion-lab | Compare positions across frames | `tracks`, `links`, `frames` | optional checkpoint | Session | `workshop-pick-1`, `workshop-pick-0` | Use as practice with explicit check | Passed |
| decision-lab | Follow the consequences of a branching decision | `nodes` | branch outcome | Session | `workshop-branch-0`, `workshop-branch-reset` | Use as practice with explicit check | Passed |
| sequence-lab | Order scrambled steps | `pieces`, `order`, `retry` | solution order | Session | `workshop-piece-0`, `workshop-piece-1`, `workshop-piece-2` + 1 | Keep as checked practice | Passed |
| illustration | Reveal labels or layers and compare features | `task`, `layers`, `mix` | observe state | Frame | `dose-0` | Keep for demonstration or review | Passed |
| canvas | Construct a diagram and test its connections | `mode`, `task`, `nodes`, `links` | optional graph goal | Frame | `canvas-node-0`, `canvas-reset` | Use as practice with explicit check | Passed |
| register-shift | Adapt wording to a change of audience | `situation`, `intent`, `exampleLang`, `contexts` | compare a draft | Frame | `register-context-1`, `register-draft`, `register-example` | Keep for demonstration or review | Passed |
| programming-lab | Predict a result in a bounded computing model | `mode`, `model` | model result | Frame | `programming-lab-choice-0`, `programming-lab-check`, `programming-lab-choice-1` | Keep as checked practice | Passed |
| computing-workbench | Adjust a model and compare predicted outputs | `mode`, `model` | experiment goal | Frame | `experiment-check`, `experiment-option-0-1`, `experiment-option-1-1` | Keep as checked practice | Passed |
| algorithm-sort | Step through a sorting trace | `algorithm`, `values` | observe indices | Session | `lab-next`, `lab-step` | Keep for demonstration or review | Passed |
| array-lab | Identify a cell affected by a mutation | `topic`, `mode`, `values`, `index`, `value` | index and value | Frame | `array-cell-1`, `array-check`, `array-cell-0` + 3 | Keep as checked practice | Passed |
| distribution | Change a sample and inspect its distribution | `caption`, `control`, `unit`, `values`, `initial` | derived measure | Session | `distribution-input` | Keep for demonstration or review | Passed |
| buffer-trace | Follow operations through a bounded buffer | `mode`, `operations` | observe queue state | Session | `lab-next`, `lab-step` | Keep for demonstration or review | Passed |
| focus-order | Compare keyboard traversal orders | `elements`, `orders` | observe traversal | Session | `lab-next`, `lab-choice-1` | Keep for demonstration or review | Passed |
| step-motion | Inspect object movement across frames | `caption`, `objects`, `frames` | observe transitions | Session | `lab-choice-1`, `lab-choice-0` | Keep for demonstration or review | Passed |
| ux-scale | Measure a visual design attribute against a sample | `mode`, `sample` | compare measurements | Session | `lab-choice-1`, `lab-choice-2` | Keep for demonstration or review | Passed |
| palette-audit | Compare colour choices and their effects | `sample`, `palettes` | inspect palette | Session | `lab-choice-1`, `lab-choice-0` | Keep for demonstration or review | Passed |
| source-compare | Compare evidence for a claim | `claim`, `sources` | inspect evidence | Session | `lab-choice-1`, `lab-choice-0` | Keep for demonstration or review | Passed |
| search-strategy | Compare the consequences of query choices | `goal`, `queries` | inspect results | Session | `lab-choice-1`, `lab-choice-0` | Keep for demonstration or review | Passed |
| studio | Explore an instrumented studio experiment | `preset` | preset-specific readouts | Session | `studio-control-0`, `studio-control-1` | Keep for demonstration or review | Passed |
| refraction | Change the incident angle and observe the refracted ray | `angle`, `transmitted`, `reflected`, `from`, `to` | physical model | Session | `scene-control` | Keep for demonstration or review | Passed |
| orbit | Change the orbit radius and compare periods | `radius`, `period`, `years`, `play`, `pause`, `step` | physical model | Session | `scene-control` | Keep for demonstration or review | Passed |
| rc | Change a load and follow voltage over time | `supplyV`, `initialV`, `sourceKOhm`, `capacitanceMicroF`, `loadsKOhm` | physical model | Session | `rc-load-2`, `rc-jump`, `rc-time-input` | Keep for demonstration or review | Passed |
| diagram | Compare labelled diagram states | `description`, `states` | inspect differences | Session | `scene-choice-1`, `scene-choice-0` | Keep for demonstration or review | Passed |
| chart | Compare named series and their values | `control`, `graph` | inspect values | Session | `scene-choice-2`, `scene-choice-0` | Keep for demonstration or review | Passed |
| color-context | Hold a colour constant while changing its surround | `mode` | perceptual comparison | Frame | `context-compare`, `context-swap`, `context-strength` | Keep for demonstration or review | Passed |
| fretboard | Locate the same pitch at another string position | `firstFret`, `reference` | optional target pitch | Frame | `guitar-position-16` | Use as practice with explicit check | Passed |
| guitar-score | Relate a score position to a fingering | `tempo`, `beats`, `measures` | track selected note | Session | `guitar-score-note-0` | Keep for demonstration or review | Passed |
| notation | Follow notation with playback and stepping | `clef`, `beats`, `tempo`, `measures` | track selected note | Session | `notation-next` | Keep for demonstration or review | Passed |
| binary-search | Move through search boundaries on sorted data | `values`, `targets` | observe bounds | Session | `search-forward`, `search-target-1` | Keep for demonstration or review | Passed |
| classifier | Move a threshold and compare classifications | `positiveLabel`, `samples` | computed counts | Session | `classifier-threshold` | Keep for demonstration or review | Passed |
| dialogue | Compare replies in a conversation | `setup`, `exampleLang`, `choices` | compare consequences | Session | `scene-choice-1`, `scene-choice-0` | Keep for demonstration or review | Passed |
| focus | Move a focusing word and compare its effect | `exampleLang`, `word`, `parts`, `placements` | inspect meaning | Session | `focus-word`, `focus-slot-0` | Keep for demonstration or review | Passed |
| tense-timeline | Compare time windows and revise a sentence | `situation`, `event`, `outsideBefore`, `closed`, `through` | compare a draft | Frame | `tense-window-1`, `tense-draft`, `tense-reveal` + 1 | Keep for demonstration or review | Passed |
| voice-shift | Change voice and preserve meaning in a new sentence | `situation`, `agent`, `receiver`, `activeVerb`, `be`, `participle`, `activeWhy`, `passiveWhy`, `task`, `sample` | compare a draft | Frame | `voice-passive`, `voice-by`, `voice-draft` + 1 | Keep for demonstration or review | Passed |
| clause-scope | Predict who a clause includes after a punctuation change | `icon`, `guided`, `transfer` | transfer check | Frame | `scope-add`, `scope-next`, `scope-check` | Keep as checked practice | Passed |
| word | Compare usages of one word | `exampleLang`, `term`, `examples` | reveal and compare | Frame | `word-choice-1`, `word-reveal`, `word-choice-0` | Keep for demonstration or review | Passed |
| flashcards | Retrieve a term before revealing it | `termLanguage`, `cards` | self-review | Frame | `deck-card`, `deck-next`, `deck-index-toggle` + 1 | Keep for demonstration or review | Passed |
| compose | Assemble a reply from phrases | `exampleLang`, `icon`, `incoming`, `hint`, `end`, `tiles`, `answers`, `repair` | accepted sequences | Frame | `compose-tile-3`, `compose-tile-0`, `compose-tile-2` + 3 | Keep as checked practice | Passed |
| writing | Draft and revise using a source and explicit criteria | `reveal`, `example`, `tip`, `exampleLang`, `checks`, `reason`, `graph` | tutor review of submitted draft | Frame | `scene-draft`, `scene-reveal` | Keep for rubric review | Passed |
| language-lab | Retrieve a phrase or practise a contextual response | `exampleLang`, `situation`, `turns` | mode-specific rubric | Frame | `lab-draft`, `lab-check`, `lab-reveal` | Use as practice with explicit check | Passed |
| reading-evidence | Choose evidence for a claim | `passageLang`, `passage`, `items` | verdict and evidence | Frame | `reading-line-1`, `reading-true`, `reading-check` + 1 | Keep as checked practice | Passed |
| reading-headings | Match a paragraph to its main idea | `passageLang`, `headings`, `paragraphs` | heading key | Frame | `headings-show`, `headings-option-2`, `headings-check` + 1 | Keep as checked practice | Passed |
| worked | Follow a worked method and try a new problem | `steps`, `transfer` | compare solution | Frame | `scene-worked-action`, `scene-worked-draft` | Keep for demonstration or review | Passed |
| code-trace | Follow variable changes without executing learner code | `codeLanguage`, `source`, `watch`, `cases` | authored trace | Frame | `trace-next`, `trace-scrub`, `trace-case` | Keep for demonstration or review | Passed |
| code | Explore the small embedded code example | `run`, `output`, `error`, `source`, `sample` | restricted legacy evaluator | Session | `scene-source`, `scene-run` | Use runnable code board for new assessed code | Passed |
| quiz | Choose one response to a short question | `question`, `choices`, `correct` | choice key | Frame | `scene-choice-1`, `scene-choice-0` | Keep as checked practice | Passed |
| media | Play an approved clip and bookmark relevant moments | `asset`, `moments` | inspect timestamps | Frame | Native player | Keep for demonstration or review | Passed |

## Shared engines and saved courses

The five goal-based board families share movement, selection, checking and save-state infrastructure. Sorting, binary search, code tracing and the computing workbench retain their subject-specific representations. For an implementation objective, the final task uses the runnable editor. An authored trace can illustrate how the algorithm works. Course quiz, short prediction and recall deck keep their own scope and history. The guided selector uses a declared goal or a writing rubric before promoting a demonstration to independent practice.

SceneSpec is a separate, typed scene engine. Its renderer and validation distinguish demonstration, exploration, manipulation and exercise. Composed scenes and studio/workbench presets are parameterized families. The inventory counts a registered kind once, regardless of the number of presets or learner-generated variants. Saved HTML and existing scene versions continue to open in lesson material.

| Native board | Learner operation | Assessment and persistence | Overlap and decision |
| --- | --- | --- | --- |
| Code | Edit, run and submit cases | Runtime status, stdout, current code, cursor, per-case verdict | Use for executable transfer. Keep authored traces for teaching. |
| Writing | Draft or dictate a response | Rubric feedback, draft and selection. Numeric tasks use their exact key. | Use for open transfer and rewrites. Keep structured chart-writing cards when available. |
| Reading | Select a sentence or span and explain | Tutor reviews passage, evidence range and response | Use for open evidence. Keep keyed reading sets for multi-item practice. |
| Sequence | Select or order items | Restores selection. Authored choices use their stored keys. Generated keyed tasks check indices. | Use for genuine choices and sequencing. |
| Data | Edit or compare table values | Save rows, starting values and explanation. Review the actual changes. | Use for small editable tables. Use table-lab for aggregation. |
| Diagram | Connect named nodes | Save edges and explain the decision | Use for a simple network. Use a goal-driven canvas when topology has a fixed key. |
| Physics | Change inputs and record a run | Save input settings and measurements, recompute readouts | Use for pendulum and projectile models. |
| Scene | Rotate an assembly and select a part | Restore view, selection and written observation | Use for spatial inspection. Use a composed scene for measured construction. |

The activity board recompiles an approved recipe. The published board resolves the lesson’s verified artifact by ID and content digest. Both reuse the sandbox and renderer. Inline code, choice, calculation, rewrite and speaking/writing task fences continue through the existing lesson parser. A versioned figure, table, formula, drawing or read-only editor can appear in a teaching step without opening the independent exercise.
