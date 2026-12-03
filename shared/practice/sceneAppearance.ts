// The host supplies these appearance rules for both new recipes and saved HTML snapshots.
export const sceneAppearance = `
  html:root {
    --stage:var(--activity-surface); --paper:var(--activity-control);
    --accent:var(--activity-accent); --soft-line:var(--activity-line);
  }
  html[data-any-embedded] body { padding:0; }
  /* The lesson owns the width and leading edge, including for previously saved activities. */
  html[data-any-embedded] :is([data-any-scene],[data-any-layout-root],[data-any-activity-root]) {
    inline-size:100%!important; max-inline-size:100%!important;
    min-inline-size:0; margin-inline:0!important; justify-self:start!important; text-align:start;
  }
  html[data-any-embedded] [data-any-scene] > :is([data-any-figure],[data-any-controls],[data-any-result]) {
    justify-self:stretch; min-inline-size:0; margin-inline:0;
  }
  html[data-any-embedded] [data-any-figure] :is(img,video) {
    max-block-size:var(--practice-stage-max,22rem); object-fit:contain; object-position:left center;
  }
  html[data-any-embedded] [data-any-figure]:dir(rtl) :is(img,video) { object-position:right center; }
  html[data-any-embedded] .recipe { font-size:var(--practice-type,.9375rem); }
  html[data-any-embedded] .recipe[data-scene-kind=diagram] > [data-any-figure] { background:transparent; border:0; padding:0; }
  html[data-any-embedded] .recipe:is([data-scene-kind=canvas],[data-scene-kind=chart],
    [data-scene-kind=orbit],[data-scene-kind=refraction],[data-scene-kind=illustration]) {
    max-inline-size:var(--practice-figure-measure)!important;
  }
  html[data-any-embedded] .recipe[data-scene-kind=diagram] {
    max-inline-size:clamp(min(100%,22rem), var(--practice-diagram-width,46rem), var(--practice-figure-measure,46rem))!important;
  }
  html[data-any-embedded] .recipe[data-scene-kind=canvas]:has(#canvas-board[data-mode=triangle]) {
    max-inline-size:var(--practice-square-measure)!important;
  }
  html[data-any-embedded] :is(.art-study figure,.recipe .guitar-model,.recipe .guitar-score-bar svg,
    .recipe .applied-stage .scene-svg,.recipe .distribution-dots,.recipe .applied-cells,.recipe .writing-evidence .scene-svg) {
    inline-size:100%; max-inline-size:var(--practice-figure-measure); margin-inline:0;
  }
  html[data-any-embedded] .recipe:is([data-scene-kind=rc],[data-scene-kind=studio]) > [data-any-figure] .scene-svg {
    max-inline-size:var(--practice-figure-measure);
    margin-inline:0;
  }
  html .art-study .color-controls > #sample-wall:not(:disabled) {
    background:var(--primary)!important; border-color:var(--primary); color:var(--on-primary)!important;
  }
  @media (hover:hover) and (pointer:fine) {
    html .art-study .color-controls > #sample-wall:not(:disabled):hover {
      background:var(--primary-hover)!important; border-color:var(--primary-hover);
    }
  }
  html .recipe[data-scene-kind=diagram] svg > .scene-grid { display:none; }
  html .recipe[data-scene-kind=diagram] svg.scene-svg {
    display:block; inline-size:100%; block-size:auto; max-block-size:var(--practice-stage-max,22rem); margin-inline:0;
  }
  html[data-any-embedded] .recipe textarea { field-sizing:content; }
  html .recipe :is(.lab-editor,.writing-editor,.writing-drills,.tense-editor,.voice-editor,.worked-editor,.register-draft) textarea {
    inline-size:min(100%,var(--answer-measure)); color-scheme:light;
  }
  html[data-any-embedded] .recipe .writing-editor textarea { inline-size:100%; }
  html .recipe select[data-scene-step-picker] {
    min-block-size:var(--control-size); max-inline-size:100%; min-inline-size:0;
    border:1px solid var(--soft-line); border-radius:var(--field-radius); color:var(--ink); background-color:var(--activity-control);
  }
  html .recipe [data-scene-step-picker] button { max-inline-size:100%; text-wrap:balance; overflow-wrap:anywhere; }
  html div[data-step-choices] {
    display:flex; flex:1 0 100%; flex-wrap:wrap; gap:.35rem; min-inline-size:0;
  }
  html :is([data-step-choices] button,select[data-step-choices]) {
    min-block-size:var(--control-size); max-inline-size:100%; padding:.32rem .62rem;
    border:1px solid var(--soft-line); background:var(--activity-control); color:var(--ink);
    overflow-wrap:anywhere;
  }
  html [data-step-choices] button[aria-pressed=true] {
    border-color:var(--accent-line); background:var(--accent); color:var(--on-accent);
  }
  @media (hover:hover) {
    html [data-step-choices] button:hover:not(:disabled) {
      background:var(--accent-hover); color:var(--on-accent);
    }
  }
  @media (forced-colors:none) {
    html input[type=range] {
      appearance:none; color-scheme:light; min-block-size:var(--control-size);
      background:transparent; color:var(--slider-thumb);
    }
    html input[type=range]::-webkit-slider-runnable-track {
      block-size:5px; background:var(--slider-track); border-radius:var(--radius-pill);
    }
    html input[type=range]::-moz-range-track {
      block-size:5px; background:var(--slider-track); border-radius:var(--radius-pill);
    }
    html input[type=range]::-webkit-slider-thumb {
      appearance:none; inline-size:20px; block-size:20px; margin-block-start:-7.5px;
      border:2px solid var(--paper); border-radius:var(--radius-pill); background:var(--slider-thumb); box-shadow:0 0 0 1px var(--slider-thumb);
    }
    html input[type=range]::-moz-range-thumb {
      box-sizing:border-box; inline-size:20px; block-size:20px;
      border:2px solid var(--paper); border-radius:var(--radius-pill); background:var(--slider-thumb); box-shadow:0 0 0 1px var(--slider-thumb);
    }
  }
  /* Keep the clause choices in place when switching examples changes the diagram's height. */
  html .recipe[data-scene-kind=clause-scope] > [data-any-controls] { grid-row:1; }
  html main.recipe { color:var(--ink); }
  /* Older charts used the selection fill as the color for data marks. */
  figure svg :is(rect, circle, path, polygon)[fill^="var(--accent,"],
  figure svg :is(rect, circle, path, polygon)[fill="var(--accent)"] { fill:var(--on-accent); }
  figure svg :is(line, path, polyline)[stroke^="var(--accent,"],
  figure svg :is(line, path, polyline)[stroke="var(--accent)"] { stroke:var(--on-accent); }
  html[data-any-embedded] select:not([multiple]):not([size]) {
    appearance:none; min-block-size:var(--control-size); max-inline-size:100%; padding-inline:.75rem 2.2rem; border-radius:var(--radius-control);
    border:1px solid var(--accent-line); color:var(--ink); background-color:var(--paper);
    --select-arrow-edge:right;
    background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(135deg,var(--muted) 50%,transparent 50%);
    background-position:var(--select-arrow-edge) 1rem center,var(--select-arrow-edge) .7rem center;
    background-size:5px 5px; background-repeat:no-repeat; color-scheme:light;
  }
  html[data-any-embedded] select:dir(rtl):not([multiple]):not([size]) {
    background-position:left .7rem center,left 1rem center;
  }

  html .recipe > [data-any-controls], html .recipe :is(.draft-actions,.lab-navigation,.voice-controls,.tense-windows,.reading-actions,.chart-choices,.word-choices,.computing-group,.guitar-score-notes) {
    display:flex; flex-wrap:wrap; align-items:center; gap:var(--scene-control-row-gap) var(--scene-control-gap); min-inline-size:0;
  }
  html .recipe > [data-any-controls] { margin-block-start:0; }
  html .recipe .draft-actions { flex:none; inline-size:max-content; max-inline-size:100%; }
  html .recipe :is([data-any-controls],.draft-actions,.lab-navigation,.voice-controls,.tense-windows,.reading-actions,.lab-timer,.computing-group,.guitar-score-notes) > button {
    min-block-size:var(--control-size); border-radius:var(--radius-control); padding:.38rem .7rem; font-size:.83rem; font-weight:720; line-height:1.22;
    border:1px solid var(--soft-line); background:var(--paper); color:var(--ink); box-shadow:0 1px 2px color-mix(in srgb, var(--primary-pressed) 7%, transparent);
  }
  html .recipe :is([data-any-controls],.draft-actions,.lab-navigation,.voice-controls,.tense-windows,.reading-actions,.lab-timer,.computing-group,.guitar-score-notes) > button[aria-pressed=true] {
    color:var(--on-accent); background:var(--accent); border-color:var(--accent-line);
  }
  html .recipe > [data-any-controls] > button[data-any-primary]:not([aria-pressed]):not(:disabled),
  html .recipe .computing-group > button[data-any-primary]:not(:disabled) {
    color:var(--on-primary); background:var(--primary); border-color:var(--primary);
  }
  html .recipe > [data-any-controls][data-draft-review] .draft-actions > button[data-any-primary]:not(:disabled) {
    color:var(--on-accent); background:var(--accent); border-color:var(--accent-line);
  }
  html .recipe :is([data-any-controls],.draft-actions,.lab-navigation,.voice-controls,.tense-windows,.reading-actions,.lab-timer,.computing-group) > button:disabled {
    color:var(--disabled-ink); background:var(--disabled-fill); border-color:var(--soft-line); box-shadow:none;
  }
  @media (hover:hover) and (pointer:fine) {
    html .recipe :is([data-any-controls],.draft-actions,.lab-navigation,.voice-controls,.tense-windows,.reading-actions,.lab-timer) > button:hover:not(:disabled) {
      border-color:var(--accent-line); box-shadow:0 2px 5px color-mix(in srgb, var(--primary-pressed) 12%, transparent);
    }
  }
  html .recipe .lab-navigation { flex-wrap:nowrap; margin-inline-start:auto; }
  html .recipe .lab-navigation button { white-space:nowrap; }
  html .recipe .lab-navigation #lab-next:not(:disabled) { color:var(--on-accent); background:var(--accent); border-color:var(--accent-line); }
  @media (max-width:420px) {
    html .recipe .draft-actions { justify-content:start; column-gap:var(--space-2); }
    html .recipe > [data-any-controls]:has(.draft-actions:not(:empty),.lab-navigation) { align-content:start; }
  }

  html .recipe > [data-any-result] {
    background:var(--stage); color:var(--ink); border:1px solid var(--soft-line); border-inline-start-color:var(--accent-line);
  }
  html .recipe .studio-results { justify-content:flex-start; column-gap:1rem; row-gap:.38rem; font-size:.86rem; }
  html .recipe .studio-results strong { color:var(--on-accent); }
  html .recipe :is(.chart-unit,#scene-worked-why) { color:var(--muted); }
  html .recipe :is(.chart-gap strong,#scene-worked-answer,.rc-metric strong) { color:var(--on-accent); }
  html .recipe[data-scene-kind=worked] > [data-any-result][data-view] { background:transparent; }
  html .recipe[data-scene-kind=worked] > [data-view=compare] { border:0; }
  html .recipe[data-scene-kind=worked] > [data-any-controls]:has(+[data-view=compare]) > #scene-worked-action {
    color:var(--body-ink); background:var(--paper); border-color:var(--soft-line);
  }
  html .recipe[data-scene-kind=worked][dir=rtl] :is(.worked-given,#scene-worked-answer,#scene-worked-attempt,#scene-worked-why) {
    text-align:right;
  }
  html .recipe .chart-value::before { background:var(--canvas-blue); }
  html .recipe .chart-value[data-series="1"]::before { background:var(--canvas-copper); }
  html .recipe .chart-gap { border-color:var(--line); }
  html .recipe[data-scene-kind=chart] .scene-chart { border:1px solid var(--accent-hover); border-radius:14px;
    background:linear-gradient(145deg,var(--cool-paper),var(--paper)); }
  html .recipe[data-scene-kind=chart] .scene-chart:not(.scene-chart-bars) { touch-action:pan-y; }
  html .recipe[data-scene-kind=chart] .chart-reading { padding-block:.1rem; }
  html .recipe[data-scene-kind=chart] .chart-group[data-chart-active] .chart-band { opacity:.16; }
  html .recipe #word-reveal { color:var(--on-accent); }
  html .recipe[data-scene-kind=word] > [data-any-result] { background:transparent; border:0; }

  html .recipe:is([data-scene-kind=language-lab],[data-scene-kind=writing],[data-scene-kind=reading-evidence],[data-scene-kind=tense-timeline],[data-scene-kind=voice-shift],[data-scene-kind=binary-search],[data-scene-kind=classifier],[data-scene-kind=guitar-score]) > [data-any-figure] {
    color:var(--ink); background:transparent; padding:0; border-radius:0; overflow:visible;
  }
  html .recipe[data-scene-kind=guitar-score] > [data-any-result]:has(#guitar-score-result:empty) { display:none; }
  html[data-any-embedded] .recipe[data-scene-kind=writing] { --lab-paper:var(--stage); --lab-ink:var(--ink); --lab-muted:var(--muted); --lab-grid:var(--soft-line); }
  html[data-any-embedded] .recipe[data-scene-kind=writing] > [data-any-figure]:has(.scene-chart) { --lab-active:var(--canvas-blue); --lab-compare:var(--canvas-copper); --lab-quiet:var(--canvas-violet); }
  html .recipe[data-scene-kind=writing] { --write-rule:var(--soft-line); --write-sample:var(--notice-ink); --write-first:var(--on-accent); gap:.65rem; }
  html .recipe[data-scene-kind=writing] > [data-any-controls] { margin-block-start:0; }
  html .recipe .writing-count[data-word-goal] { color:var(--success-ink); }
  html .recipe .writing-reason { color:var(--muted); }
  html[data-any-embedded] .recipe .writing-editor textarea,
  html .recipe :is(.lab-editor,.writing-editor,.tense-editor,.voice-editor) textarea {
    border:1px solid var(--line); border-radius:var(--radius-control); background:var(--paper); color:var(--ink); caret-color:var(--primary);
  }
  html[data-any-embedded] .recipe .writing-editor textarea:focus-visible,
  html .recipe :is(.lab-editor,.writing-editor,.tense-editor,.voice-editor) textarea:focus-visible { outline:2px solid var(--focus); outline-offset:-2px; }
  html .recipe :is(.lab-header span,.lab-situation,.lab-editor label,.lab-timer span,.lab-words,#lab-reason,.voice-context,#voice-reason,.voice-phrase small,.tense-context,.tense-axis-labels,#tense-boundary,#tense-reason) { color:var(--muted); }
  html .recipe :is(.lab-target,.lab-timer bdi,#voice-cue,.tense-model strong) { color:var(--on-accent); }
  html .recipe :is(.lab-cue,.voice-phrase) { background:var(--stage); border-color:var(--accent-line); color:var(--ink); }
  html .recipe :is(.lab-tip,.lab-example strong) { color:var(--notice-ink); }
  html .recipe .lab-example { border-color:var(--notice-line); }
  html .recipe :is(#lab-reply,.voice-phrase[data-first]) { background:var(--success-fill); color:var(--success-ink); border-color:var(--success-line); }
  html .recipe :is(#voice-action,#voice-action small) { background:var(--notice-fill); color:var(--notice-ink); border-color:var(--notice-line); }
  html .recipe .voice-editor { border-color:var(--soft-line); }
  html .recipe #voice-model small { color:var(--success-ink); }

  html .recipe .tense-windows button[aria-pressed=true] { background:var(--notice-fill); color:var(--notice-ink); border-color:var(--notice-line); }
  html .recipe .tense-windows button[data-window=through][aria-pressed=true] { background:var(--success-fill); color:var(--success-ink); border-color:var(--success-line); }
  html .recipe .tense-scale { --window-ink:var(--canvas-copper); }
  html .recipe .tense-scale[data-window-mode=through] { --window-ink:var(--canvas-teal); }
  html .recipe .tense-band { background:color-mix(in srgb,var(--window-ink) 13%,var(--stage)); }
  html .recipe .tense-event { background:var(--paper); }
  html .recipe .tense-event[data-in-window] { background:var(--window-ink); box-shadow:0 0 0 3px var(--paper); }
  html .recipe .tense-window-info { border-color:var(--soft-line); }
  html .recipe :is(#tense-count,#tense-sample) { color:var(--ink); }

  html .recipe .reading-claim-row { background:var(--stage); border-color:var(--accent-line); border-radius:0 10px 10px 0; }
  html .recipe[dir=rtl] .reading-claim-row { border-radius:10px 0 0 10px; }
  html .recipe :is(.reading-step,.reading-instructions,.reading-witness) { color:var(--muted); }
  html .recipe .reading-line:hover, html .recipe .reading-line[aria-pressed=true] { background:var(--accent); color:var(--on-accent); }
  html .recipe .reading-line[data-evidence-key] { background:var(--success-fill); color:var(--success-ink); box-shadow:inset 0 -2px var(--success-line); }
  html .recipe .reading-line:focus-visible { outline-color:var(--focus); }
  html .recipe .reading-answer { color:var(--success-ink); }
  html .recipe :is(.reading-nav,.reading-verdicts) { gap:.45rem .55rem; }
  html .recipe .reading-nav { flex-wrap:nowrap; }
  html .recipe :is(.compose-bank button,.focus-slot,.rc-load-options button) {
    background:var(--paper); color:var(--ink); border-color:var(--soft-line);
  }
  html .recipe .rc-circuit, html .recipe .focus-card { background:var(--stage); border-color:var(--soft-line); }
  html .recipe :is(.focus-slot[aria-pressed=true],.focus-slot[data-drop],.focus-card[data-emphasis]) {
    background:var(--accent); color:var(--on-accent); border-color:var(--accent-line);
  }
  html .recipe .rc-load-options button[aria-pressed=true] { background:var(--notice-fill); color:var(--notice-ink); border-color:var(--notice-line); }
  html .recipe :is(.compose-actions,.compose-bank,.rc-actions) { gap:.48rem .6rem; }
  html .recipe .compose-actions button:not([data-any-primary]) { color:var(--on-accent); border-color:var(--soft-line); background:var(--paper); }
  html .recipe[data-scene-kind=compose] .compose-bank button[aria-pressed=true] { color:var(--success-ink); border-color:var(--success-line); background:var(--success-fill); }
  html .recipe[data-scene-kind=compose] > [data-compose-state=sent] { background:var(--success-fill); }
  html .recipe[data-scene-kind=compose] > [data-compose-state=adjust] { background:var(--notice-fill); color:var(--notice-ink); }

  html .quiz-run { gap:var(--space-3); }
  html .quiz-run #quiz-position { color:var(--muted); }
  html .quiz-run :is(#quiz-question,#quiz-summary) { color:var(--ink); }
  html .quiz-run #quiz-progress { background:var(--accent); }
  html .quiz-run #quiz-progress::before { background:var(--primary); }
  html .quiz-run #quiz-progress-fill { background-image:linear-gradient(90deg,var(--primary),var(--accent-line)); }
  html .quiz-run .quiz-choice-bank { gap:var(--space-2) var(--space-3); }
  html .quiz-run :is(button,input) { border:1px solid var(--soft-line); border-radius:13px; color:var(--ink); background:var(--paper); box-shadow:none; }
  html .quiz-run .quiz-choice-bank button { min-block-size:var(--control-size); padding:var(--space-2) var(--space-3); }
  html .quiz-run .quiz-choice-bank span { background:var(--stage); color:var(--muted); border-radius:7px; }
  html .quiz-run .quiz-choice-bank button[aria-pressed=true] { background:var(--accent); color:var(--on-accent); border-color:var(--accent-line); }
  html .quiz-run .quiz-choice-bank button[aria-pressed=true] span { background:var(--primary); color:var(--on-primary); }
  html .quiz-run .quiz-choice-bank button[data-key] { background:var(--success-fill); color:var(--success-ink); border-color:var(--success-line); }
  html .quiz-run .quiz-choice-bank button[data-key] span { background:var(--success-ink); color:var(--paper); }
  html .quiz-run .quiz-choice-bank button[aria-pressed=true][aria-disabled=true]:not([data-key]) { background:var(--error-fill); color:var(--error-ink); border-color:var(--error-line); }
  html .quiz-run .quiz-choice-bank button[aria-pressed=true][aria-disabled=true]:not([data-key]) span { background:var(--error-ink); color:var(--paper); }
  html .quiz-run button:hover:not([aria-disabled=true]) { border-color:var(--focus); }
  html .quiz-run #quiz-feedback { background:var(--notice-fill); color:var(--ink); border:0; border-radius:var(--radius-control); }
  html .quiz-run #quiz-outcome { color:var(--notice-ink); }
  html .quiz-run #quiz-feedback[data-result=correct] { background:var(--success-fill); }
  html .quiz-run #quiz-feedback[data-result=correct] #quiz-outcome, html .quiz-run #quiz-score { color:var(--success-ink); }
  html .quiz-run button.quiz-primary { background:var(--primary); color:var(--on-primary); border-color:var(--primary); }

  html .recipe[data-scene-kind=color-context] { --contrast-line:var(--line); --contrast-ink:var(--ink); --contrast-muted:var(--muted); }
  html .recipe :is(.context-slider span,.context-proof strong) { color:var(--success-ink); }
  html .recipe .context-proof bdi { color:var(--ink); }
  html .recipe .context-slider input { accent-color:var(--focus); }
  html .recipe[data-scene-kind=fretboard] > [data-any-figure] { color:var(--ink); }
  html .recipe .guitar-board th, html .recipe :is(.guitar-readout small,.guitar-readout span) { color:var(--muted); }
  html .recipe #guitar-relationship:not(:empty) { color:var(--body-ink); }
  html .recipe #guitar-relationship[data-comparison=unison] { color:var(--success-ink); }
  html .recipe .guitar-audio-status:not(:empty) { color:var(--notice-ink); }
  html .recipe[data-scene-kind=fretboard] > [data-any-controls] .guitar-audible[aria-pressed=true] {
    background:var(--success-fill); color:var(--success-ink); border-color:var(--success-line);
  }

  html .recipe :is(.draft-feedback, .writing-drill-feedback, #lab-review-feedback):not([hidden]):not(:empty) {
    padding:.45rem .7rem; border-inline-start:2px solid var(--accent-line); border-radius:3px;
    background:color-mix(in srgb,var(--activity-accent) 24%,transparent);
  }
  html [data-any-scene] :is(.scene-actions,.compose-actions,.rc-actions,.reading-verdicts,[data-any-actions]),
  html [data-any-scene] [data-any-controls] :is(div,form):has(> [data-practice-check] ~ button, > button ~ [data-practice-check]),
  html .quiz-run .quiz-run-actions {
    gap:var(--space-2) var(--space-3);
  }
  html .recipe[data-figure-panel] {
    padding-block:var(--space-3); padding-inline:clamp(var(--space-3),2vw,var(--space-4));
    row-gap:var(--space-3);
  }
  @media (min-width:720px) {
    html .recipe[data-figure-panel]:has(.composition-choice-actions) .composition-stage[data-view=flat] {
      max-block-size:19rem;
    }
  }
  html body :is(button,[role=button],input[type=submit])[data-practice-check]:not([data-ai-review]):not(:disabled):not([aria-disabled=true]) {
    min-block-size:var(--control-size); padding-inline:var(--space-3);
    border:1px solid color-mix(in srgb,var(--accent-line) 48%,var(--soft-line));
    background:var(--accent); color:var(--on-accent); box-shadow:none;
  }
  @media (hover:hover) and (pointer:fine) {
    html body :is(button,[role=button],input[type=submit])[data-practice-check]:not([data-ai-review]):not(:disabled):not([aria-disabled=true]):hover {
      background:var(--accent-hover); border-color:var(--accent-line);
    }
  }
  /* Diagram pieces, ports and fret positions keep the geometry of the visual model. */
  html :is(button,[role=button],select,input[type=button],input[type=submit]):not(.canvas-node,.canvas-port,.guitar-board button) {
    border-radius:var(--practice-control-radius)!important;
  }
`;
