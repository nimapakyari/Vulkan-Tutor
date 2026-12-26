export const problemStyle = `
.recipe > [data-any-result]:has(> #lab-status:empty) {display:none}
.recipe:has(#lab-body) > [data-any-figure] {padding:0;min-inline-size:0}
#lab-body {display:grid;grid-template-columns:minmax(0,1fr);gap:var(--interaction-section-gap);margin-block-start:var(--interaction-row-gap);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#lab-body :is(small,dt) {font-size:var(--interaction-label-size);color:var(--interaction-muted)}
#lab-body :is(input,button) {min-block-size:var(--interaction-control-size);min-inline-size:0;max-inline-size:100%}
#lab-body input[type=range] {flex:1;inline-size:100%;margin:0;accent-color:var(--interaction-accent)}
#lab-body input[type=text] {inline-size:100%;background:var(--interaction-field);border:1px solid var(--interaction-muted);border-radius:var(--interaction-radius);font-size:1rem}
#lab-body button {min-inline-size:var(--interaction-control-size);padding:var(--space-2);border:1px solid var(--interaction-outline);background:var(--interaction-field);color:var(--interaction-ink);border-radius:var(--interaction-radius);white-space:normal;overflow-wrap:anywhere;transition:background-color var(--press-duration) ease}
#lab-body .cohort-rows {display:grid;gap:var(--space-1)}
#lab-body .cohort-rows button {display:grid;grid-template-columns:2rem 1fr 2rem 1fr;align-items:center;min-height:var(--interaction-control-size);text-align:center}
#lab-body .cohort-rows small {opacity:.75}
#lab-body .cohort-rows button[aria-pressed=false] {background:transparent;border-color:transparent;border-block-end-color:var(--interaction-outline);border-radius:0}
#lab-body .cohort-rows button[aria-pressed=false]:hover {background:var(--interaction-field)}
#lab-body .cohort-rows button[data-mismatch] {outline:2px dashed var(--interaction-accent);outline-offset:-3px}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-practice-motion=reduced]) #lab-body .cohort-rows button {transition:background-color 170ms ease,color 170ms ease, border-radius 170ms ease, transform 170ms ease}
  html:not([data-practice-motion=reduced]) #lab-body .cohort-rows button:active {transform:scale(.98)}
}
#lab-body button[data-parent] {box-shadow:inset 0 0 0 2px var(--interaction-accent)}
#lab-body button[aria-pressed=true] {background:var(--primary);color:var(--on-primary,white)}
#lab-body .problem-row {display:flex;align-items:center;justify-content:space-between;gap:var(--space-2)}
#lab-body .problem-row bdi {max-inline-size:48%}
#lab-body .problem-answer,#lab-body .job {display:grid;gap:var(--space-1);min-inline-size:0}
#lab-body .compare-runs {display:grid;gap:var(--space-1)}
#lab-body .compare-runs button {display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:var(--space-2);text-align:start;padding:var(--space-3);background:transparent;border-color:transparent}
#lab-body .compare-runs button[aria-pressed=true] {background:var(--interaction-selection);border-color:var(--interaction-accent);color:var(--interaction-ink)}
#lab-body .compare-runs button[aria-pressed=false]:hover {background:var(--interaction-field)}
#lab-body .compare-runs strong {grid-column:1/-1}
#lab-body .compare-measure {display:grid;grid-template-columns:1fr auto;gap:var(--space-1);align-items:baseline;min-inline-size:0;font-variant-numeric:tabular-nums}
#lab-body .compare-measure small {color:var(--interaction-muted)}
#lab-body .compare-measure .problem-track {grid-column:1/-1;background:var(--interaction-outline)}
@media(min-width:500px){#lab-body .compare-runs button{grid-template-columns:.8fr 1fr 1fr}#lab-body .compare-runs strong{grid-column:auto}}
#lab-body .problem-track {display:block;position:relative;block-size:.65rem;background:var(--interaction-selection);border-radius:1rem;overflow:hidden}
#lab-body .problem-track i {position:absolute;inset:0;background:var(--canvas-teal);border-radius:inherit;transform-origin:left;transition:transform var(--disclosure-duration) var(--ease-out),left var(--press-duration) var(--ease-out)}
#lab-body .compare-measure:last-child .problem-track i {background:var(--canvas-blue)}
#lab-body .problem-track i[data-blocked] {background:repeating-linear-gradient(120deg,var(--canvas-copper) 0 5px,var(--notice-fill) 5px 8px)}
#lab-body .problem-table {overflow:auto;padding:4px;scrollbar-width:thin}
#lab-body table {inline-size:100%;border-spacing:3px;text-align:center}
#lab-body :is(th,td) {padding:0;font-size:var(--interaction-label-size);min-inline-size:3rem}
#lab-body td button {inline-size:100%}
#lab-body [data-picked] {background:var(--interaction-selection)}
#lab-body [data-detected],#lab-body [data-picked] [data-diff] {color:var(--interaction-accent);font-weight:700}
#lab-body [data-picked] [data-diff] {text-decoration:underline;text-underline-offset:.2em}
#lab-body [id^="variant-"],#lab-body [id^="case-"] {transition:color var(--press-duration) ease,background-color var(--press-duration) ease}
#lab-body .problem-window {display:flex;gap:3px;overflow:auto;padding:4px;text-align:center;scrollbar-width:thin}
#lab-body .problem-window>div {display:grid;flex:1;gap:var(--space-1)}
#lab-body .problem-window button {touch-action:pan-y;user-select:none;cursor:ew-resize;border-radius:var(--radius-small)}
#lab-body .problem-window button[aria-pressed=true] {border-color:transparent}
#lab-body .problem-window>div:has(+ div button[aria-pressed=true]) button[aria-pressed=true] {border-end-end-radius:2px;border-start-end-radius:2px}
#lab-body .problem-window>div:has(button[aria-pressed=true])+div button[aria-pressed=true] {border-end-start-radius:2px;border-start-start-radius:2px}
#lab-body .problem-window>div:has(button[aria-pressed=true]) small {color:var(--interaction-accent);font-weight:700}
#lab-body .problem-row {flex-wrap:wrap;line-height:1.45}
#lab-body .problem-row b {font-variant-numeric:tabular-nums;color:var(--interaction-accent)}
#lab-body .problem-answer {gap:var(--space-2)}
#lab-body input[type=text] {padding:var(--space-2) var(--space-3)}
#lab-body :is(td,th) {padding-block:var(--space-1)}
#lab-lines code {transition:background-color var(--press-duration) ease}
#lab-lines {counter-reset:line;white-space:pre-wrap;background:var(--interaction-field);border-radius:var(--interaction-radius);padding-block:var(--space-2)}
#lab-lines code {display:flex;gap:var(--space-2);padding:2px var(--space-2);color:var(--interaction-ink);font-size:.875rem;line-height:1.55}
#lab-lines code::before {counter-increment:line;content:counter(line);color:var(--interaction-muted);min-width:2ch;text-align:end}
#lab-lines [aria-current=true] {background:var(--interaction-selection);box-shadow:inset 3px 0 var(--interaction-accent)}
#lab-stack,.problem-fields {display:flex;gap:var(--space-2);flex-wrap:wrap;list-style:none;padding:0;margin:0}
#lab-stack li {animation:frame-in var(--disclosure-duration) var(--ease-out);font-family:monospace}
#lab-stack li+li::before {content:"→ ";color:var(--interaction-muted)}
.problem-fields>div {flex:1 1 4rem;overflow-wrap:anywhere}
.problem-fields dt {font-size:var(--interaction-label-size);color:var(--interaction-muted)}
.problem-fields dd {font-weight:700;margin:0}
@keyframes frame-in {from {opacity:.55;translate:0 3px}}
html[data-practice-motion=reduced] #lab-body * {animation:none;transition:none}
@media(prefers-reduced-motion:reduce){#lab-body * {animation:none!important;transition:none!important}}

#lab-body:has(#pipeline-bank) {gap:var(--space-2)}
.pipeline-count {display:flex;justify-content:flex-end;color:var(--interaction-muted);font-size:var(--interaction-label-size)}
:is(#pipeline-order,#pipeline-bank) {display:grid;gap:var(--space-2)}
:is(#pipeline-order,#pipeline-bank):empty {display:none}
#lab-body :is(#pipeline-order,#pipeline-bank) button {display:flex;gap:var(--space-3);align-items:center;justify-content:flex-start;text-align:start;font-weight:550}
#lab-body #pipeline-bank button {border-color:transparent;background:transparent}
#lab-body #pipeline-bank button:hover {background:var(--interaction-field)}
#lab-body #pipeline-order button {background:color-mix(in srgb,var(--canvas-teal) 10%,var(--interaction-surface));color:var(--interaction-ink);border-color:transparent}
#lab-body #pipeline-order button[data-blocked] {background:var(--notice-fill);color:var(--notice-ink);border-color:var(--notice-line)}
:is(#pipeline-order,#pipeline-bank) button span {display:grid;place-items:center;min-inline-size:1.55rem;block-size:1.55rem;background:var(--interaction-selection);color:var(--interaction-accent);border-radius:50%;font-variant-numeric:tabular-nums}
#pipeline-order button span {background:var(--success-fill);color:var(--success-ink)}
`;
