export const arrayLabStyle = `
  .recipe[data-scene-kind="array-lab"] > [data-any-figure] > .array-prompt {
    margin-block-end:var(--interaction-row-gap);
    color:var(--interaction-ink);
    font-size:var(--interaction-body-size);
    font-weight:var(--weight-control);
  }
  .array-prompt code { white-space:nowrap; unicode-bidi:isolate; }
  .array-bench { display:grid; gap:var(--interaction-row-gap); min-inline-size:0; }
  .array-reads,.array-board,.array-old-board {
    display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2);
  }
  .array-reads {
    column-gap:var(--interaction-row-gap); color:var(--interaction-muted);
    font-size:var(--interaction-label-size);
  }
  .array-reads b { color:var(--interaction-ink); font-variant-numeric:tabular-nums; }
  .array-board,.array-old-board { margin:0; padding:0; list-style:none; }
  .array-board li { flex:0 0 clamp(var(--interaction-control-size),9vw,54px); min-inline-size:0; }
  .recipe[data-scene-kind="array-lab"] .array-cell-body {
    display:grid; inline-size:100%; min-block-size:calc(var(--interaction-control-size) + var(--space-3));
    min-inline-size:0; gap:0; padding:var(--space-1); place-items:center; line-height:1.1;
    border:1px solid var(--interaction-outline); border-radius:var(--interaction-radius);
    color:var(--interaction-ink); background:var(--interaction-field); font-variant-numeric:tabular-nums;
  }
  .array-value { position:relative; z-index:1; font-size:var(--interaction-body-size); }
  .array-index { color:var(--interaction-muted); font-size:var(--interaction-label-size); }
  .recipe[data-scene-kind="array-lab"] [data-vacant] .array-cell-body {
    border-style:dashed; border-color:var(--interaction-border); background:var(--interaction-surface);
  }
  .recipe[data-scene-kind="array-lab"] [data-source] .array-cell-body { border-color:var(--notice-line); }
  .recipe[data-scene-kind="array-lab"] [data-active] .array-cell-body {
    border-color:var(--success-line); background:var(--success-fill);
  }
  .recipe[data-scene-kind="array-lab"] button.array-cell-body[aria-pressed=true] {
    border-color:var(--interaction-accent); background:var(--interaction-selection);
    box-shadow:inset 0 0 0 1px var(--interaction-accent);
  }
  .array-old,.array-empty,.array-step {
    color:var(--interaction-muted); font-size:var(--interaction-label-size);
  }
  .array-old-board { margin-block-start:var(--space-1); }
  .array-old-board li {
    display:grid; place-items:center; inline-size:clamp(var(--interaction-control-size),9vw,54px);
    min-block-size:var(--control-compact); border:1px dashed var(--interaction-outline);
    border-radius:var(--interaction-radius); color:var(--interaction-ink); font-variant-numeric:tabular-nums;
  }
  .array-old-board [data-moving] { border-color:var(--notice-line); background:var(--notice-fill); }
  .array-cost {
    display:grid; gap:var(--space-1); padding-block-start:var(--space-2);
    border-block-start:1px solid var(--interaction-outline);
  }
  .array-cost-row {
    display:grid; grid-template-columns:minmax(0,7.5rem) minmax(0,1fr) 1.6rem; align-items:center;
    gap:var(--space-2); color:var(--interaction-ink); font-size:var(--interaction-label-size);
  }
  .array-cost-row svg { inline-size:100%; block-size:.7rem; border-radius:var(--radius-chip); background:var(--interaction-selection); }
  .array-cost-row rect { fill:var(--canvas-blue); transition:width var(--disclosure-duration) var(--ease-out); }
  .array-cost-row:nth-child(2) rect { fill:var(--canvas-teal); }
  html .recipe[data-scene-kind="array-lab"] > [data-any-controls] {
    display:grid; align-items:start; gap:var(--interaction-row-gap);
  }
  .recipe[data-scene-kind="array-lab"] .array-choices button { min-inline-size:var(--interaction-control-size); }
  .recipe[data-scene-kind="array-lab"] :is(.array-actions,#array-transport) { gap:var(--space-2); }
  .array-actions #array-check:not([aria-disabled=true]) {
    background:var(--interaction-accent); border-color:var(--interaction-accent); color:var(--on-primary);
  }
  .recipe[data-scene-kind="array-lab"][dir=rtl] :is(#array-back,#array-next) .scene-action-icon { transform:scaleX(-1); }
  .array-step { font-variant-numeric:tabular-nums; }
  .array-hint-text { color:var(--notice-ink); }
  .recipe[data-scene-kind="array-lab"] > [data-any-result] { font-size:var(--interaction-label-size); }
  .recipe[data-scene-kind="array-lab"] > [data-any-result][data-tone="success"] { background:var(--success-fill); }
  .recipe[data-scene-kind="array-lab"] > [data-any-result][data-tone="hint"] { background:var(--notice-fill); }
  .array-feedback-copy { display:flex; flex-wrap:wrap; gap:var(--space-1) var(--space-2); }
  .array-feedback-copy > :empty { display:none; }
  @media (hover:hover) and (pointer:fine) {
    .recipe[data-scene-kind="array-lab"] button.array-cell-body:hover { border-color:var(--interaction-accent); }
  }
  @media (forced-colors:active) {
    .recipe[data-scene-kind="array-lab"] :is([aria-pressed=true],[data-active] .array-cell-body) {
      border:2px solid Highlight;
    }
  }
`;
