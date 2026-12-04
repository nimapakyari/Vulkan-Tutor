import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  title: ReactNode; open: boolean; onClose: () => void; onAfterClose?: () => void; children: ReactNode;
  desktopPanel?: boolean; descriptionId?: string; closeLabel?: string; busy?: boolean; className?: string; lang?: string; footer?: ReactNode;
};

export function Dialog({ title, open, onClose, onAfterClose, children, descriptionId, closeLabel, desktopPanel = false, busy = false, className = "", lang, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [wide, setWide] = useState(() => matchMedia("(min-width: 716px)").matches);
  useLayoutEffect(() => {
    if (!desktopPanel) return;
    const viewport = matchMedia("(min-width: 716px)");
    const update = () => setWide(viewport.matches);
    update();
    viewport.addEventListener("change", update);
    return () => viewport.removeEventListener("change", update);
  }, [desktopPanel]);
  const modeless = desktopPanel && wide;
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
      if (dialog.open && dialog.matches(":modal") === !modeless) return;
      if (dialog.open) dialog.close();
      else trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (modeless) dialog.show();
      else dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus({ preventScroll: true });
      return;
    }

    if (!dialog.open) return;
    if (document.documentElement.dataset.workspaceMotion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      dialog.close();
      return;
    }

    dialog.dataset.closing = "";
    let interrupted = false;
    const transitions = dialog.getAnimations().map(animation => animation.finished);
    void Promise.allSettled(transitions).then(() => {
      if (!interrupted && dialog.open) dialog.close();
    });
    return () => { interrupted = true; };
  }, [open, modeless, desktopPanel]);

  useLayoutEffect(() => {
    if (!open || !modeless) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const activeLayer = (event.target as Element | null)?.closest?.('[role="menu"], dialog[open]');
      if (!activeLayer || activeLayer === ref.current) onClose();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open, modeless, onClose]);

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
    lang={lang} dir={lang === "fa" ? "rtl" : undefined}
    aria-labelledby={titleId} aria-describedby={descriptionId} onClose={finish}
    onCancel={(event) => { event.preventDefault(); if (!busy && open) onClose(); }}
    onClick={(event) => { if (!desktopPanel && !busy && open && event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-content" inert={!open}>
      <div className="dialog-header">
        <h2 id={titleId}>{open ? title : visible?.title}</h2>
        <button className="icon-button" type="button" aria-label={closeLabel ?? (lang === "fa" ? "بستن پنجره" : "Close dialog")} onClick={onClose} disabled={busy}><X size={19} /></button>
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
