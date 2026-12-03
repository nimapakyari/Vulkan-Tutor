import type { CSSProperties } from "react";

// Chevron wave from the supplied LoadingState component.
const chevron = Array.from({ length: 9 }, (_, i) => {
  const r = Math.floor(i / 3), c = i % 3;
  return c + Math.abs(r - 1);
});

export function LoaderGrid() {
  return <span aria-hidden="true" className="loader-grid">
    {chevron.map((step, index) => <i key={index} style={{ "--cell-step": step } as CSSProperties} />)}
  </span>;
}
