import type { CSSProperties } from "react";

// Chevron wave and perimeter order from the supplied LoadingState component.
const chevron = Array.from({ length: 9 }, (_, i) => {
  const r = Math.floor(i / 3), c = i % 3;
  return c + Math.abs(r - 1);
});

const ORBIT_ORDER = [0, 1, 2, 5, 8, 7, 6, 3];
const orbit = Array.from({ length: 9 }, (_, i) => {
  const k = ORBIT_ORDER.indexOf(i);
  return k === -1 ? null : k;
});

export function LoaderGrid({ variant = "drive" }: { variant?: "drive" | "orbit" }) {
  const steps = variant === "orbit" ? orbit : chevron;
  return <span aria-hidden="true" className="loader-grid" data-pattern={variant}>
    {steps.map((step, index) => <i key={index} data-idle={step === null || undefined}
      style={{ "--cell-step": step ?? 0 } as CSSProperties} />)}
  </span>;
}
