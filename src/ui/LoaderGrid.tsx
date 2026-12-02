import type { CSSProperties } from "react";

// Chevron wave and perimeter order from the supplied LoadingState component.
const chevron = Array.from({ length: 9 }, (_, i) => {
  const r = Math.floor(i / 3), c = i % 3;
  return (c + Math.abs(r - 1)) * 90;
});

const ORBIT_ORDER = [0, 1, 2, 5, 8, 7, 6, 3];
const orbit = Array.from({ length: 9 }, (_, i) => {
  const k = ORBIT_ORDER.indexOf(i);
  return k === -1 ? null : k * 110;
});

export function LoaderGrid({ variant = "drive" }: { variant?: "drive" | "orbit" }) {
  const delays = variant === "orbit" ? orbit : chevron;
  return <span aria-hidden="true" className="loader-grid" data-pattern={variant}>
    {delays.map((delay, index) => <i key={index} data-idle={delay === null || undefined}
      style={{ "--cell-delay": `${delay ?? 0}ms` } as CSSProperties} />)}
  </span>;
}
