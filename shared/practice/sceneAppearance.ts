// The host supplies these appearance rules for both new recipes and saved HTML snapshots.
export const sceneAppearance = `
  html:root {
    --stage:var(--activity-surface); --paper:var(--activity-control);
    --accent:var(--activity-accent); --soft-line:var(--activity-line);
  }
  html[data-any-embedded] body { padding:0; }
  html[data-dark] [data-scene-kind=refraction] svg > rect[fill="#fffaf0"] { fill:var(--stage); }
  html[data-dark] [data-scene-kind=refraction] svg > rect[fill="#dfede9"] { fill:color-mix(in srgb, var(--canvas-teal) 18%, var(--stage)); }
  html[data-dark] [data-scene-kind=refraction] svg > circle { fill:var(--ink); }
  html[data-any-embedded] .recipe {
    --lab-active: color-mix(in srgb, var(--canvas-teal) 80%, var(--canvas-blue));
    --lab-grid: color-mix(in srgb, var(--interaction-muted) 22%, transparent);
  }
  html[data-any-embedded] .recipe:is([data-scene-kind=chart],[data-scene-kind=computing-workbench],[data-scene-kind=programming-lab]) > [data-any-figure] {
    background: linear-gradient(145deg, color-mix(in srgb, var(--canvas-blue) 6%, transparent), color-mix(in srgb, var(--canvas-teal) 4%, transparent));
    border:0;
    padding:clamp(.5rem, 2.5vw, 1rem);
  }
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
    inline-size:min(100%,var(--answer-measure)); color-scheme:inherit;
  }
  html[data-any-embedded] .recipe :is(.lab-editor,.writing-editor) textarea { inline-size:100%; }
  html .recipe select[data-scene-step-picker] {
    min-block-size:var(--control-size); max-inline-size:100%; min-inline-size:0;
    border:1px solid var(--interaction-border); border-radius:var(--field-radius); color:var(--ink); background-color:var(--activity-control);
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
    box-shadow:inset 0 -2px var(--primary);
  }
  @media (hover:hover) {
    html [data-step-choices] button:hover:not(:disabled,[aria-pressed=true]) {
      background:var(--accent-hover); color:var(--on-accent);
    }
  }
  @media (forced-colors:none) {
    html input[type=range] {
      appearance:none; color-scheme:inherit; min-block-size:var(--control-size);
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
    background-size:5px 5px; background-repeat:no-repeat; color-scheme:inherit;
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
    html .recipe .lab-navigation { flex-wrap:wrap; max-inline-size:100%; }
    html .recipe .lab-navigation button { white-space:normal; overflow-wrap:anywhere; }
  }

  html .recipe > [data-any-result] {
    background:var(--interaction-field); color:var(--interaction-ink);
    border:0; border-radius:var(--interaction-radius);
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
  html .recipe .chart-value[data-series="2"]::before { background:var(--canvas-teal); }
  html .recipe .chart-value[data-series="1"]::before { background:var(--canvas-copper); }
  html .recipe .chart-gap { border-color:var(--line); }
  html .recipe[data-scene-kind=chart] .scene-chart { border:1px solid var(--accent-hover); border-radius:14px;
    background:linear-gradient(145deg,var(--cool-paper),var(--paper)); }
  html .recipe[data-scene-kind=chart] .scene-chart:not(.scene-chart-bars) { touch-action:pan-y; }
  html .recipe[data-scene-kind=chart] .chart-reading { padding-block:.1rem; }
  html .recipe[data-scene-kind=chart] .chart-group[data-chart-active] .chart-band { opacity:.16; }
  html .recipe #word-reveal { color:var(--on-accent); }
  html .recipe[data-scene-kind=word] > [data-any-result] { background:transparent; border:0; }

  html[data-language-theme] {
    --activity-heading-font:var(--font-ui);
    --primary:var(--interaction-accent); --primary-hover:color-mix(in srgb,var(--primary) 80%,var(--ink));
    --primary-pressed:color-mix(in srgb,var(--primary) 60%,var(--ink));
    --accent:var(--interaction-selection); --accent-hover:color-mix(in srgb,var(--interaction-border) 16%,var(--accent));
    --on-accent:var(--interaction-accent); --accent-line:var(--interaction-border);
    --focus:var(--interaction-accent); --line:var(--interaction-border);
    --soft-line:var(--interaction-outline);
    --answer-surface:var(--interaction-field); --lesson-surface:var(--interaction-field); --cool-paper:var(--interaction-field);
    --stage:var(--interaction-surface); --paper:var(--interaction-field);
    --activity-surface:var(--interaction-surface); --activity-control:var(--interaction-field); --activity-accent:var(--interaction-selection);
    --activity-line:var(--soft-line);
    --disabled-fill:var(--stage); --disabled-ink:var(--muted);
  }
  html[data-language-practice] .recipe:is([data-scene-kind=language-lab],[data-scene-kind=writing]) > [data-any-figure] {
    gap:var(--interaction-section-gap);
  }
  html[data-language-practice] .recipe .lab-target {
    position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap;
  }
  html[data-language-practice] .recipe .lab-header {
    grid-area:1 / 2; align-self:start; justify-content:end; white-space:nowrap; min-block-size:0;
  }
  html[data-language-practice] .recipe .lab-header:has(#lab-progress[hidden]),
  html[data-host-example-count] .recipe .lab-header { display:contents; }
  html[data-host-example-count] .recipe #lab-progress { display:none; }
  html[data-language-practice] .recipe .lab-context {
    position:relative; gap:var(--interaction-row-gap);
    grid-template-columns:minmax(0,1fr) auto;
  }
  html[data-language-practice] .recipe .lab-context:not(:has(#lab-progress:not([hidden]))) { grid-template-columns:minmax(0,1fr); }
  html[data-host-example-count] .recipe .lab-context:has(#lab-progress:not([hidden])) { grid-template-columns:minmax(0,1fr); }
  html[data-language-practice] .recipe .lab-situation { grid-area:1 / 1; }
  html[data-language-practice] .recipe .lab-prompt { grid-column:1 / -1; }
  html[data-language-practice] .recipe .lab-header span {
    background:none; color:var(--interaction-muted); font-weight:700; padding:0;
    font-size:var(--interaction-label-size); font-variant-numeric:tabular-nums;
  }
  html[data-language-practice] .recipe .lab-task-card { background:none; border:0; padding:0; gap:var(--space-2); }
  html[data-language-practice] .recipe .lab-task:focus { outline:none; }
  html[data-language-practice] .recipe .lab-prompt {
    border-color:var(--interaction-border); border-radius:var(--interaction-radius);
    background:var(--interaction-field); padding-inline:var(--space-3) var(--space-1);
  }
  html[data-language-practice] .recipe .lab-cue {
    background:none; font-size:var(--interaction-body-size); font-weight:550;
  }
  html[data-language-practice] .recipe .lab-response-actions #lab-hint:not([hidden]) { min-block-size:var(--control-size); }
  html[data-language-practice] .recipe .lab-tip { color:var(--body-ink); border-color:var(--accent-line); }
  html[data-language-practice] .recipe .lab-navigation button:not([hidden]) { border-color:var(--accent-line); color:var(--primary); }
  /* A single control strip, also for saved or non-English language labs. */
  html .recipe[data-scene-kind=language-lab] > footer[data-any-controls] {
    display:flex; flex-flow:row wrap; align-items:center; gap:6px; padding-block-start:0; border:0;
  }
  html .recipe[data-scene-kind=language-lab] .lab-response-actions {
    align-items:center; flex:1 1 auto; inline-size:auto; min-inline-size:0; gap:6px; padding:0;
  }
  html .recipe[data-scene-kind=language-lab] .lab-navigation {
    flex:none; margin-inline-start:auto; gap:4px; padding:0; align-items:center;
  }
  html .recipe .lab-navigation #lab-next:not([hidden]) {
    display:inline-flex; justify-content:center; align-items:center; gap:.3rem; padding-inline:.75rem;
    inline-size:auto; color:var(--on-accent); background:var(--accent); border:0;
    font:650 .9rem/1.35 var(--font-ui);
  }
  html .recipe .lab-navigation #lab-next svg { display:block; flex:none; width:17px; height:17px; }
  html .recipe .lab-navigation .lab-next-label { display:inline; }
  html .recipe .lab-navigation #lab-back { background:transparent; color:var(--body-ink); border-color:transparent; }
  html .recipe:has(#lab-check-status[data-matched]) #lab-next:not([hidden]),
  html .recipe .lab-navigation #lab-next:not([hidden]):hover { color:var(--on-primary); background:var(--primary); }
  html .recipe #lab-check[aria-disabled=true]:has(~ #lab-reveal):not(:focus) { color:var(--muted); background:none; border-color:transparent; padding-inline:0; }
  html .recipe #lab-task { font:600 1rem/1.55 var(--font-ui); color:var(--ink); }
  html .recipe .lab-situation { font:450 .96rem/1.55 var(--font-ui); color:var(--body-ink); }
  html .recipe .lab-editor-heading label { font:550 .88rem/1.4 var(--font-ui); color:var(--muted); }
  html .recipe #lab-draft { font:450 1rem/1.55 var(--font-ui); }
  html .recipe .lab-icon svg { flex:none; }
  html[data-any-embedded] .recipe #lab-target {
    position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap;
  }
  html[data-any-embedded] .recipe .lab-header:has(#lab-progress[hidden]) { display:contents; }
  html[data-any-embedded] .recipe[data-scene-kind=language-lab] > [data-any-figure] { gap:12px; }
  html[data-any-embedded] .recipe .lab-instructions { order:-1; }
  html .recipe .lab-response-actions :is(#lab-reveal,#lab-send,#lab-check) { font:600 .9rem/1.35 var(--font-ui); }
  html .recipe #lab-check-status:not(:empty) { font:560 .93rem/1.45 var(--font-ui); }
  @media (max-width:380px) {
    html .recipe .lab-navigation #lab-next:not([hidden]) { padding-inline:.4rem; }
    html .recipe .lab-response-actions :is(#lab-reveal,#lab-send,#lab-check) { padding-inline:.35rem; }
  }
  html[data-language-practice] .recipe:is([data-scene-kind=language-lab],[data-scene-kind=writing]) > [data-any-result] {
    background:none; border:0; padding:0;
  }
  html[data-language-practice] .recipe :is(.writing-checklist,.lab-revision) {
    font-size:var(--interaction-body-size); color:var(--body-ink); min-inline-size:0;
  }
  html[data-language-practice] .recipe :is(.writing-checklist,.lab-revision) summary {
    min-block-size:var(--interaction-control-size); align-content:center; cursor:pointer;
    color:var(--primary); font-weight:680; font-size:var(--interaction-label-size);
  }
  html .recipe #lab-original { white-space:pre-wrap; overflow-wrap:anywhere; margin:.38rem 0; }
  html[data-language-practice] .recipe #writing-revise { color:var(--primary); background:none; border:0; }
  html[data-language-practice] .recipe[data-scene-kind=writing] > [data-any-figure]:has(.writing-evidence) {
    grid-template-columns:minmax(0,1fr);
  }
  html[data-language-practice] .recipe .writing-evidence + .writing-workbench { border:0; padding:0; }
  html[data-language-practice] .recipe .writing-evidence .scene-svg { max-inline-size:min(100%,31rem); }
  html[data-language-practice] .recipe .chart-data summary {
    display:list-item; align-content:center; color:var(--interaction-muted);
    font-size:var(--interaction-label-size); min-block-size:var(--interaction-control-size); inline-size:fit-content;
  }
  html[data-language-practice] .recipe .writing-drills {
    border:0; margin:0; padding:0; font-size:var(--interaction-body-size);
  }
  html[data-language-practice] .recipe .writing-drills > summary {
    min-block-size:var(--interaction-control-size); color:var(--interaction-muted); font-weight:650;
  }
  html[data-language-practice] .recipe :is(#register-coach,#lab-send,#lab-check) { order:-1; }
  html[data-language-practice] .recipe .listening-recording {
    background:var(--accent); color:var(--on-accent); border-color:var(--accent-line); border-radius:var(--radius-control);
  }
  html[data-language-practice] .recipe .listening-recording button {
    background:var(--primary); color:var(--on-primary); border-color:var(--primary);
  }
  html[data-language-practice] .recipe .listening-audio-status { color:var(--muted); }
  html[data-language-practice] .recipe :is(#scene-reveal,#tense-reveal,#voice-reveal,#register-example) {
    background:transparent; border-color:transparent; color:var(--primary); font-weight:650;
    font-size:var(--interaction-label-size);
    box-shadow:none;
  }
  html[data-language-practice] .recipe :is(#scene-reveal,#tense-reveal,#voice-reveal,#register-example):hover {
    background:var(--accent);
  }

  html .recipe:is([data-scene-kind=language-lab],[data-scene-kind=writing],[data-scene-kind=reading-evidence],[data-scene-kind=tense-timeline],[data-scene-kind=voice-shift],[data-scene-kind=binary-search],[data-scene-kind=classifier],[data-scene-kind=guitar-score]) > [data-any-figure] {
    color:var(--ink); background:transparent; padding:0; border-radius:0; overflow:visible;
  }
  html .recipe[data-scene-kind=guitar-score] > [data-any-result]:has(#guitar-score-result:empty) { display:none; }
  /* VexFlow writes SVG presentation attributes for the staff and TAB cutouts.
     Theme them in place so switching themes preserves playback and selection. */
  html[data-dark] .guitar-score-bar g[fill] { fill:var(--ink); }
  html[data-dark] .guitar-score-bar g[stroke]:not([stroke=none]) { stroke:var(--ink); }
  html[data-dark] .guitar-score-bar rect[fill=white] { fill:var(--lesson-surface); }
  html[data-dark] .recipe .guitar-score-bar [data-active] :is(path,text) { fill:var(--primary); stroke:var(--primary); }
  html[data-any-embedded] .recipe[data-scene-kind=writing] { --lab-paper:var(--stage); --lab-ink:var(--ink); --lab-muted:var(--muted); --lab-grid:var(--soft-line); }
  html[data-any-embedded] .recipe[data-scene-kind=writing] > [data-any-figure]:has(.scene-chart) { --lab-active:var(--canvas-blue); --lab-compare:var(--canvas-copper); --lab-quiet:var(--canvas-violet); }
  html .recipe[data-scene-kind=writing]:has(#scene-draft[hidden]) [data-draft-review] .draft-actions:has([data-ai-review]:disabled) { display:none; }
  html .recipe[data-scene-kind=writing] { --write-rule:var(--soft-line); --write-sample:var(--notice-ink); --write-first:var(--on-accent); gap:.65rem; }
  html .recipe[data-scene-kind=writing] > [data-any-controls] { margin-block-start:0; }
  html .recipe .writing-count[data-word-goal] { color:var(--success-ink); }
  html .recipe .writing-reason { color:var(--muted); }
  html[data-any-embedded] .recipe .writing-editor textarea,
  html .recipe :is(.lab-editor,.writing-editor,.writing-drills,.tense-editor,.voice-editor,.worked-editor,.register-draft) textarea {
    border:1px solid var(--line); border-radius:var(--radius-control); background:var(--answer-surface); color:var(--ink); caret-color:var(--primary);
  }
  html[data-any-embedded] .recipe .writing-editor textarea:focus-visible,
  html .recipe :is(.lab-editor,.writing-editor,.tense-editor,.voice-editor) textarea:focus-visible { outline:2px solid var(--focus); outline-offset:-2px; }
  html .recipe :is(.lab-words,#lab-reason,.voice-context,#voice-reason,.voice-phrase small,.tense-context,.tense-axis-labels,#tense-boundary,#tense-reason) { color:var(--muted); }
  html .recipe :is(#voice-cue,.tense-model strong) { color:var(--on-accent); }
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

  html .recipe .reading-claim-row { background:transparent; border:0; padding:0; gap:var(--space-3); }
  html .recipe :is(.reading-step,.reading-instructions,.reading-witness) { color:var(--muted); }
  html .recipe .reading-line:hover { background:var(--stage); color:var(--ink); }
  html .recipe .reading-line[aria-pressed=true] {
    background:var(--accent); color:var(--on-accent); box-shadow:inset 0 -2px var(--primary);
  }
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
  html .recipe[data-scene-kind=compose] .compose-bank button[aria-pressed=true] {
    color:var(--muted); border:1px dashed var(--soft-line); background:transparent; text-decoration:line-through;
  }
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
  html .quiz-run input { border-color:var(--interaction-border); }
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
  /* Inset focus must contrast with the button fill, including in saved lessons. */
  html [data-any-scene] [data-any-controls] [data-any-primary]:focus-visible,
  html .quiz-run button.quiz-primary:focus-visible {
    outline:2px solid currentColor; outline-offset:-4px;
  }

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
  /* Match the host card even when a saved recipe still contains its original palette. */
  html[data-language-practice] .recipe {
    font-size:var(--interaction-body-size); line-height:1.55; gap:var(--interaction-section-gap);
  }
  html[data-language-practice] .recipe :is(.scene-context,.lab-situation,.tense-context,.voice-context,.reading-instructions,
    .scope-task,.focus-tip,.register-intent span) {
    color:var(--interaction-muted); font-size:var(--interaction-body-size); line-height:inherit;
  }
  html[data-language-practice] .recipe .register-intent span { font-weight:500; }
  html[data-language-practice] .recipe :is(.lab-editor,.writing-editor,.writing-drill-body,.tense-editor,.voice-editor,
    .register-draft,.register-intent,.headings-gist) {
    gap:var(--space-2); min-inline-size:0;
  }
  html[data-language-practice] .recipe :is(.lab-editor label,.register-draft,.writing-drills label,.writing-count,.lab-words,
    .headings-kicker,.headings-gist label,.scope-member small,.scope-feedback,.voice-phrase small,.reading-step,
    .reading-witness,.writing-tip,.writing-version > strong,.writing-reason,.deck-front small,.deck-back small,
    #register-relationship,#deck-index-toggle) {
    font-size:var(--interaction-label-size); line-height:1.45;
  }
  html[data-language-practice] .recipe .writing-tip:empty { display:none; }
  html[data-language-practice] .recipe :is(.lab-editor label,.register-draft,.writing-drills label,.headings-gist label) {
    color:var(--interaction-ink); font-weight:650;
  }
  html[data-language-practice] .recipe :is(.lab-editor,.writing-editor,.writing-drills,.tense-editor,.voice-editor,.register-draft) textarea,
  html[data-language-practice] .recipe input:is([type=text],[type=search],:not([type])) {
    min-inline-size:0; max-inline-size:100%; min-block-size:var(--interaction-control-size);
    padding:var(--space-2) var(--interaction-row-gap);
    border:1px solid var(--interaction-border); border-radius:var(--interaction-radius);
    background:var(--interaction-field); color:var(--interaction-ink); caret-color:var(--interaction-accent);
    font-size:max(1rem,var(--interaction-body-size)); line-height:1.5;
  }
  html[data-language-practice] .recipe :is(.lab-editor,.writing-editor,.writing-drills,.tense-editor,.voice-editor,.register-draft) textarea {
    inline-size:100%; min-block-size:4.5rem; max-block-size:14rem; resize:vertical;
  }
  @supports (field-sizing:content) {
    html[data-language-practice] .recipe :is(.lab-editor,.writing-editor,.writing-drills,.tense-editor,.voice-editor,.register-draft) textarea {
      field-sizing:content; resize:none;
    }
  }
  html[data-language-practice] .recipe textarea:is([data-mode=essay],[rows="6"]) {
    min-block-size:8rem; max-block-size:22rem;
  }
  html[data-language-practice] .recipe :is(textarea,input):focus-visible {
    outline:2px solid var(--interaction-accent); outline-offset:-2px;
  }
  html[data-language-practice] .recipe :is(.register-message,.scope-sentence) {
    padding:var(--interaction-row-gap); border-radius:var(--interaction-radius);
  }
  html[data-language-practice] .recipe :is(.reading-passage,.gap-stage,.headings-panel) {
    padding:0; border:0; background:transparent; min-inline-size:0;
  }
  html[data-language-practice] .recipe :is(.gap-line,.scope-sentence,.register-message,.lab-task) { text-wrap:pretty; }
  html[data-language-practice] .recipe #gap-bank { gap:.5rem; padding-block-start:.35rem; }
  html[data-language-practice] .recipe :is(#gap-bank,.compose-bank,.word-choices) button {
    min-block-size:44px; border-radius:.85rem; padding:.48rem .8rem; text-wrap:pretty;
  }
  html[data-language-practice] .recipe :is(#scene-draft,#lab-draft)[rows="6"] {
    min-block-size:clamp(11rem,32vw,18rem); max-block-size:32rem; line-height:1.68;
  }
  html[data-language-practice] .recipe .lab-revision { overflow-wrap:anywhere; }
  html[data-language-practice] .recipe .lab-revision > p { color:var(--body-ink); white-space:pre-wrap; margin:.35rem 0; }
  html[data-language-practice] .recipe :is(.reading-passage,.headings-panel,.chart-data table) {
    font-size:var(--interaction-body-size); line-height:1.65;
  }
  html[data-language-practice] .recipe :is(.scope-roster,.voice-tokens) {
    gap:var(--space-2); justify-content:start;
  }
  html[data-language-practice] .recipe .scope-member {
    flex-basis:4.75rem; min-inline-size:min(4.75rem,100%); padding:var(--space-2);
  }
  html[data-language-practice] .recipe:is([data-scene-kind=language-lab],[data-scene-kind=writing],
    [data-scene-kind=register-shift],[data-scene-kind=tense-timeline],[data-scene-kind=voice-shift])
    > [data-any-result]:not(:has(> :not([hidden],:empty))) { display:none; }
  html[data-language-practice] .recipe:is([data-scene-kind=word],[data-scene-kind=dialogue]) > [data-any-figure] {
    background:transparent; color:var(--ink); border:0; padding:0;
  }
  html[data-language-practice] .recipe :is(.scene-bubble,.register-message,.register-message[data-context],#register-model) {
    background:var(--paper); color:var(--ink); border-color:var(--accent-line);
  }
  html[data-language-practice] .recipe :is(.scene-reply,.register-message[data-context="1"],#compose-reply,.word-example mark) {
    background:var(--accent); color:var(--on-accent);
  }
  html[data-language-practice] .recipe :is(.word-icon,.word-icon[data-icon],.scope-glyph,.scope-member:nth-child(2n) .scope-glyph) {
    --soft:var(--interaction-selection); background:var(--stage); color:var(--on-accent);
  }
  html[data-language-practice] .recipe :is(.register-tabs button[aria-pressed=true],.scope-member[data-scope-conflict]) {
    background:var(--accent); border-color:var(--accent-line); color:var(--on-accent);
  }
  html[data-language-practice] .recipe :is(.compose-slot,.compose-token,.heading-passage,.deck-back) {
    background:var(--paper); color:var(--ink); border-color:var(--soft-line);
  }
  html[data-language-practice] .recipe :is(.compose-token,#focus-mover) {
    background:var(--accent); color:var(--on-accent);
  }
  html[data-language-practice] .recipe .deck-stage::before {
    background:var(--interaction-selection); box-shadow:0 var(--space-1) 0 var(--interaction-outline);
  }
  html[data-language-practice] .recipe .deck-front {
    color:var(--interaction-ink); background:var(--interaction-field);
    box-shadow:inset 0 0 0 1px var(--interaction-outline);
  }
  html[data-language-practice] .recipe .deck-front small { color:var(--interaction-muted); }
  html[data-language-practice] .recipe .deck-back {
    background:var(--interaction-selection); box-shadow:inset 0 0 0 1px var(--interaction-outline);
  }
  html[data-language-practice] .recipe :is(.tense-windows,.register-tabs,.word-choices,.reading-nav,.reading-verdicts) {
    gap:var(--space-1) var(--space-2);
  }
  html [data-any-scene] :is(.scene-actions,.compose-actions,.rc-actions,.reading-verdicts,[data-any-actions]),
  html [data-any-scene] [data-any-controls] :is(div,form):has(> [data-practice-check] ~ button, > button ~ [data-practice-check]),
  html .quiz-run .quiz-run-actions {
    gap:var(--space-2) var(--space-3);
  }
  html [data-any-scene] > [data-any-controls]:has(> :is([data-any-primary],[data-practice-check],[data-activity-action=check])),
  html [data-any-scene] > [data-any-controls] :is([data-any-action-row]:not(.lab-response-actions),.scene-actions,.draft-actions,.reading-actions):has(> :is([data-any-primary],[data-practice-check],[data-activity-action=check])) {
    border-block-start:0; padding-block-start:var(--space-2); inline-size:100%;
  }
  html [data-single-step],
  html .phrase-top:has(#phrase-count[data-single-step]) + .phrase-track,
  html .writing-drill-head:has(#writing-drill-step[data-single-step]),
  html .recipe:has(#reading-step[data-single-step]) .reading-nav,
  html #scene-worked-track:has(> :only-child) { display:none!important; }
  html .recipe button:is([data-activity-action=listen],#lab-listen,#deck-listen,#gap-listen,#phrase-listen,[data-any-speech]) svg {
    inline-size:16px; block-size:16px; flex:none; pointer-events:none;
  }
  html :is([data-any-scene], [data-vulkan-scene]) form:has(:is(textarea,input:not([type=hidden],[type=radio],[type=checkbox],[type=submit],[type=range]))) {
    row-gap: max(var(--space-2), .55rem);
  }
  html :is([data-any-scene], [data-vulkan-scene]) form :is([data-any-action-row],.scene-actions,[data-activity-region=actions]):has([data-practice-check],[data-activity-action=check],[type=submit]) {
    margin-block-start:var(--space-2);
  }
  html :is([data-any-scene],[data-vulkan-scene]) [data-activity-icon] {
    min-inline-size:var(--interaction-control-size,var(--control-size)); min-block-size:var(--interaction-control-size,var(--control-size));
    border-radius:var(--practice-control-radius); flex:none;
  }
  html :is([data-any-scene],[data-vulkan-scene]) button[data-activity-action=reset]:is([data-activity-icon],.vk-scene-icon)[aria-label] {
    display:inline-grid; place-items:center;
    inline-size:var(--interaction-control-size); min-block-size:var(--interaction-control-size);
    padding:0; color:var(--interaction-accent); background:transparent; border:1px solid var(--interaction-outline);
    box-shadow:none; flex:none;
  }
  html :is([data-any-scene],[data-vulkan-scene]) button[data-activity-action=reset]:is([data-activity-icon],.vk-scene-icon) > svg {
    inline-size:17px; block-size:17px; pointer-events:none;
  }
  html [data-any-scene] :is([data-any-action-row],.scene-actions,footer[data-any-controls]) > [data-activity-action=reset]:last-child:not(:only-child) {
    margin-inline-start:auto;
  }
  @media (hover:hover) and (pointer:fine) {
    html :is([data-any-scene],[data-vulkan-scene]) button[data-activity-action=reset]:is([data-activity-icon],.vk-scene-icon)[aria-label]:hover:not(:disabled) {
      background:var(--interaction-selection); box-shadow:none;
    }
  }
  html :is([data-any-scene],[data-vulkan-scene]) button[data-activity-action=reset]:is([data-activity-icon],.vk-scene-icon)[aria-label]:disabled {
    color:var(--disabled-ink); border-color:var(--soft-line); background:transparent;
  }
  html [data-vulkan-scene] [data-any-action-row] {
    border-block-start:0; padding-block-start:var(--space-2);
  }
  html [data-any-scene] > [data-any-controls]:empty { display:none; }
  html [data-any-scene] [data-any-controls] [data-any-primary]:not([aria-pressed]):not([data-ai-review]):not(:disabled):not([aria-disabled=true]) {
    background:var(--primary); color:var(--on-primary); border-color:var(--primary); box-shadow:none;
  }
  @media (hover:hover) and (pointer:fine) {
    html [data-any-scene] [data-any-controls] [data-any-primary]:not([aria-pressed]):not([data-ai-review]):not(:disabled):not([aria-disabled=true]):hover {
      background:var(--primary-hover); color:var(--on-primary); border-color:var(--primary-hover);
    }
  }
  html .recipe[data-figure-panel] {
    padding:0;
    row-gap:var(--interaction-section-gap);
  }
  @media (min-width:720px) {
    html .recipe[data-figure-panel]:has(.composition-choice-actions) .composition-stage[data-view=flat] {
      max-block-size:19rem;
    }
  }
  html body :is(button,[role=button],input[type=submit])[data-practice-check]:not([data-any-primary],[data-ai-review],:disabled,[aria-disabled=true]) {
    min-block-size:var(--control-size); padding-inline:var(--space-3);
    border:1px solid color-mix(in srgb,var(--accent-line) 48%,var(--soft-line));
    background:var(--accent); color:var(--on-accent); box-shadow:none;
  }
  @media (hover:hover) and (pointer:fine) {
    html body :is(button,[role=button],input[type=submit])[data-practice-check]:not([data-any-primary],[data-ai-review],:disabled,[aria-disabled=true]):hover {
      background:var(--accent-hover); border-color:var(--accent-line);
    }
  }
  html .recipe > [data-any-result][data-answer-verdict]:not([data-result-empty],[hidden]) {
    position:relative; padding-inline-start:2rem;
  }
  html .recipe > [data-answer-verdict=correct] { --verdict-ink:var(--success-ink); }
  html .recipe > [data-answer-verdict=incorrect] { --verdict-ink:var(--error-ink); }
  html .recipe > [data-any-result][data-answer-verdict]:not([data-tone]) { color:var(--verdict-ink); }
  html .recipe > [data-answer-verdict]::before {
    position:absolute; inset-inline-start:.45rem; inset-block-start:.45rem;
    content:"✓"; color:var(--verdict-ink); font:800 1rem/1.25 var(--font-ui);
  }
  html .recipe > [data-answer-verdict=incorrect]::before { content:"×"; }
  html[data-any-embedded] .recipe #lab-follow-up {
    justify-self:start; max-inline-size:96%; border-radius:4px 15px 15px; background:var(--accent); color:var(--ink);
  }
  html[data-any-embedded] .recipe :is(.lab-example,.lab-tip,.writing-checklist) {
    font-size:.9rem; line-height:1.5; gap:.35rem;
  }
  /* Keep assistance reachable without changing the position of the primary action. */
  html body .recipe button[data-helper]:not([hidden]) {
    display:inline-grid; place-content:center; flex:0 0 auto; position:relative;
    inline-size:44px; block-size:44px; min-inline-size:44px; min-block-size:44px; padding:0;
    font-size:0; background:transparent; color:var(--muted); border:1px solid transparent;
  }
  html body .recipe button[data-helper]::before {
    content:""; inline-size:20px; block-size:20px; background:currentColor;
    mask:var(--helper-icon) center / contain no-repeat;
  }
  .recipe [data-helper=hint] {
    --helper-icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' viewBox='0 0 24 24'%3E%3Cpath d='M9 16c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8H9Zm0 3h6m-5 3h4'/%3E%3C/svg%3E");
  }
  .recipe [data-helper=example] {
    --helper-icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' viewBox='0 0 24 24'%3E%3Cpath d='M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'/%3E%3C/svg%3E");
  }
  html body .recipe button[data-helper]:is(:hover,:focus-visible,[aria-expanded=true]) {
    color:var(--ink); background:var(--accent); border-color:var(--soft-line);
  }
  html .recipe .compose-actions { gap:.25rem; }
  html .recipe #compose-send { margin-inline-end:auto; }
  html .recipe .compose-actions:has(#compose-model[hidden])::after {
    content:""; flex:0 0 44px;
  }
  @media (max-width:260px) {
    html .recipe .compose-actions:has(#compose-model[hidden])::after { display:none; }
  }
  html .recipe .compose-card .compose-draft[data-sent] { background:var(--success-fill); }
  html .recipe .compose-card .compose-draft[aria-invalid=true] { border-color:var(--error-ink); }
  @media (forced-colors:active) { .recipe button[data-helper]::before { background:ButtonText; forced-color-adjust:none; } }
  /* Diagram pieces, ports and fret positions keep the geometry of the visual model. */
  html :is(button,[role=button],select,input[type=button],input[type=submit]):not(.canvas-node,.canvas-port,.guitar-board button) {
    border-radius:var(--practice-control-radius)!important;
  }

  html[data-language-practice] .recipe :is([data-any-controls],[data-any-action-row],.scene-actions,.draft-actions,[data-any-result],.compose-actions,.lab-task-card) {
    border:0!important; box-shadow:none;
  }
  html #growth-chart :is(.gain-axis,.gain-target-label) {
    fill:var(--ink); font-size:15px; font-weight:630; paint-order:stroke;
    stroke:var(--stage); stroke-width:2.5px; stroke-linejoin:round;
  }
  html .recipe[data-scene-kind=language-lab] > [data-any-figure] {
    overflow-x:clip; overflow-clip-margin:4px;
  }
  html[data-any-embedded] .recipe[data-scene-kind=array-lab] > [data-any-figure] {background:transparent;padding:0}
  html[data-any-embedded] .recipe[data-scene-kind=array-lab] .array-choices {margin-block-start:var(--space-1);gap:var(--space-2)}
  html[data-any-embedded] .recipe[data-scene-kind=array-lab] .array-choices button {
    border-radius:var(--radius-chip)!important; background:var(--interaction-field); font-size:.95rem;
    border-color:var(--accent-line); color:var(--interaction-ink);
  }
  html[data-any-embedded] .recipe[data-scene-kind=array-lab] .array-choices button[aria-pressed=true] {
    color:var(--on-accent); background:var(--accent); box-shadow:inset 0 -2px var(--primary);
  }
  html .recipe .experiment-view :is(.experiment-goal,.experiment-context) {
    border:0; border-radius:var(--radius-control); font-size:.94rem; line-height:1.5;
  }
  /* The prompt leads, then evidence and editable work, with help at the point of use. */
  html[data-any-embedded] .recipe {
    --practice-question:clamp(1rem, .97rem + .35vw, 1.125rem);
    --practice-support:.9375rem;
  }
  html[data-any-embedded] .recipe > [data-any-figure] > figcaption:first-child:not(.chart-legend),
  html[data-any-embedded] .recipe :is(.compose-prompt,#phrase-instruction,#lab-task,label[for=scene-draft],
    .play-prompt,.array-prompt,.computing-prompt,.programming-lab-question,.scene-question,
    label[for=voice-draft],label[for=tense-draft],.register-intent strong,
    .guitar-prompt,.guitar-score-prompt,.reading-claim,.scope-task,.workshop-instruction) {
    color:var(--interaction-ink); font:650 var(--practice-question)/1.45 var(--font-ui);
    text-wrap:pretty; overflow-wrap:anywhere; margin:0; grid-column:1/-1;
  }
  html[data-any-embedded] .recipe :is([data-repeat-title]:not(label),[data-repeat-cue]) { display:none; }
  html[data-any-embedded] .recipe :is(label[data-repeat-title],
    .lab-editor-heading:not(:has(button:not([hidden],[data-header-hint])))) {
    position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap;
  }
  html[data-any-embedded] .recipe .lab-situation { font:450 var(--practice-support)/1.5 var(--font-ui); color:var(--muted); }
  html[data-any-embedded] .recipe .match-column button {
    font:510 clamp(.925rem,.8rem + .6vw,1rem)/1.43 var(--font-ui);
    padding:.45rem clamp(.42rem,1.9vw,.65rem);
  }
  html[data-any-embedded] .recipe .match-column button[aria-pressed=false]:not([data-target],:hover,:focus-visible) {
    background:var(--interaction-field); color:var(--interaction-ink); border-color:var(--interaction-border);
  }
  html[data-any-embedded] .recipe .lab-prompt {
    background:var(--interaction-selection); padding-inline:var(--space-3);
    border:0; justify-self:start; max-inline-size:100%;
  }
  html[data-any-embedded] .recipe .lab-cue { color:var(--ink); background:transparent; font:500 1rem/1.5 var(--font-ui); }
  html[data-any-embedded] .recipe #lab-patterns { margin-block-end:.35rem; gap:.4rem; }
  html[data-any-embedded] .recipe .lab-editor textarea[data-mode=retrieve] { padding-block:.55rem; }
  html[data-any-embedded] .recipe :is(.writing-editor,.lab-editor) textarea {
    border-color:var(--interaction-border);
    background:var(--interaction-field); font:450 1rem/1.55 var(--font-ui); box-shadow:none;
  }
  html[data-any-embedded] .recipe :is(.writing-editor,.lab-editor) textarea::placeholder {
    color:var(--muted); font:430 .925rem/1.55 var(--font-ui);
  }
  html[data-any-embedded] .recipe :is(.writing-editor,.lab-editor,.writing-drills) textarea:focus-visible {
    outline:2px solid var(--focus); outline-offset:-2px;
  }
  html[data-any-embedded] .recipe :is(.writing-editor,.writing-drills,.writing-checklist) {
    margin:0; padding:0; border:0;
  }
  html[data-any-embedded] .recipe :is(#writing-tip,#lab-tip) {
    grid-column:1/-1; margin:0; padding:.46rem .7rem;
    border:0; border-radius:var(--radius-control); background:var(--interaction-selection);
    font:480 var(--practice-support)/1.55 var(--font-ui); color:var(--body-ink);
  }
  html[data-any-embedded] .recipe :is(.writing-drills,.writing-checklist,.writing-evidence .chart-data,.lab-revision) summary {
    inline-size:fit-content; max-inline-size:100%; min-block-size:2rem;
    color:var(--primary); font:570 .89rem/1.45 var(--font-ui); cursor:pointer;
  }
  html[data-any-embedded] .recipe :is(.writing-drills,.writing-checklist,.writing-evidence .chart-data,.lab-revision) summary:hover {
    text-decoration:underline; text-underline-offset:.18em;
  }
  html[data-any-embedded] .recipe .writing-checklist label {
    color:var(--body-ink); font-size:var(--practice-support); border:0;
  }
  html[data-any-embedded] .recipe .writing-checklist input {accent-color:var(--primary)}
  html[data-any-embedded] .recipe[data-scene-kind=writing] > footer:not(:has(button:not([hidden]))) {display:none}
  @media (pointer:coarse) {
    html[data-any-embedded] .recipe :is(.writing-drills,.writing-checklist,.writing-evidence .chart-data,.lab-revision) summary {
      min-block-size:44px;
    }
  }
  @media(prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) .recipe :is(#writing-tip,#lab-tip,#lab-patterns,.writing-checklist):not([hidden]) {
      animation:practice-support-in var(--disclosure-duration) var(--ease-out) both;
    }
  }
  @keyframes practice-support-in { from {opacity:.25; translate:0 -4px} }
  html[data-any-embedded] .recipe > [data-any-figure]:has(> #lab-body) {
    padding:0; background:transparent;
  }
  html .recipe #lab-body > :is(.problem-fields,table) {margin-block:.2rem}
  /* Functional hierarchy shared by saved lessons and freshly built recipes. */
  html[data-any-embedded] .recipe > [data-any-controls]:not(:empty) {
    gap:var(--space-2); row-gap:var(--space-3);
  }
  html[data-any-embedded] .recipe :is([data-any-controls],.draft-actions,.lab-navigation) > button:not([data-activity-icon],[data-helper],[data-any-speech]) {
    line-height:1.35; font-size:.875rem; font-weight:665; text-wrap:balance; overflow-wrap:anywhere;
  }
  html[data-any-embedded] .recipe > [data-any-result]:not([data-result-empty]) {
    overflow-wrap:anywhere; font-size:.95rem; line-height:1.55; text-wrap:pretty;
  }
  html[data-any-embedded] .recipe :is(.writing-tip,.lab-context,.compose-context,#writing-drill-task) {
    line-height:1.55; font-size:.94rem; color:var(--muted);
  }
  html .recipe .writing-editor .writing-drills {font-size:.94rem}
  html .recipe .writing-editor .writing-drills summary {color:var(--primary);width:fit-content}
  html .recipe .writing-evidence .chart-data button {
    font:inherit; font-variant-numeric:tabular-nums; background:transparent; color:var(--ink);
    min-height:40px; padding:.25rem; border:0; inline-size:100%; overflow-wrap:anywhere;
  }
  html .recipe .writing-evidence .chart-data button:is(:hover,[aria-pressed=true]) {
    background:var(--accent); color:var(--on-accent);
  }
  html .recipe .writing-evidence .chart-data button[aria-pressed=true] { box-shadow:inset 0 -2px var(--primary); }
  html .recipe .writing-evidence .chart-data table {min-width:17rem}
  html .recipe .writing-evidence .chart-data {max-inline-size:100%;overflow:auto}
  html .recipe .writing-drill-feedback {border-inline-start:0;background:var(--accent);border-radius:var(--radius-control);padding:var(--space-3)}
  html .recipe .writing-drill-feedback strong {line-height:1.5;font-size:1rem;color:var(--on-accent)}
  html .recipe .writing-values {display:flex;flex-wrap:wrap;gap:var(--space-2);color:var(--primary);font-size:.94rem;overflow-wrap:anywhere;line-height:1.5}
  html .recipe .writing-values span {border-radius:var(--radius-control);background:var(--accent);padding:.36em .62em;color:var(--on-accent)}
  html .recipe .phrase-top {align-items:center;gap:.65rem}
  html .recipe [data-any-figure] > #phrase-original {display:none}
  html .recipe #phrase-sentence #phrase-original {
    color:var(--muted); text-decoration-color:var(--error-ink);
    text-decoration-thickness:.09em; margin-inline-end:.36em;
  }
  html .recipe #phrase-sentence #phrase-input {
    padding:0 .14em; border:0; border-bottom:2px solid var(--primary); border-radius:0;
    min-inline-size:0; max-inline-size:100%; background:transparent; font-size:inherit;
  }
  html .recipe #phrase-sentence #phrase-input[aria-invalid=true] {border-bottom-color:var(--error-ink)}
  html .recipe #phrase-sentence #phrase-input:read-only {color:var(--success-ink);border-color:transparent}
  html .recipe #phrase-sentence:has(#phrase-input:read-only) {line-height:1.65}
  html .recipe #phrase-sentence #phrase-input:focus-visible {
    outline:2px solid var(--focus); outline-offset:1px;
    background:color-mix(in srgb,var(--primary) 9%,transparent); border-radius:.24em .24em 0 0;
  }
  html .recipe [data-any-figure]:has(#phrase-input:read-only) #phrase-instruction {display:none}
  html .recipe [data-any-figure]:has(#phrase-input:read-only) .phrase-top:has([data-single-step]):has(#phrase-listen[hidden]) {display:none}
  html .recipe .writing-pair {align-items:start}
  html .recipe:has(#writing-count) .writing-pair:has(.writing-first-panel) {grid-template-columns:minmax(0,1fr)}
  html .recipe .compose-draft[data-sent] .compose-placed span#compose-end:not([hidden]) {display:inline}

  html .recipe #phrase-sentence {font-size:clamp(1.08rem,3.7vw,1.26rem);padding-block:.28em}
  html .recipe #phrase-sentence button {border-radius:.4em!important}
  html .recipe .phrase-track {height:2px}
  html .recipe #phrase-count {font-size:.875rem}
  html .recipe .phrase-top #phrase-instruction {font-size:1.05rem;line-height:1.5}
  @media(prefers-reduced-motion:no-preference){
    html:not([data-practice-motion=reduced]) .recipe #phrase-original {animation:correct-word .18s var(--ease-out)}
    html:not([data-practice-motion=reduced]) .recipe #phrase-sentence button {transition:background-color .14s,color .14s}
  }
  @keyframes correct-word {from {opacity:.3}}
  html .recipe .phrase-top #phrase-instruction {flex:1}
  html .recipe button:is(#phrase-listen,#gap-listen,#lab-listen,#deck-listen,[data-activity-action=listen]) {
    background:transparent; color:var(--muted); border:0; box-shadow:none; padding:0;
    inline-size:32px; min-inline-size:32px; block-size:32px; min-block-size:32px;
  }
  html .recipe button:is(#phrase-listen,#gap-listen,#lab-listen,#deck-listen,[data-activity-action=listen]):is(:hover,:focus-visible) {
    color:var(--primary); background:var(--accent);
  }
  @media (pointer:coarse) {
    html .recipe button:is(#phrase-listen,#gap-listen,#lab-listen,#deck-listen,[data-activity-action=listen]) {min-inline-size:44px; min-block-size:44px}
  }
`;
