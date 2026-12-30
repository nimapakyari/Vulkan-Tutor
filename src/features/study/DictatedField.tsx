import { useCallback, useRef, type ComponentProps, type ReactNode } from "react";
import { DictationButton } from "./Dictation";
import "./dictatedField.css";

type Props = Pick<ComponentProps<typeof DictationButton>, "label" | "language" | "disabled" | "onStart" | "onBusyChange"> & {
  children: ReactNode;
  hide?: boolean;
};

// Keep controls outside the label. The original field still owns focus, validation,
// autosizing and React's change handler, including when restoring an existing draft.
export function DictatedField({children, hide, ...options}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const target = useCallback(() => box.current?.querySelector<HTMLTextAreaElement | HTMLInputElement>("textarea,input") ?? null, []);
  if (hide) return children;
  return <div ref={box} className="dictated-field">
    {children}
    <DictationButton {...options} target={target}/>
  </div>;
}
