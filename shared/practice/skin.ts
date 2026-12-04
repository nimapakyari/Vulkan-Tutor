// The activity can override these defaults with its own styles.
export const practiceSkin = `
@layer any-practice {
  :root {
    --scene-active: var(--focus);
    --scene-compare: var(--brand-ice);
  }

  body {
    padding: var(--interaction-padding, var(--space-3));
    color: var(--interaction-ink, var(--ink));
    text-wrap: pretty;
    accent-color: var(--focus);
  }

  :where(main, article, section, form, fieldset) { min-inline-size: 0; max-inline-size: 100%; }
  :where(h1, h2, h3) { margin: 0 0 var(--space-2); line-height: 1.28; letter-spacing: -.015em; overflow-wrap: anywhere; }
  :where(h1) { font-size: clamp(1.25rem, 4vw, 1.65rem); }
  :where(h2, h3) { font-size: var(--interaction-title-size, 1.125rem); }
  :where(p, ul, ol, figure, fieldset) { margin-block: 0 var(--space-3); }
  :where(figure) { margin-inline: 0; }
  :where(table) { inline-size: 100%; margin-inline: 0; }
  :where(figcaption, small) { color: var(--interaction-muted, var(--muted)); }
  :where(form:not([class], [style])) { display: grid; align-items: start; gap: var(--interaction-row-gap, var(--space-3)); }
  :where(form:not([class], [style]) > :is(button, [role="button"])) { justify-self: start; }

  :where(button, [role="button"], input[type="submit"], input[type="button"]) {
    min-block-size: var(--interaction-control-size, var(--control-size));
    min-inline-size: 0;
    max-inline-size: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--interaction-border, var(--line));
    border-radius: var(--interaction-radius, var(--radius-control));
    background: var(--interaction-field, var(--paper));
    color: var(--interaction-ink, var(--ink));
    font: var(--weight-control, 700) var(--interaction-label-size, .875rem)/1.35 var(--font-ui);
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  :where(button[aria-pressed="true"], button[aria-selected="true"], [role="button"][aria-pressed="true"]) {
    border-color: var(--accent-line);
    background: var(--interaction-selection, var(--accent));
    color: var(--on-accent);
  }
  :where(button[type="submit"], input[type="submit"], [data-any-primary]) {
    background: var(--interaction-accent, var(--primary));
    color: var(--on-primary);
  }
  :where(button:disabled, [aria-disabled="true"], input:disabled) {
    border-color: var(--soft-line);
    background: var(--disabled-fill);
    color: var(--disabled-ink);
  }
  @media (hover: hover) and (pointer: fine) {
    :where(button, [role="button"], input[type="submit"], input[type="button"]):not(:disabled, [aria-disabled="true"]):hover {
      background: var(--accent-hover);
      color: var(--on-accent);
      border-color: var(--accent-line);
    }
  }

  :where(input:not([type="button"], [type="submit"], [type="range"], [type="color"], [type="file"], [type="checkbox"], [type="radio"], [type="hidden"]), select, textarea) {
    min-block-size: var(--interaction-control-size, var(--control-size));
    min-inline-size: 0;
    max-inline-size: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--interaction-border, var(--line));
    border-radius: var(--interaction-radius, var(--radius-control));
    background: var(--interaction-field, var(--answer-surface));
    color: var(--interaction-ink, var(--ink));
    font: 400 var(--interaction-body-size, 1rem)/1.5 var(--font-ui);
  }
  :where(label[for]:has(+ :is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="hidden"]),select,textarea))) {
    display: block; margin-block-end: var(--space-1); font-weight: 690;
  }
  :where(label[for] + :is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="hidden"]),select,textarea)) { display: block; }
  :where(textarea) { inline-size: 100%; min-block-size: 5rem; resize: vertical; }
  :where(input[type="range"]) { min-block-size: var(--interaction-control-size, var(--control-size)); max-inline-size: 100%; }
  :where(input[type="radio"], input[type="checkbox"]) { inline-size: 1.1rem; block-size: 1.1rem; margin: 0; flex: none; }
  :where(label:has(> input[type="radio"], > input[type="checkbox"])) {
    display: flex; align-items: center; gap: var(--space-2); min-block-size: var(--interaction-control-size, var(--control-size));
    padding: var(--space-2) var(--space-3); border: 1px solid var(--soft-line); border-radius: var(--interaction-radius, var(--radius-control));
  }
  :where(label:has(> input:checked)) { background: var(--interaction-selection, var(--accent)); border-color: var(--accent-line); }
  :where(fieldset) { padding: var(--space-3); border: 1px solid var(--soft-line); border-radius: var(--interaction-radius, var(--radius-control)); }
  :where(legend) { padding-inline: var(--space-1); font-weight: 710; }

  :where([data-any-feedback], [role="status"]):not(:empty) {
    margin-block: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-inline-start: 2px solid var(--accent-line);
    color: var(--on-accent);
    overflow-wrap: anywhere;
  }
  :where([data-any-feedback], p[role="status"], output[role="status"]):empty {
    min-block-size: 0;
    margin-block: 0;
  }
  :where([data-any-feedback="incorrect"]):not(:empty) { border-color: var(--error-line); color: var(--error-ink); }
  :where(pre) {
    max-inline-size: 100%; overflow: auto; padding: var(--space-3);
    border-radius: var(--interaction-radius, var(--radius-control)); background: var(--interaction-field, var(--paper));
  }
  @media (max-width: 360px) {
    :where(button, [role="button"], input[type="submit"], input[type="button"]) { padding-inline: var(--space-2); }
  }
}
`;
