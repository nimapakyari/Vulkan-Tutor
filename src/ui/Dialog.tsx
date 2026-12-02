import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  title: ReactNode; open: boolean; onClose: () => void; onAfterClose?: () => void; children: ReactNode;
  descriptionId?: string; busy?: boolean; className?: string; lang?: "en"; footer?: ReactNode;
};

export function Dialog({ title, open, onClose, onAfterClose, children, descriptionId, busy = false, className = "", lang, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const trigger = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState<{ title: ReactNode; children: ReactNode; className: string; footer?: ReactNode } | null>(null);
  const actions = open ? footer : visible?.footer;

  useLayoutEffect(() => {
    if (open) setVisible({ title, children, className, footer });
  }, [open, title, children, className, footer]);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      delete dialog.dataset.closing;
      if (dialog.open) return;
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus({ preventScroll: true });
      return;
    }

    if (!dialog.open) return;
    if (document.documentElement.dataset.workspaceMotion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }

    dialog.dataset.closing = "";
    const close = () => { if (dialog.open) dialog.close(); };
    function end(event: TransitionEvent) {
      if (event.target === dialog && event.propertyName === "opacity" && !event.pseudoElement) close();
    }
    dialog.addEventListener("transitionend", end);
    const backup = window.setTimeout(close, 300);
    return () => {
      window.clearTimeout(backup);
      dialog.removeEventListener("transitionend", end);
    };
  }, [open]);

  function finish() {
    if (ref.current?.open) return;
    setVisible(null);
    const focused = document.activeElement;
    if (trigger.current?.isConnected && (!focused || focused === document.body || ref.current?.contains(focused)) &&
        !document.querySelector("dialog[open]")) {
      trigger.current.focus({ preventScroll: true });
    }
    trigger.current = null;
    onAfterClose?.();
  }

  return <dialog ref={ref} className={"dialog glass-surface " + (open ? className : visible?.className ?? className)} data-glass
    lang={lang} dir={undefined}
    aria-labelledby={titleId} aria-describedby={descriptionId} onClose={finish}
    onCancel={(event) => { event.preventDefault(); if (!busy && open) onClose(); }}
    onClick={(event) => { if (!busy && open && event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-content" inert={!open}>
      <div className="dialog-header">
        <h2 id={titleId}>{open ? title : visible?.title}</h2>
        <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose} disabled={busy}><X size={19} /></button>
      </div>
      <div className="dialog-body">{open ? children : visible?.children}</div>
      {actions && <footer className="dialog-footer">{actions}</footer>}
    </div>
  </dialog>;
}

export function openFromButton(event: MouseEvent<HTMLButtonElement>, open: () => void) {
  event.currentTarget.focus({ preventScroll: true });
  open();
}
