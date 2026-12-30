/* Shared by the lesson frame and the offline verifier. */
export const teachingStage = `
  :root { --scene-control-gap:var(--interaction-row-gap,var(--space-3)); --scene-control-row-gap:var(--space-2); }
  [data-any-scene] {
    --scene-active:var(--interaction-accent,var(--primary)); --scene-compare:var(--notice-ink); --scene-quiet:var(--interaction-muted,var(--muted));
    --scene-gap:var(--interaction-section-gap,var(--space-4));
    display:grid; gap:var(--scene-gap); min-inline-size:0; max-inline-size:100%;
    color:var(--interaction-ink,var(--ink)); font-size:var(--interaction-body-size,1rem); line-height:1.5;
  }
  [data-any-scene] > p { margin:0; color:var(--body-ink); overflow-wrap:anywhere; }
  [data-any-scene] > [data-any-figure] {
    margin:0; min-inline-size:0; max-inline-size:100%; padding:var(--interaction-padding,var(--space-3));
    border-radius:var(--interaction-radius,var(--radius-control)); background:var(--interaction-surface,var(--stage)); overflow:hidden;
  }
  [data-any-scene] > [data-any-figure] > :is(svg,canvas,img,video) {
    display:block; max-inline-size:100%; block-size:auto; margin-inline:0;
  }
  [data-any-scene] > [data-any-figure] figcaption {
    color:var(--interaction-muted,var(--muted)); font-size:var(--interaction-label-size,.875rem);
    margin-block-start:var(--space-2); line-height:1.45; overflow-wrap:anywhere;
  }
  [data-any-scene] > [data-any-figure] > figcaption:first-child { margin-block:0 var(--space-2); }
  [data-any-scene] > [data-any-controls] {
    display:flex; flex-wrap:wrap; align-items:center; gap:var(--scene-control-row-gap) var(--scene-control-gap); min-inline-size:0;
  }
  [data-any-scene] > [data-any-controls] > label {
    color:var(--ink); background:var(--paper); border-radius:var(--radius-control);
  }
  [data-any-scene] > [data-any-controls] :is(button,[role=button],select) {
    border-radius:var(--interaction-radius,var(--radius-control)); min-block-size:var(--interaction-control-size,var(--control-size));
    min-inline-size:0; max-inline-size:100%; box-shadow:none; overflow-wrap:anywhere;
  }
  [data-any-scene] > [data-any-controls] :is(button,[role=button])[aria-pressed="true"],
  [data-any-scene] > [data-any-controls] [data-any-primary] {
    background:var(--interaction-selection,var(--accent)); border-color:var(--accent-line); color:var(--on-accent);
  }
  [data-any-scene] > [data-any-controls] :is(button,[role=button],select):focus-visible {
    outline:2px solid var(--focus); outline-offset:-2px;
  }
  [data-any-scene] > [data-any-controls] :is(button,[role=button],select):is(:disabled,[aria-disabled=true]) {
    background:var(--disabled-fill); border-color:var(--soft-line); color:var(--disabled-ink);
  }
  [data-any-scene] > [data-any-result][data-tone=success] { background:var(--success-fill); color:var(--success-ink); }
  [data-any-scene] > [data-any-result][data-tone=hint] { background:var(--notice-fill); color:var(--notice-ink); }
  [data-any-scene] > [data-any-result][data-tone=error] { background:var(--error-fill); color:var(--error-ink); }
  [data-any-scene] > [data-any-controls] input[type=range] {
    flex:1 0 min(10rem,100%); min-inline-size:0; accent-color:var(--focus); min-block-size:var(--interaction-control-size,var(--control-size));
  }
  [data-any-scene] > [data-any-result] {
    display:flex; align-items:center; flex-wrap:wrap; gap:var(--space-1) var(--space-2); min-inline-size:0; margin:0;
    padding:var(--space-2) var(--space-3); border:0; border-radius:var(--interaction-radius,var(--radius-control));
    background:var(--interaction-surface,var(--stage)); color:var(--interaction-ink,var(--ink));
    font-variant-numeric:tabular-nums; overflow-wrap:anywhere;
  }
  [data-any-scene] > [data-any-result]:empty { min-block-size:0; padding:0; border:0; }
  [data-any-scene]:not(.recipe) > p,
  [data-any-scene]:not(.recipe) > [data-any-figure] figcaption { font-size:var(--interaction-label-size,.875rem); line-height:1.45; }
`;

export const embeddedTeachingStage = `
  html[data-any-embedded] .recipe:is([data-scene-kind=chart],[data-scene-kind=diagram]) {
    --lab-paper:var(--activity-surface); --lab-ink:var(--ink); --lab-muted:var(--muted);
    --lab-active:var(--canvas-blue); --lab-compare:var(--canvas-copper); --lab-quiet:var(--canvas-violet); --lab-grid:var(--soft-line);
  }
  html[data-any-embedded] .recipe:is([data-scene-kind=word],[data-scene-kind=quiz],[data-scene-kind=compose],
    [data-scene-kind=chart],[data-scene-kind=diagram]) > [data-any-figure] {
    background:transparent; border:0; border-radius:0; color:var(--ink); padding:0;
  }
  html[data-any-embedded] .recipe[data-scene-kind=chart] > [data-any-figure] { --lab-active:var(--canvas-blue); --lab-compare:var(--canvas-copper); }
  @media (max-width:540px) {
    html[data-any-embedded] .recipe[data-scene-kind=timeline-lab] .workshop-timeline {
      grid-template-columns:minmax(0,1fr); grid-auto-flow:row; grid-auto-columns:auto;
      gap:var(--space-1); overflow:visible; scroll-snap-type:none;
    }
    html[data-any-embedded] .recipe[data-scene-kind=timeline-lab] .workshop-timeline button {
      grid-template: auto / minmax(0,4.75rem) 1.75rem minmax(0,1fr);
      min-block-size:var(--control-size); block-size:auto; text-align:start;
      gap:var(--space-2); padding:var(--space-1) var(--space-2);
    }
    html[data-any-embedded] .recipe[data-scene-kind=timeline-lab] .workshop-timeline span { align-self:center; }
    html[data-any-embedded] .recipe[data-scene-kind=timeline-lab] .workshop-timeline i::before { display:none; }
  }
  html[data-any-embedded] .recipe[data-scene-kind=quiz] { gap:.42rem; }
  html[data-any-embedded] .recipe[data-scene-kind=quiz] > [data-any-result] {
    min-block-size:0; background:transparent; border:0; border-radius:0; padding:.08rem 0;
  }
  html[data-any-embedded] .recipe[data-scene-kind=quiz] > [data-any-result]:empty { padding:0; }
  html[data-any-embedded] .recipe[data-scene-kind=word] > [data-any-result]:has(#word-gloss[hidden]) {
    background:transparent;
  }
  html[data-any-embedded] .recipe[data-scene-kind=word] .word-example mark { background:var(--success-fill); color:var(--success-ink); }
  html[data-any-embedded] .recipe[data-scene-kind=word] .word-icon { --soft:var(--brand-ice); }
  html[data-any-embedded] .recipe .compose-card { padding:0; }
  html[data-any-embedded] .recipe .compose-scene { padding:0; background:transparent; }
  html[data-any-embedded] .recipe .compose-icon {
    --soft:var(--brand-ice); color:var(--success-ink); background:var(--success-fill); border-radius:50%; padding:.3rem;
  }
  html[data-any-embedded] .recipe .compose-incoming {
    background:var(--accent); color:var(--on-accent); border-color:var(--accent-line); border-start-start-radius:3px;
  }
  html[data-any-embedded] .recipe .compose-draft:not([data-sent]):not([aria-invalid=true]) { background:transparent; border-color:var(--line); }
  html[data-any-embedded] .recipe .compose-prompt { padding-inline:0; }
  html[data-any-embedded] .recipe #compose-placeholder { color:var(--muted); }
  html[data-any-embedded] .recipe .compose-draft .compose-placed {
    background:var(--success-fill); color:var(--success-ink); border-color:var(--success-line);
  }
  html[data-any-embedded] .recipe .compose-draft .compose-placed span { color:inherit; }
  html[data-any-embedded] .recipe .compose-draft .compose-placed:focus-visible { outline-color:var(--focus); }
  html[data-any-embedded] .recipe .compose-draft .compose-placed[data-adjust] {
    background:var(--notice-fill); color:var(--notice-ink); border-color:var(--notice-line);
  }
  html[data-any-embedded] .recipe #compose-gap { background:var(--success-fill); color:var(--success-ink); border-color:var(--success-line); }
  html[data-any-embedded] .recipe[data-scene-kind=compose] > [data-compose-state] {
    border:0; border-radius:12px; padding:.45rem .65rem;
  }
  html[data-any-embedded] .recipe[data-scene-kind=compose] > [data-compose-state=adjust] { background:var(--error-fill); color:var(--error-ink); }
  html[data-any-embedded] .recipe #compose-reply, html[data-any-embedded] .recipe #compose-example {
    background:var(--success-fill); color:var(--success-ink);
  }
  html[data-any-embedded] .recipe [data-compose-state=adjust] #compose-reply { background:var(--notice-fill); color:var(--notice-ink); }
`;
