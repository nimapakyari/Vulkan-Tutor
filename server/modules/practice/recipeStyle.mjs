export const recipeStyle = `
  html:root { overflow-y:hidden }
  .recipe {
    --lab-paper:var(--lesson-surface); --lab-ink:var(--ink); --lab-muted:var(--muted);
    --lab-active:var(--canvas-teal); --lab-compare:var(--canvas-copper); --lab-quiet:var(--muted);
    --lab-grid:var(--soft-line);
  }
  .recipe > [data-any-figure] {
    padding:clamp(.65rem, 3vw, 1.15rem);
    border-radius:18px; background:var(--lab-paper); color:var(--lab-ink);
  }
  .recipe > [data-any-result] {
    background:var(--stage); color:var(--ink); border:1px solid var(--soft-line); border-inline-start-color:var(--accent-line);
    border-radius:11px; padding:.5rem .7rem; min-block-size:2.7rem; display:block;
    overflow-wrap:anywhere;
  }
  .recipe [data-any-controls] { gap:var(--scene-control-row-gap) var(--scene-control-gap) }
  .recipe [data-any-controls] button { flex:0 1 auto }
  .recipe [data-any-controls] input[type=range] { min-block-size:44px }
  .recipe[data-figure-panel] {
    gap:var(--space-3);
    padding-block:var(--space-3); padding-inline:clamp(var(--space-3),2vw,var(--space-4));
    background:var(--stage);
    border-radius:var(--radius-control);
  }
  .recipe[data-figure-panel] > [data-any-result] { min-block-size:0; border:0; border-radius:var(--radius-control);
    padding:var(--space-2) var(--space-3); background:var(--paper) }
  .recipe[data-figure-panel] > [data-any-result][data-tone=success] { background:var(--success-fill); color:var(--success-ink) }
  .recipe[data-figure-panel] > [data-any-result][data-tone=hint] { background:var(--notice-fill); color:var(--notice-ink) }
  @media (min-width: 720px) {
    .recipe[data-figure-panel] { align-items:start; column-gap:var(--space-5);
      grid-template-columns:minmax(0, 3fr) minmax(14rem, 2fr); grid-template-rows:auto minmax(0,1fr);
      grid-template-areas:"figure controls" "figure result" }
    .recipe[data-figure-panel] > [data-any-figure] { grid-area:figure; min-inline-size:0 }
    .recipe[data-figure-panel] > [data-any-controls] { grid-area:controls; min-inline-size:0 }
    .recipe[data-figure-panel] > [data-any-result] { grid-area:result; min-inline-size:0 }
  }
  @supports (grid-template-rows:subgrid) {
    @media (min-width:720px) {
      .recipe[data-figure-panel]:not(:has([data-compact-controls])):has(> figure > figcaption:first-child + :last-child) {
        grid-template-rows:auto auto 1fr;
        grid-template-areas:"figure ." "figure controls" "figure result";
      }
      .recipe[data-figure-panel]:not(:has([data-compact-controls])) > figure:has(> figcaption:first-child + :last-child) {
        grid-template-rows:subgrid;
        row-gap:var(--space-3);
      }
      .recipe[data-figure-panel]:not(:has([data-compact-controls])) > figure > figcaption:first-child + :last-child { grid-row:span 2 }
    }
  }
  .recipe .scene-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--scene-control-row-gap) var(--scene-control-gap); min-inline-size:0 }
  .recipe .scene-actions--end { justify-content:flex-end; inline-size:100% }
  .recipe button.scene-action { display:inline-flex; align-items:center; gap:var(--space-2); justify-content:center;
    min-block-size:var(--control-size); max-inline-size:100%; white-space:normal; text-align:center;
    font-size:var(--text-control); font-weight:var(--weight-control); line-height:1.28 }
  .recipe button.scene-action[hidden] { display:none }
  .recipe button.scene-action-icon-only { inline-size:var(--control-size); padding:0; flex:none }
  .recipe[data-figure-panel] button.scene-action[data-any-primary]:not([data-practice-check]):not(:disabled) {
    background:color-mix(in srgb,var(--accent-hover) 84%,var(--primary));
    color:var(--on-accent); border-color:var(--accent-line); padding-inline:var(--space-4);
  }
  @media (hover:hover) and (pointer:fine) {
    .recipe[data-figure-panel] button.scene-action[data-any-primary]:not([data-practice-check]):hover:not(:disabled) {
      background:color-mix(in srgb,var(--accent-hover) 75%,var(--primary)); border-color:var(--focus);
    }
  }
  .recipe .scene-action-icon { inline-size:1.05rem; block-size:1.05rem; flex:none }
  .recipe button.scene-transport { display:grid; place-items:center; inline-size:var(--control-size);
    min-block-size:var(--control-size); flex:none; padding:0; border-radius:var(--radius-pill); color:var(--primary); background:var(--accent) }
  .recipe .scene-transport svg { inline-size:1.55rem; block-size:1.55rem; stroke-linecap:round; stroke-linejoin:round }
  .recipe .scene-transport [data-icon] { display:none }
  .recipe .scene-transport[data-action=play] [data-icon=play],.recipe .scene-transport[data-action=pause] [data-icon=pause],
  .recipe .scene-transport[data-action=stop] [data-icon=stop],.recipe .scene-transport[data-action=replay] [data-icon=replay],
  .recipe .scene-transport[data-action=step] [data-icon=step] { display:block }
  .recipe .scene-transport :is([data-icon=replay],[data-icon=step]) { fill:none; stroke:currentColor; stroke-width:2 }
  .recipe .scene-svg { inline-size:100%; overflow:visible; font:600 15px Any Latin,system-ui,sans-serif }
  .recipe .scene-svg text { fill:var(--lab-ink) }
  .recipe .scene-svg .scene-axis { fill:var(--lab-muted) }
  .recipe .scene-svg .scene-grid { stroke:var(--lab-grid); fill:none }
  .recipe .scene-active { --scene-tone:var(--lab-active) }
  .recipe .scene-compare { --scene-tone:var(--lab-compare) }
  .recipe .scene-quiet { --scene-tone:var(--lab-quiet) }
  .recipe .scene-path { fill:none; stroke:var(--scene-tone); stroke-width:3; stroke-linecap:round; stroke-linejoin:round }
  .recipe .scene-fill { fill:var(--scene-tone); stroke:var(--scene-tone) }
  .recipe .scene-shape { fill:color-mix(in srgb,var(--lab-paper) 75%,var(--scene-tone)); stroke:var(--scene-tone); stroke-width:2 }
  .recipe .scene-handle { touch-action:none; cursor:grab }
  .recipe .scene-handle:active { cursor:grabbing }
  .recipe .scene-selectable { cursor:crosshair }
  .recipe > [data-any-figure]:has(.scene-chart) { --lab-active:var(--canvas-blue); --lab-compare:var(--canvas-copper) }
  .recipe .chart-zero { stroke:var(--lab-muted); stroke-width:1.5; fill:none }
  .recipe .chart-band { fill:var(--lab-active); opacity:0; pointer-events:none }
  .recipe .chart-group[data-chart-active] .chart-band { opacity:.12 }
  .recipe .chart-group:has(.chart-band):not([data-chart-active]) :is(.scene-fill,.scene-path) { opacity:.72 }
  .recipe .scene-chart-bars .chart-group rect.scene-compare { fill:url(#chart-stripes) }
  .recipe .chart-stripe { stroke:var(--lab-paper); stroke-width:1; opacity:.55; fill:none }
  .recipe .chart-legend { display:flex; flex-wrap:wrap; justify-content:center; column-gap:.64rem; color:var(--lab-muted) }
  .recipe .chart-legend-item { display:inline-flex; align-items:center; gap:.26rem }
  .recipe .chart-key { inline-size:.58rem; block-size:.58rem; border-radius:2px; background:currentColor }
  .recipe .chart-key-striped { background:repeating-linear-gradient(135deg,currentColor 0 2px,var(--lab-paper) 2px 3px) }
  .recipe .chart-gap-marker { stroke:var(--lab-muted); stroke-width:1.8; stroke-linejoin:round; fill:none; pointer-events:none }
  .recipe .chart-group:not([data-chart-active]) .chart-gap-marker { visibility:hidden }
  .recipe .chart-choices { display:flex; flex-wrap:wrap; gap:.35rem; width:100% }
  .recipe .chart-choices button { min-block-size:44px; padding:.32rem .62rem; font-size:.9rem }
  .recipe .chart-reading,.recipe .chart-values {
    display:flex; align-items:baseline; flex-wrap:wrap; gap:.32rem .72rem; min-inline-size:0;
  }
  .recipe .chart-reading { font-size:.86rem }
  .recipe .chart-value { display:inline-flex; flex-wrap:wrap; align-items:baseline; gap:.32rem }
  .recipe .chart-value::before { content:""; inline-size:.43rem; block-size:.43rem; border-radius:99px; background:#aed1ff; align-self:center }
  .recipe .chart-value[data-series="1"]::before { background:#efc18c }
  .recipe .chart-unit { color:#c2d2de }
  .recipe .chart-gap { display:inline-flex; gap:.28rem; flex-wrap:wrap; border-inline-start:1px solid #627686; padding-inline-start:.66rem }
  .recipe .chart-gap strong { color:#b8ead7; margin-inline-start:.18rem }
  .recipe .chart-spoken { position:absolute; inline-size:1px; block-size:1px; clip-path:inset(50%); overflow:hidden; white-space:nowrap }
  .recipe > [data-any-figure] .scene-orbit-time {
    display:flex; flex-wrap:wrap; justify-content:space-between; gap:.2rem .7rem;
    color:#40536d; font-size:.82rem;
  }
  .recipe .scene-orbit-time strong { color:var(--lab-ink); font-variant-numeric:tabular-nums }
  .recipe .scene-orbit-reference::before {
    content:""; display:inline-block; vertical-align:middle; inline-size:1rem;
    border-block-start:2px dashed #607495; margin-inline-end:.3rem;
  }
  .recipe .scene-dialogue { display:grid; gap:.65rem; justify-items:start; min-block-size:8rem; align-content:center }
  .recipe .scene-dialogue p { margin:0 }
  .recipe .scene-context { font-size:.78rem; color:var(--lab-muted) }
  .recipe .scene-bubble { background:#d7eae0; padding:.55rem .75rem; border-radius:14px; min-inline-size:0; max-inline-size:95%; font-weight:670 }
  .recipe .scene-reply { justify-self:end; background:#f2ddce }
  .recipe .scene-question { margin:0; font-size:clamp(1rem,4vw,1.2rem); font-weight:730 }
  .recipe .scene-editor { display:grid; gap:.35rem }
  .recipe .scene-editor label { font-weight:680; font-size:.92rem; line-height:1.45 }
  .recipe .scene-editor textarea {
    background:var(--surface-bright); color:var(--lab-ink); border-color:var(--line);
    line-height:1.5; min-block-size:5.5rem; max-block-size:15rem;
  }
  .recipe .scene-editor textarea:focus-visible { outline-color:var(--canvas-teal) }
  .recipe .scene-code textarea, .recipe .scene-console { font-family:ui-monospace, "Cascadia Code", Consolas, monospace }
  .recipe .scene-console { display:block; text-align:start; margin-block-start:.3rem; white-space:pre-wrap; font-size:.88rem }
  .recipe .scene-enter { animation:scene-enter 150ms ease-out }
  @keyframes scene-enter { from { opacity:.55; translate:0 2px } to { opacity:1; translate:0 } }
  @media (prefers-reduced-motion:reduce) { .recipe .scene-enter { animation:none } }
`;
