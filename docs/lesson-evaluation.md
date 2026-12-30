# Lesson quality evaluation

Use the same prompts, model, reasoning level, course size, research setting and machine for both revisions. The fixed panel covers language, programming, art, history, perfumery, sewing, sport and astronomy. Use fresh learner state. Score anonymized pairs in shuffled order. Record observations or a counterexample for each score.

| Measure | What earns a 4 |
| --- | --- |
| Accuracy | The worked example, feedback and sources agree. Assumptions and limits are clear. |
| Example | One concrete case exposes the deciding step and a meaningful contrast. |
| Clarity | A learner can explain why the result follows without rereading filler. |
| Path | Prerequisites precede their use. The course moves from a worked model through guided practice to a new case. |
| Practice | The learner does the target skill and can check the result against a clear criterion. |
| Visual and controls | The model is readable at 320px and desktop sizes and the action visibly changes the model or result. |

Score each measure from 0 to 4. Use 0 for absent or actively misleading, 1 for major gaps, 2 for usable with omissions and 3 for sound with a minor weakness. Report the mean across all six measures for course quality and the mean of Accuracy, Example, Clarity and Path for teaching quality. Also report raw scores alongside relative changes. The 50% and 80% figures are exploratory targets. Report unavailable scores and paired sample size.

Record first lesson, course completion and verified interaction time separately. Record provider-reported input and output tokens, the number of generation and repair requests and available source telemetry. A missing provider count is unknown. Timing on the demo provider measures application overhead and test fixtures, not a live model's teaching quality.

Run `node scripts/evaluate-lessons.mjs --live` after building the app. Use `--topics=language,history` for a smaller paired sample. The report contains the plan, lesson text, reference URLs, activity kinds, validation results and timings. Keep live evaluation reports outside Git.

Use `--plan-only` for comparable three-lesson outlines.

## Short practice panel

After building the app, run `node scripts/evaluate-lessons.mjs --quick --live` for three single lessons. This uses the configured Codex account with low reasoning effort and web research off. It incurs provider usage. Leave off `--live` to exercise the harness with demo responses. Keep real provider outputs in a private working directory.

| Probe | Check in the reader |
| --- | --- |
| JavaScript array boundaries | Start with a normal input and an empty array. Change the implementation and make sure a stale pass disappears. |
| English concession | Hide the model and write for a different situation. A valid alternative should survive revision. Copying should lead to another try. |
| Colour context | Hold the sample constant, change the surroundings and explain the perceived change. |

One paired local run against `b52e50d` measured the following totals. Each column includes all three lessons and any retries.

| Measure | Baseline | Candidate |
| --- | ---: | ---: |
| Completion time | 129.76 s | 64.45 s |
| Provider input tokens | 42,474 | 36,851 |
| Provider output tokens | 1,988 | 2,003 |
| Provider turns | 4 | 4 |

English needed an extra turn on the candidate and used 18,755 input tokens versus 12,898 on the baseline. Time depends on provider load and repairs. These are development observations from a small sample. Measure again after prompt changes. A faster response alone provides no evidence of improved learning.

### Teaching checks

- Start with one visible decision and a way to resume after an interruption. Keep optional help nearby. See [W3C guidance on supporting focus](https://www.w3.org/WAI/WCAG2/supplemental/objectives/o5-user-focus/).
- Show a worked step and then give the learner a changed case. Return to it later without the cue. See the [IES practice guide on organizing study](https://ies.ed.gov/ncee/wwc/PracticeGuide/1).
- Track independent application separately from completion or success after help. Check a fresh task and record the time and hints needed. See [research on transfer after retrieval practice](https://pubmed.ncbi.nlm.nih.gov/29733621/).
- In a language lesson, ask for a new phrase in context after the example disappears. Check meaning as well as form. See [research on receptive and productive word retrieval](https://www.jstage.jst.go.jp/article/katejournal/30/0/30_11/_article/-char/en/).

## 0.5.0 pilot

The eight one-lesson prompts ran against `af6aba7` and 0.5.0 development snapshots using Codex `gpt-6.2-sol` with medium reasoning and research enabled. The candidate column uses the latest completed attempt per topic. This was an unblinded single-reviewer pilot. Runs used the same host and settings, with some concurrent execution and provider cache differences. The numbers describe this panel and include actual repair turns.

| Topic | Lesson time before → after | Input / output tokens before → after | Quality / 24 before → after | Observation |
| --- | ---: | ---: | ---: | --- |
| Language | 42.2 → 33.0 s | 15,738 / 1,173 → 13,697 / 1,047 | 23 → 23 | Both had a supported recommendation and a verified rewrite. |
| Programming | 49.3 → 49.7 s | 13,902 / 1,743 → 13,599 / 1,771 | 23 → 21 | The older starter tested more boundary faults. |
| Art | 121.6 → 60.7 s | 34,669 / 4,132 → 13,221 / 1,875 | 20 → 24 | The new lesson examines the museum reproduction and asks for new evidence from it. |
| History | 54.8 → 64.0 s | 13,898 / 1,747 → 13,896 / 2,129 | 21 → 24 | A model-wing decision uses numbers, records consequences, and cites the historical source. |
| Perfumery | 43.1 → 43.7 s | 23,934 / 1,269 → 23,489 / 1,269 | 23 → 23 | Both verified a blending exercise and distinguished mass from share. |
| Sewing | 63.4 → 54.1 s | 13,624 / 2,392 → 13,085 / 1,788 | 21 → 22 | The cut width now changes along with the pattern. The transfer still asked for a sketch outside the supplied model. |
| Sport | 63.4 → 73.4 s | 13,402 / 2,033 → 23,137 / 2,419 | 20 → 23 | The revised lesson cites a specific drill, verifies a pose sequence, and gives an in-lesson transfer. |
| Astronomy | 48.8 → 55.6 s | 13,620 / 1,550 → 13,604 / 1,714 | 20 → 23 | The learner moves the Moon and judges a separate eclipse case. The opening and scene used different orientations, so subsequent authoring guidance specifies the scene's framing. |

Course quality averaged 3.56 → 3.81 out of 4. Accuracy, example, clarity, and path averaged 3.84 → 3.91. Both revisions produced at least one verified activity in all eight selected runs. Mean lesson time was 60.8 → 54.3 seconds. Total provider tokens were 158,826 → 141,740 across 11 → 10 turns. Art drove most of the time and token savings. Earlier candidate runs included history and sport activity fallbacks and a 69.4-second sewing run. The two three-lesson plan comparisons added explicit prerequisites and tighter sourcing, while language took 33.6 → 38.8 seconds and history took 31.9 → 42.3 seconds. This pilot did not meet the exploratory quality targets. A larger, blinded panel with repeated runs is needed to establish a stable speed or quality improvement.

Candidate research made one to three requests per lesson and read 22 to 365,920 bytes of source responses. These counts exclude image downloads in the browser. The baseline did not record source request counts or bytes.

## Composed-scene pilot

Run `node scripts/evaluate-lessons.mjs --live --composed` for the targeted four-topic panel. This panel probes tool selection and verification on new subjects. It does not measure a speed improvement against the earlier baseline.

| Prompt | Model-selected visual | Verified | Wall time | Provider turns |
| --- | --- | --- | ---: | ---: |
| View Saturn’s rings edge-on | Flat SVG | Yes | 78.6 s | 2 |
| Draw a running stitch and view the fabric back | Flat SVG | Yes | 189.9 s | 3 |
| Inspect an articulated linkage from different angles | Three.js | Yes | 76.1 s | 1 |
| Compare the phase of two signals | Flat SVG | Yes | 145.1 s | 2 |

The four trials used Codex `gpt-6.2-sol` with medium reasoning. Each lesson selected the composed-scene recipe and a rendered interaction passed verification. The model chose the flat view in three cases. These development runs included retries and took place before the final SVG projection option was added. Separately, the browser suite checks the projection without making a Three.js request and checks the Three.js path when available.

A follow-up phase-delay run exposed two authoring problems. A reviewer replaced a suitable composition with a parameter-only tool, and a later author used underscores in several valid visual names. The reviewer now sees the scene's curve and controls and keeps composition repairs within the same recipe kind. The contract accepts those identifiers. The exact model-authored two-curve scene from the failed run was replayed after the fix and passed the browser verifier.

## Background drafting pilot

The same approved three-lesson sewing plan was built in fresh workspaces with Codex `gpt-6.2-sol`, low reasoning and research off. This comparison used one run per version.

| Measure | One lesson per request | Later lessons drafted together |
| --- | ---: | ---: |
| First lesson ready | 33.77 s | 33.76 s |
| Full course ready | 115.70 s | 102.81 s |
| Drafting requests | 3 | 2 |
| Total input and output tokens across all turns | 68,116 | 56,355 |
| Verified lesson interactions | 2 of 3 | 3 of 3 |

Both runs included two repairs and one independent review. The grouped draft kept the same worked example across its first two lessons. Its final lesson verified a branching repair exercise. The separate draft's final lesson fell back to a written exercise. Provider cache hits differed between runs, so these token totals cannot establish savings in billed usage.
