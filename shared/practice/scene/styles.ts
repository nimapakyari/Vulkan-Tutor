export const sceneStyles = `
.vk-scene {
  --scene-ink: var(--ink, #202a3b);
  --scene-muted: var(--muted, #526173);
  --scene-edge: color-mix(in srgb, var(--line, #a1afc3) 53%, transparent);
  --scene-action: var(--primary, #36578e);
  --scene-on-action: var(--on-primary, #fff);
  --scene-focus: var(--focus, #36578e);
  --scene-paper: var(--paper, #fcfbf8);
  --scene-icon: var(--control-icon, 18px);
  --scene-target: var(--control-size, 44px);
  --scene-gap: var(--space-2, 8px);
  --scene-danger: var(--danger, #994027);
  container: scene / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--scene-gap);
  inline-size: 100%;
  color: var(--scene-ink);
  background: transparent;
  min-inline-size: 0;
  text-align: start;
  font-size: var(--practice-type, .9375rem);
  line-height: 1.48;
}
.vk-scene .vk-scene-intro { margin: 0; color: var(--scene-muted); overflow-wrap: anywhere; }
.vk-scene .vk-scene-stage {
  --scene-plot-bg: color-mix(in srgb, var(--scene-paper) 92%, var(--scene-action));
  --scene-plot-text: var(--scene-ink);
  --scene-plot-halo: var(--scene-paper);
  --scene-plot-grid: color-mix(in srgb, var(--scene-muted) 24%, transparent);
  --scene-plot-axis: color-mix(in srgb, var(--scene-muted) 70%, transparent);
  --scene-plot-color-strength: 68%;
  --scene-plot-darken: #193147;
  --scene-plot-selected: var(--scene-action);
  --scene-stage-control-bg: color-mix(in srgb, var(--scene-paper) 88%, transparent);
  --scene-stage-control-ink: var(--scene-ink);
  --scene-stage-control-edge: var(--scene-edge);
  position: relative;
  inline-size: 100%;
  min-inline-size: 0;
  block-size: clamp(var(--practice-stage-min, 10.5rem), calc(100cqi / var(--scene-aspect, 1.5)), var(--scene-stage-max, var(--practice-stage-max, 22rem)));
  border-radius: var(--radius-large, 12px);
  overflow: hidden;
  touch-action: pan-y;
}
.vk-scene .vk-scene-stage[data-plot] { --scene-stage-max: var(--practice-plot-max, 30rem); }
.vk-scene .vk-scene-stage > [data-scene-prediction-overlay] {
  position: absolute; inset: 0; inline-size: 100%; block-size: 100%; pointer-events: none;
}
.vk-scene [data-scene-prediction-overlay][data-drawing] { pointer-events: auto; touch-action: none; cursor: crosshair; }
.vk-scene [data-scene-prediction-overlay]:focus-visible { outline: 2px solid var(--scene-focus); outline-offset: -3px; }
.vk-scene [data-prediction-line] { fill: none; stroke: var(--scene-plot-selected); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.vk-scene [data-prediction-line="result"] { stroke: var(--notice-ink, #853a15); stroke-dasharray: 6 4; }
.vk-scene [data-prediction-cursor] { fill: var(--scene-plot-selected); stroke: var(--scene-paper); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.vk-scene .vk-scene-prediction { display: grid; gap: .45rem; }
.vk-scene .vk-scene-prediction p { margin: 0; }
.vk-scene .vk-scene-prediction > div { display: flex; flex-wrap: wrap; gap: var(--scene-gap); }
.vk-scene .vk-scene-prediction button, .vk-scene button.vk-scene-calibrate { min-block-size: var(--scene-target); }
.vk-scene button.vk-scene-prediction-reveal:enabled { color: var(--scene-on-action); background: var(--scene-action); }
.vk-scene .vk-scene-observation { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem var(--scene-gap); }
.vk-scene .vk-scene-observation button { min-block-size: var(--scene-target); }
.vk-scene .vk-scene-observation ol { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; padding: 0; margin: 0; list-style: none; flex-basis: 100%; }
.vk-scene .vk-scene-observation ol[hidden] { display: none; }
.vk-scene [data-scene-trials] li { font-size: .82em; color: var(--scene-muted); padding: .3rem .55rem; background: var(--scene-paper); border-radius: .4rem; }
.vk-scene .vk-scene-branches { inline-size: 100%; table-layout: fixed; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.vk-scene .vk-scene-branches :is(th,td) { text-align: start; padding: .44rem .5rem; border-block-end: 1px solid var(--scene-edge); overflow-wrap: anywhere; }
.vk-scene .vk-scene-branches th { color: var(--scene-muted); font-weight: 640; }
.vk-scene .vk-scene-branches :is(td,th):last-child { background: color-mix(in srgb, var(--scene-paper) 94%, var(--scene-action)); }
.vk-scene #scene-pin-branch[aria-disabled="true"] { color: var(--scene-muted); cursor: default; }
.vk-scene .vk-scene-viewports, .vk-scene .vk-scene-analysis, .vk-scene .vk-scene-plot-pane {
  display: grid; min-inline-size: 0; gap: var(--scene-gap); align-content: start;
}
.vk-scene :is(.vk-scene-model-pane,.vk-scene-plot-pane) { container-type: inline-size; min-inline-size: 0; }
.vk-scene .vk-scene-stage[data-companion-plot] { --scene-stage-max: 20rem; background: color-mix(in srgb, var(--scene-paper) 94%, var(--scene-action)); }
.vk-scene .vk-scene-measurements {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr)); gap: .48rem .7rem; margin: 0;
}
.vk-scene .vk-scene-measurement {
  min-inline-size: 0; padding: .48rem .65rem; border-radius: var(--radius-control, 8px);
  background: color-mix(in srgb, var(--scene-paper) 94%, var(--scene-action)); overflow-wrap: anywhere;
}
.vk-scene .vk-scene-measurement dt { color: var(--scene-muted); font-size: .79rem; }
.vk-scene .vk-scene-measurement dd { margin: 0; font-size: 1.01rem; font-weight: 720; font-variant-numeric: tabular-nums; }
@container scene (min-width: 37rem) {
  .vk-scene .vk-scene-viewports[data-linked] { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3, 12px); }
  .vk-scene .vk-scene-viewports[data-linked] .vk-scene-stage { block-size: clamp(14rem, calc(100cqi / 1.42), 21rem); }
}
.vk-scene .vk-scene-stage[data-immersive] {
  --scene-plot-bg: #10191e;
  --scene-plot-text: #e3eef1;
  --scene-plot-halo: #111b22;
  --scene-plot-grid: #33484f;
  --scene-plot-axis: #759299;
  --scene-plot-color-strength: 100%;
  --scene-plot-selected: #fff6cf;
  --scene-stage-control-bg: #10191edb;
  --scene-stage-control-ink: #e3eef1;
  --scene-stage-control-edge: #879ca459;
  background: radial-gradient(ellipse at 63% 28%, #273d44 0, #10191e 69%);
}
.vk-scene[data-theme="glass"] .vk-scene-stage[data-immersive] {
  background: radial-gradient(ellipse at 60% 22%, #34445c 0, #111726 69%);
}
:root:not([data-dark]) .vk-scene .vk-scene-stage[data-view3d] {
  --scene-plot-bg: #e4e9ec;
  --scene-plot-text: #253e57;
  --scene-plot-halo: #edf0f0;
  --scene-plot-grid: #c7d2dc;
  --scene-plot-axis: #627891;
  --scene-plot-selected: var(--scene-action);
  --scene-plot-color-strength: 78%;
  --scene-stage-control-bg: color-mix(in srgb, var(--scene-paper) 92%, transparent);
  --scene-stage-control-ink: var(--scene-ink);
  --scene-stage-control-edge: var(--scene-edge);
  background: radial-gradient(ellipse at 57% 19%, #f8f6ef 0%, #e8edef 58%, #d6e0e9 100%);
}
:root:not([data-dark]) .vk-scene[data-theme="glass"] .vk-scene-stage[data-view3d] {
  background: radial-gradient(ellipse at 61% 16%, #f4f6f7 0%, #e3eaf1 60%, #d3deeb 100%);
}
.vk-scene :is(.vk-scene-stage,button,input,select):focus-visible {
  outline: 2px solid var(--scene-focus);
  outline-offset: -2px;
}
.vk-scene .vk-scene-stage[data-camera] { cursor: grab; }
.vk-scene .vk-scene-stage[data-inspectable] { cursor: pointer; }
.vk-scene .vk-scene-stage:is([data-camera],[data-view3d][data-draggable]) { touch-action: none; }
.vk-scene .vk-scene-stage[data-dragging] { cursor: grabbing; }
.vk-scene .vk-scene-stage > :is(canvas,svg) { display: block; position: absolute; inset: 0; width: 100%; height: 100%; }
.vk-scene .vk-wire-preview { pointer-events:none; z-index:2; color:var(--scene-action); }
.vk-wire-preview path { fill:none; stroke:currentColor; stroke-width:2.5; stroke-linecap:round; stroke-dasharray:6 5; }
.vk-wire-preview circle { r:4px; fill:currentColor; stroke:var(--scene-paper); stroke-width:2; }
.vk-wire-preview[data-target] path { stroke-dasharray:none; }
.vk-wire-preview[data-target] circle { r:7px; }
.vk-scene .vk-scene-stage svg text { pointer-events: none; }
.vk-scene .vk-scene-stage [data-node] { cursor: pointer; }
.vk-scene .vk-scene-stage [data-drag] { cursor: grab; touch-action: none; }
.vk-scene .vk-scene-stage [data-scene-cursor-drag] { cursor: ew-resize; touch-action: none; }
.vk-scene .vk-scene-status {
  margin: 0;
  color: var(--scene-muted);
  font-size: .79em;
  overflow-wrap: anywhere;
}
.vk-scene .vk-scene-ui { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--scene-gap); inline-size: 100%; }
.vk-scene .vk-scene-ui:empty { display: none; }
.vk-scene .vk-scene-ui > * { min-inline-size: 0; }
.vk-scene .vk-scene-chart-key { display: flex; flex-wrap: wrap; gap: .25rem .9rem; margin: 0; padding: 0; list-style: none; }
.vk-scene .vk-scene-chart-key li { display: inline-flex; align-items: baseline; gap: .42rem; color: var(--scene-muted); font-size: .85rem; }
.vk-scene .vk-scene-chart-key li::before { content: ""; flex: none; inline-size: .58rem; block-size: .58rem; border-radius: 50%; background: var(--scene-series-color); }
.vk-scene .vk-scene-chart-inspect { display:flex; flex-wrap:wrap; align-items:center; gap:.3rem .6rem; }
.vk-scene .vk-scene-chart-inspect p { margin:0; color:var(--scene-muted); font-size:.84rem; }
.vk-scene .vk-scene-chart-note { flex-basis:100%; }
.vk-scene [data-chart-point] { cursor:pointer; }
.vk-scene [data-chart-current] { stroke:var(--scene-plot-selected); stroke-width:2px; vector-effect:non-scaling-stroke; }
.vk-scene [data-histogram-hit]:not([data-histogram-active]) { fill-opacity:0; }
.vk-scene [data-histogram-bin][data-bin-count="0"] { stroke:none; }
.vk-scene [data-histogram-bin][data-chart-current]:not([data-bin-count="0"]) { stroke-width:2px; }
.vk-scene .vk-scene-histogram-inspector { display:grid; gap:var(--space-2, 8px); min-inline-size:0; }
.vk-scene .vk-scene-histogram-inspector [role="status"] {
  position:absolute; inline-size:1px; block-size:1px; margin:-1px; padding:0; overflow:hidden; clip-path:inset(50%); white-space:nowrap; border:0;
}
.vk-scene .vk-scene-histogram-choice { display:flex; align-items:center; flex-wrap:wrap; gap:.3rem .6rem; }
.vk-scene .vk-scene-histogram-choice label { color:var(--scene-muted); font-weight:650; }
.vk-scene .vk-scene-histogram-choice select { inline-size:auto; max-inline-size:100%; min-inline-size:7.5rem; }
.vk-scene .vk-scene-histogram-groups { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr)); gap:.55rem .85rem; }
.vk-scene .vk-scene-histogram-group { min-inline-size:0; }
.vk-scene .vk-scene-histogram-group > p { display:flex; align-items:baseline; flex-wrap:wrap; gap:.2rem .55rem; margin:.2rem 0; }
.vk-scene .vk-scene-histogram-group > p span, .vk-scene .vk-scene-histogram-note { color:var(--scene-muted); font-size:.84rem; }
.vk-scene .vk-scene-histogram-values {
  display:flex; flex-wrap:wrap; gap:.25rem; list-style:none; margin:.25rem 0; padding:0 2px;
  max-block-size:5.75rem; overflow:auto;
}
.vk-scene .vk-scene-histogram-values li {
  padding:.12rem .34rem; border-radius:.32rem; color:var(--scene-ink);
  background:color-mix(in srgb,var(--scene-action) 12%,transparent); font-size:.82rem;
  font-variant-numeric:tabular-nums; overflow-wrap:anywhere; min-inline-size:0;
}
.vk-scene .vk-scene-histogram-summary { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.2rem .55rem; margin:.45rem 0 0; }
.vk-scene .vk-scene-histogram-summary dt { color:var(--scene-muted); font-size:.76rem; }
.vk-scene .vk-scene-histogram-summary dd { margin:0; color:var(--scene-ink); font-size:.86rem; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.vk-scene .vk-scene-histogram-note { margin:0; }
.vk-scene .vk-scene-toolbar {
  display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content;
  align-items: start; gap: 4px;
}
.vk-scene .vk-scene-toolbar > .vk-scene-actions { grid-column: 1; grid-row: 1; }
.vk-scene .vk-scene-toolbar > .vk-scene-tools { grid-column: 2; grid-row: 1; min-inline-size: 0; }
.vk-scene .vk-scene-toolbar > .vk-scene-reset { grid-column: 3; grid-row: 1; justify-self: end; }
.vk-scene .vk-scene-toolbar:not(:has(.vk-scene-actions)) > .vk-scene-tools { grid-column: 1 / 3; justify-content: start; }
.vk-scene .vk-scene-part-select {
  position: relative; flex: 0 1 9rem; min-inline-size: min(4.5rem, 100%); max-inline-size: 100%;
}
.vk-scene .vk-scene-part-select::after {
  content: ""; position: absolute; inset-inline-end: .85rem; inset-block-start: calc(50% - .24rem);
  inline-size: .38rem; block-size: .38rem; border-inline-end: 1.5px solid var(--scene-muted);
  border-block-end: 1.5px solid var(--scene-muted); transform: rotate(45deg); pointer-events: none;
}
.vk-scene .vk-scene-part-select select {
  appearance: none; padding-inline: .75rem 1.85rem; border-color: transparent; background: transparent;
  cursor: pointer; color: var(--scene-ink); font-size: .87rem; font-weight: 680; text-overflow: ellipsis;
}
.vk-scene .vk-scene-part-select select:is(:hover, :focus-visible) {
  background: color-mix(in srgb, var(--scene-action) 8%, transparent);
}
.vk-scene .vk-scene-tools, .vk-scene .vk-scene-orbit {
  display: flex; justify-content: end; align-items: center; flex-wrap: wrap; gap: 4px;
}
.vk-scene .vk-scene-controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: var(--scene-gap) var(--space-3, 12px); }
.vk-scene .vk-scene-control { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 4px; }
.vk-scene .vk-scene-control-label {
  display: flex; flex-wrap: wrap; gap: 2px var(--scene-gap); align-items: baseline; justify-content: space-between;
  color: var(--scene-muted); font-size: var(--practice-label-type, .8125rem); font-weight: 650; overflow-wrap: anywhere;
}
.vk-scene .vk-scene-control-label output { text-align: end; color: var(--scene-action); font-variant-numeric: tabular-nums; white-space: nowrap; }
.vk-scene :is(button,input,select) { font: inherit; }
.vk-scene :is(input:not([type="range"]),select,button) {
  color: var(--scene-ink); background: transparent; border: 1px solid var(--scene-edge);
  border-radius: var(--radius-small, 6px); min-block-size: var(--scene-target); box-sizing: border-box;
}
.vk-scene :is(input:not([type="range"]),select) { padding: 5px 8px; width: 100%; }
.vk-scene .vk-scene-control input[type="text"] { font-family: var(--font-mono, ui-monospace, monospace); }
.vk-scene input[type="range"] { width: 100%; min-block-size: var(--scene-target); margin: 0; accent-color: var(--scene-action); }
.vk-scene input[aria-invalid="true"] { border-color: var(--scene-danger); }
.vk-scene button { padding: 4px 9px; cursor: pointer; }
.vk-scene button:hover:not(:disabled) { background: color-mix(in srgb, var(--scene-action) 9%, transparent); }
.vk-scene button:disabled { opacity: .46; cursor: default; }
.vk-scene button.vk-scene-primary { color: var(--scene-on-action); background: var(--scene-action); border-color: var(--scene-action); font-weight: 650; }
.vk-scene button.vk-scene-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--scene-action) 88%, #111); }
.vk-scene .vk-scene-actions { display: flex; align-items: center; gap: 3px; }
.vk-scene .vk-scene-icon, .vk-scene .vk-scene-orbit button {
  display: inline-grid; place-items: center; inline-size: var(--scene-target); block-size: var(--scene-target); padding: 0;
}
.vk-scene .vk-scene-toolbar .vk-scene-icon:not(.vk-scene-primary) { border-color: transparent; }
.vk-scene .vk-scene-toolbar .vk-scene-icon[aria-expanded="true"] { color: var(--scene-action); background: color-mix(in srgb, var(--scene-action) 12%, transparent); }
.vk-scene .vk-scene-toolbar .vk-scene-icon:active:not(:disabled) { transform: scale(.96); }
.vk-scene .vk-scene-icon > svg { width: var(--scene-icon); height: var(--scene-icon); display: block; }
.vk-scene .vk-scene-orbit button[data-wide] { width: auto; padding: 0 7px; }
.vk-scene .vk-scene-goal { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.vk-scene :is(.vk-scene-step,.vk-scene-goal-copy) { flex: 1 1 13rem; min-inline-size: 0; margin: 0; overflow-wrap: anywhere; }
.vk-scene .vk-scene-step strong { font-weight: 750; }
.vk-scene .vk-scene-progress {
  min-inline-size: var(--scene-progress-width, 4.25ch); margin-inline: 5px 0; text-align: center; white-space: nowrap;
  color: var(--scene-ink); font-size: .94rem; font-weight: 740; font-variant-numeric: tabular-nums;
}
.vk-scene .vk-scene-progress-current { display: inline-block; }
.vk-scene .vk-scene-progress-total { color: var(--scene-muted); font-weight: 580; }
.vk-scene .vk-scene-actions:has(.vk-scene-progress):dir(rtl) :is(#scene-back,#scene-next) > svg { transform: scaleX(-1); }
.vk-scene .vk-scene-actions:dir(rtl) [data-activity-glyph=step] { transform:scaleX(-1); }
.vk-scene .vk-scene-step span { color: var(--scene-muted); display: block; }
.vk-scene .vk-scene-inspection { display: grid; gap: var(--scene-gap); }
.vk-scene .vk-scene-inspection:not(:has(> :not([hidden]))) { display: none; }
.vk-scene .vk-scene-selection { display: flex; flex-wrap: wrap; gap: 5px; }
.vk-scene .vk-scene-selection button[aria-pressed="true"] { color: var(--scene-action); border-color: var(--scene-action); background: color-mix(in srgb, var(--scene-action) 10%, transparent); }
.vk-scene :is(.vk-scene-details,.vk-scene-credit,.vk-scene-goal-result) { color: var(--scene-muted); margin: 0; overflow-wrap: anywhere; }
.vk-scene .vk-scene-details { padding-inline-start: .65rem; border-inline-start: 2px solid var(--scene-edge); }
.vk-scene .vk-scene-details strong { display: block; color: var(--scene-ink); font-weight: 750; }
.vk-scene .vk-scene-goal-result { width: 100%; }
.vk-scene .vk-scene-goal-disclosure { flex-basis:100%; min-inline-size:0; margin-block-start:-8px; }
.vk-scene .vk-scene-goal-disclosure .vk-scene-goal-result { margin-block-start:var(--space-2,8px); }
.vk-scene .vk-scene-goal-result[data-success="true"] { color: var(--success-ink, #17634e); }
.vk-scene .vk-scene-credit { font-size: .76em; }
.vk-scene .vk-scene-error { margin: 0; font-size: .8em; color: var(--scene-danger); }
.vk-scene [hidden] { display: none !important; }
.vk-scene .vk-scene-terminals summary { width: fit-content; color: var(--muted, #526675); cursor: pointer; }
.vk-scene .vk-scene-terminals summary:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.vk-scene .vk-scene-terminals .vk-scene-selection { margin-block-start: 8px; }
@media (hover: hover) and (pointer: fine) {
  .vk-scene { --scene-target: var(--control-large, 48px); --scene-icon: 22px; }
}
@container scene (max-width: 26rem) {
  .vk-scene :is(.vk-scene-step,.vk-scene-goal-copy) { flex-basis: 100%; }
  .vk-scene input:not([type="range"]) { font-size: 1rem; }
}
@container scene (max-width: 32rem) {
  .vk-scene .vk-scene-toolbar:has(.vk-scene-actions) > .vk-scene-tools:has(> :nth-child(2)),
  .vk-scene .vk-scene-toolbar:has(.vk-scene-actions) > .vk-scene-tools:has(.vk-scene-part-select),
  .vk-scene .vk-scene-toolbar > .vk-scene-tools:has(.vk-scene-orbit) {
    grid-column: 1 / -1; grid-row: 2; justify-content: start;
  }
}
@container scene (max-width: 19.5rem) {
  .vk-scene .vk-scene-toolbar:has(.vk-scene-actions) > .vk-scene-tools { grid-column: 1 / -1; grid-row: 2; justify-content: start; }
}
@media (prefers-reduced-motion: reduce) {
  .vk-scene .vk-scene-toolbar .vk-scene-icon:active:not(:disabled) { transform: none; }
}
`;
