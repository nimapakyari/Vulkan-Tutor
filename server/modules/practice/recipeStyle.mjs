export const recipeStyle = `
  html:root { overflow-y:hidden }
  .recipe {
    --lab-paper:var(--interaction-surface,var(--lesson-surface)); --lab-ink:var(--interaction-ink,var(--ink));
    --lab-muted:var(--interaction-muted,var(--muted));
    --lab-active:var(--canvas-teal); --lab-compare:var(--canvas-copper); --lab-third:var(--canvas-teal); --lab-quiet:var(--muted);
    --lab-grid:var(--soft-line);
  }
  .recipe > [data-any-figure] {
    padding:var(--interaction-padding,var(--space-3));
    border-radius:var(--interaction-radius,var(--radius-control)); background:var(--lab-paper); color:var(--lab-ink);
  }
  .recipe > [data-any-result] {
    background:var(--interaction-surface,var(--stage)); color:var(--lab-ink);
    border:1px solid var(--soft-line); border-inline-start-color:var(--accent-line);
    border-radius:var(--interaction-radius,var(--radius-control)); padding:var(--space-2) var(--space-3); display:block;
    overflow-wrap:anywhere;
  }
  .recipe > [data-any-result]:empty { padding:0; border:0; min-block-size:0 }
  .recipe [data-any-controls] { gap:var(--scene-control-row-gap) var(--scene-control-gap) }
  .recipe [data-any-controls] button { flex:0 1 auto }
  .recipe [data-any-controls] input[type=range] { min-block-size:var(--interaction-control-size,var(--control-size)) }
  .recipe[data-figure-panel] {
    gap:var(--interaction-section-gap,var(--space-4));
    padding:var(--interaction-padding,var(--space-3));
    background:var(--interaction-surface,var(--stage));
    border-radius:var(--interaction-radius,var(--radius-control));
  }
  html[data-any-embedded] .recipe[data-figure-panel] { padding:0; background:transparent }
  .recipe[data-figure-panel] > [data-any-result] { border:0; background:var(--interaction-field,var(--paper)) }
  .recipe[data-figure-panel] > [data-any-result][data-tone=success] { background:var(--success-fill); color:var(--success-ink) }
  .recipe[data-figure-panel] > [data-any-result][data-tone=hint] { background:var(--notice-fill); color:var(--notice-ink) }
  @media (min-width: 720px) {
    .recipe[data-figure-panel] { align-items:start; column-gap:var(--interaction-section-gap,var(--space-4));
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
        row-gap:var(--interaction-row-gap,var(--space-3));
      }
      .recipe[data-figure-panel]:not(:has([data-compact-controls])) > figure > figcaption:first-child + :last-child { grid-row:span 2 }
    }
  }
  .recipe .scene-chart :is(#scene-cursor,#chart-gap-marker,[id^="scene-dot-"],.chart-band) {
    transition:transform var(--disclosure-duration) var(--ease-spring),cx var(--disclosure-duration) var(--ease-spring),
      cy var(--disclosure-duration) var(--ease-spring),d var(--disclosure-duration) var(--ease-out),opacity var(--press-duration) var(--ease-out);
  }
  .recipe :is(.scene-action-icon-only,[id^="scene-choice-"]):active:enabled { scale:.97; }
  .recipe :is(.scene-action-icon-only,[id^="scene-choice-"]) { transition:scale var(--press-duration) var(--ease-out); }
  html[data-practice-motion=reduced] .recipe :is(.scene-chart *, .scene-action-icon-only,[id^="scene-choice-"]) { transition:none; }
  @media(prefers-reduced-motion:reduce) {
    .recipe :is(.scene-chart *, .scene-action-icon-only,[id^="scene-choice-"]) { transition:none; }
  }
  .recipe .scene-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--scene-control-row-gap) var(--scene-control-gap); min-inline-size:0 }
  .recipe .scene-actions--end { justify-content:flex-end; inline-size:100% }
  .recipe button.scene-action { display:inline-flex; align-items:center; gap:var(--space-2); justify-content:center;
    min-block-size:var(--interaction-control-size,var(--control-size)); min-inline-size:0; max-inline-size:100%;
    white-space:normal; text-align:center; overflow-wrap:anywhere;
    font-size:var(--interaction-label-size,var(--text-control)); font-weight:var(--weight-control); line-height:1.35 }
  .recipe button.scene-action[hidden] { display:none }
  .recipe button.scene-action-icon-only { inline-size:var(--interaction-control-size,var(--control-size)); padding:0; flex:none }
  .recipe[data-figure-panel] button.scene-action[data-any-primary]:not([data-practice-check]):not(:disabled) {
    background:var(--interaction-accent,var(--primary));
    color:var(--on-primary); border-color:var(--interaction-accent,var(--primary)); padding-inline:var(--space-4);
  }
  @media (hover:hover) and (pointer:fine) {
    .recipe[data-figure-panel] button.scene-action[data-any-primary]:not([data-practice-check]):hover:not(:disabled) {
      background:var(--primary-hover); border-color:var(--focus);
    }
  }
  .recipe .scene-action-icon { inline-size:1.05rem; block-size:1.05rem; flex:none }
  .recipe button.scene-transport { display:grid; place-items:center; inline-size:var(--interaction-control-size,var(--control-size));
    min-block-size:var(--interaction-control-size,var(--control-size)); flex:none; padding:0; border-radius:var(--radius-pill);
    color:var(--interaction-accent,var(--primary)); background:var(--interaction-selection,var(--accent)) }
  .recipe .scene-transport svg { inline-size:1.55rem; block-size:1.55rem; stroke-linecap:round; stroke-linejoin:round }
  .recipe .scene-transport [data-icon] { display:none }
  .recipe .scene-transport[data-action=play] [data-icon=play],.recipe .scene-transport[data-action=pause] [data-icon=pause],
  .recipe .scene-transport[data-action=stop] [data-icon=stop],.recipe .scene-transport[data-action=replay] [data-icon=replay],
  .recipe .scene-transport[data-action=step] [data-icon=step] { display:block }
  .recipe .scene-transport :is([data-icon=replay],[data-icon=step]) { fill:none; stroke:currentColor; stroke-width:2 }
  .recipe .scene-svg { inline-size:100%; overflow:visible; font:600 15px var(--font-ui,system-ui) }
  .recipe .scene-svg text { fill:var(--lab-ink) }
  .recipe .scene-svg .scene-axis { fill:var(--lab-muted) }
  .recipe .scene-svg .scene-grid { stroke:var(--lab-grid); fill:none }
  .recipe .scene-active { --scene-tone:var(--lab-active) }
  .recipe .scene-third { --scene-tone:var(--lab-third) }
  .recipe .scene-chart-bars .chart-group rect.scene-third { fill:url(#chart-dots) }
  .recipe .chart-key.chart-key-dots { background:radial-gradient(var(--paper) 1px,currentColor 1px) 0 0/5px 5px }
  .recipe .chart-data { overflow:auto }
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
  .recipe .chart-group:has(.chart-band):not([data-chart-active]) :is(.scene-fill,.scene-path) { opacity:.9 }
  .recipe .scene-chart-bars .chart-group rect.scene-compare { fill:url(#chart-stripes) }
  .recipe .chart-stripe { stroke:var(--lab-paper); stroke-width:1; opacity:.55; fill:none }
  .recipe .chart-legend { display:flex; flex-wrap:wrap; justify-content:center; gap:var(--space-1) var(--space-3); color:var(--lab-muted) }
  .recipe .chart-legend-item { display:inline-flex; align-items:center; gap:var(--space-1) }
  .recipe .chart-key { inline-size:.58rem; block-size:.58rem; border-radius:2px; background:currentColor }
  .recipe .chart-key-striped { background:repeating-linear-gradient(135deg,currentColor 0 2px,var(--lab-paper) 2px 3px) }
  .recipe .chart-gap-marker { stroke:var(--lab-muted); stroke-width:1.8; stroke-linejoin:round; fill:none; pointer-events:none }
  .recipe .chart-group:not([data-chart-active]) .chart-gap-marker { visibility:hidden }
  .recipe .chart-choices { display:flex; flex-wrap:wrap; gap:var(--space-2); inline-size:100% }
  .recipe .chart-choices button {
    min-block-size:var(--interaction-control-size,var(--control-size)); padding:var(--space-2) var(--space-3);
    font-size:var(--interaction-label-size,.875rem);
  }
  .recipe .chart-playback { display:flex; align-items:center; gap:var(--space-2); inline-size:100%; min-inline-size:0; }
  .recipe .chart-playback input { flex:1; min-inline-size:0; }
  .recipe[data-scene-kind="chart"]:has(.chart-playback) .scene-selectable { touch-action:pan-y; }
  .recipe .chart-data { min-inline-size:0; max-inline-size:100%; font-size:var(--interaction-label-size); }
  .recipe .chart-data summary { min-block-size:var(--interaction-control-size); align-content:center; cursor:pointer; }
  .recipe .chart-table-scroll { max-inline-size:100%; overflow:auto; }
  .recipe .chart-table-scroll table { border-collapse:collapse; font-variant-numeric:tabular-nums; }
  .recipe .chart-table-scroll :is(th,td) { padding:var(--space-1) var(--space-2); border-block-end:1px solid var(--interaction-outline); text-align:start; }
  .recipe .chart-table-scroll td { text-align:end; }
  .recipe .chart-reading,.recipe .chart-values {
    display:flex; align-items:baseline; flex-wrap:wrap; gap:var(--space-1) var(--space-3); min-inline-size:0;
  }
  .recipe .chart-reading { font-size:var(--interaction-label-size,.875rem) }
  .recipe .chart-value { display:inline-flex; flex-wrap:wrap; align-items:baseline; gap:.32rem }
  .recipe .chart-value::before { content:""; inline-size:.5rem; block-size:.5rem; border-radius:50%; background:var(--canvas-blue); align-self:center }
  .recipe .chart-value[data-series="1"]::before { background:var(--canvas-copper); border-radius:1px }
  .recipe .chart-value[data-series="2"]::before { background:var(--canvas-teal); border-radius:1px; rotate:45deg }
  .recipe .chart-unit { color:var(--lab-muted) }
  .recipe .chart-gap { display:inline-flex; gap:.28rem; flex-wrap:wrap; border-inline-start:1px solid var(--line); padding-inline-start:.66rem }
  .recipe .chart-gap strong { color:var(--on-accent); margin-inline-start:.18rem }
  .recipe .chart-spoken { position:absolute; inline-size:1px; block-size:1px; clip-path:inset(50%); overflow:hidden; white-space:nowrap }
  .recipe > [data-any-figure] .scene-orbit-time {
    display:flex; flex-wrap:wrap; justify-content:space-between; gap:var(--space-1) var(--space-3);
    color:var(--lab-muted); font-size:var(--interaction-label-size,.875rem);
  }
  .recipe .scene-orbit-time strong { color:var(--lab-ink); font-variant-numeric:tabular-nums }
  .recipe .scene-orbit-reference::before {
    content:""; display:inline-block; vertical-align:middle; inline-size:1rem;
    border-block-start:2px dashed var(--lab-muted); margin-inline-end:.3rem;
  }
  .recipe .scene-dialogue { display:grid; gap:var(--interaction-row-gap,var(--space-3)); justify-items:start; min-block-size:8rem; align-content:center }
  .recipe .scene-dialogue p { margin:0 }
  .recipe .scene-context { font-size:var(--interaction-label-size,.875rem); color:var(--lab-muted) }
  .recipe .scene-bubble { background:var(--interaction-field,var(--paper)); padding:var(--space-2) var(--space-3);
    border-radius:var(--interaction-radius,var(--radius-control)); min-inline-size:0; max-inline-size:95%; font-weight:670 }
  .recipe .scene-reply { justify-self:end; background:var(--interaction-selection,var(--accent)) }
  .recipe .scene-question { margin:0; font-size:var(--interaction-title-size,1.125rem); line-height:1.4; font-weight:730; overflow-wrap:anywhere }
  .recipe .scene-editor { display:grid; gap:var(--space-2); min-inline-size:0 }
  .recipe .scene-editor label { font-weight:680; font-size:var(--interaction-label-size,.875rem); line-height:1.45 }
  .recipe .scene-editor textarea {
    background:var(--interaction-field,var(--answer-surface)); color:var(--lab-ink); border-color:var(--interaction-border,var(--line));
    font-size:var(--interaction-body-size,1rem); line-height:1.5; min-inline-size:0; min-block-size:5.5rem; max-block-size:15rem;
  }
  .recipe .scene-editor textarea:focus-visible { outline-color:var(--focus) }
  .recipe .scene-code textarea, .recipe .scene-console { font-family:ui-monospace, "Cascadia Code", Consolas, monospace }
  .recipe .scene-console { display:block; text-align:start; margin-block-start:.3rem; white-space:pre-wrap; font-size:.88rem }
  .recipe .scene-enter { animation:scene-enter 150ms ease-out }
  @keyframes scene-enter { from { opacity:.55; translate:0 2px } to { opacity:1; translate:0 } }
  @media (prefers-reduced-motion:reduce) { .recipe .scene-enter { animation:none } }
`;
