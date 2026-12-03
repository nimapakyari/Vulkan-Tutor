import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import "./utilities.css";
import "./ai-loader.css";

type LoaderProps = {
  size?: number | string;
  text?: string;
  working?: boolean;
  motion?: boolean;
  className?: string;
};

export function Component({ size = 180, text = "Generating", working = true, motion = true, className }: LoaderProps) {
  return <span aria-hidden="true" className={cn("ai-loader relative inline-flex select-none items-center justify-center rounded-full", className)}
    data-working={working} data-motion={motion} style={{ width: size, height: size }}>
    <span className="ai-loader-ring absolute inset-0 rounded-full" />
    <span className="ai-loader-light absolute inset-0 rounded-full" />
    {text && <span className="ai-loader-label relative inline-flex">{Array.from(text).map((letter, index) =>
      <span className="inline-block" key={index} style={{ "--letter-step": index } as CSSProperties}>{letter}</span>)}</span>}
  </span>;
}
