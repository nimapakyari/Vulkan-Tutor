// The activity can override these defaults with its own styles.
export const practiceSkin = `
@layer any-practice {
  :root {
    --scene-active: var(--focus);
    --scene-compare: var(--brand-ice);
  }

  body {
    padding: clamp(7px, 1.7vw, var(--space-3));
    color: var(--ink);
    text-wrap: pretty;
    accent-color: var(--focus);
  }

  :where(main, article, section, form, fieldset) { min-inline-size: 0; max-inline-size: 100%; }
  :where(h1, h2, h3) { margin-block: 0 .65em; line-height: 1.18; letter-spacing: -.028em; }
  :where(h1) { font-size: clamp(1.5rem, 5.7vw, 2.2rem); }
  :where(h2) { font-size: clamp(1.22rem, 4.2vw, 1.55rem); }
  :where(p, ul, ol, figure, fieldset) { margin-block: 0 1rem; }
  :where(figure) { margin-inline: 0; }
  :where(table) { inline-size: 100%; margin-inline: 0; }
  :where(figcaption, small) { color: var(--muted); }
  :where(form:not([class], [style])) { display: grid; align-items: start; gap: .65rem; }
  :where(form:not([class], [style]) > :is(button, [role="button"])) { justify-self: start; }

  :where(button, [role="button"], input[type="submit"], input[type="button"]) {
    min-block-size: var(--control-size);
    max-inline-size: 100%;
    padding: .56rem .85rem;
    border: 1px solid var(--line);
    border-radius: var(--practice-control-radius);
    background: var(--stage);
    color: var(--ink);
    font: 720 .875rem/1.35 Any Latin, system-ui, sans-serif;
    text-wrap: balance;
  }
  :where(button[aria-pressed="true"], button[aria-selected="true"], [role="button"][aria-pressed="true"]) {
    border-color: var(--accent-line);
    background: var(--accent);
    color: var(--on-accent);
  }
  :where(button[type="submit"], input[type="submit"], [data-any-primary]) {
    background: var(--primary);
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

  :where(input:not([type="button"], [type="submit"], [type="range"], [type="color"], [type="file"], [type="checkbox"], [type="radio"]), select, textarea) {
    min-block-size: var(--control-size);
    min-inline-size: 0;
    max-inline-size: 100%;
    padding: .55rem .72rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: var(--paper);
    color: var(--ink);
    font: inherit;
  }
  :where(label[for]:has(+ input:not([type="checkbox"], [type="radio"], [type="range"]))) { display: block; margin-block-end: .38rem; font-weight: 690; }
  :where(label[for] + input:not([type="checkbox"], [type="radio"], [type="range"])) { display: block; margin-block-end: .65rem; }
  :where(textarea) { inline-size: 100%; min-block-size: 6rem; resize: vertical; }
  :where(input[type="range"]) { min-block-size: 32px; max-inline-size: 100%; }
  :where(input[type="radio"], input[type="checkbox"]) { inline-size: 1.1rem; block-size: 1.1rem; margin: 0; flex: none; }
  :where(label:has(> input[type="radio"], > input[type="checkbox"])) {
    display: flex; align-items: center; gap: .65rem; min-block-size: 42px;
    padding: .4rem .65rem; border: 1px solid var(--soft-line); border-radius: 10px;
  }
  :where(label:has(> input:checked)) { background: var(--accent); border-color: var(--accent-line); }
  :where(fieldset) { padding: .65rem .8rem; border: 1px solid var(--soft-line); border-radius: var(--radius-control); }
  :where(legend) { padding-inline: .35rem; font-weight: 710; }

  :where([data-any-feedback], [role="status"]):not(:empty) {
    margin-block: .75rem;
    padding: .48rem .7rem;
    border-inline-start: 2px solid var(--accent-line);
    color: var(--on-accent);
    overflow-wrap: anywhere;
  }
  :where([data-any-feedback], p[role="status"], output[role="status"]):empty {
    min-block-size: 2.5em;
    margin-block: .75rem;
  }
  :where([data-any-feedback="incorrect"]):not(:empty) { border-color: var(--error-line); color: var(--error-ink); }
  :where(pre) {
    max-inline-size: 100%; overflow: auto; padding: .7rem .85rem;
    border-radius: 10px; background: var(--paper);
  }
  @media (max-width: 360px) {
    :where(button, [role="button"], input[type="submit"], input[type="button"]) { padding-inline: .72rem; }
  }
}
`;
