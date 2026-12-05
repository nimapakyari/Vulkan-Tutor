import { useEffectEvent, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  title: ReactNode; open: boolean; onClose: () => void; onAfterClose?: () => void; children: ReactNode;
  headerDetail?: ReactNode; headerActions?: ReactNode;
  desktopPanel?: boolean; descriptionId?: string; closeLabel?: string; busy?: boolean; className?: string; lang?: string; footer?: ReactNode;
};

export function Dialog({ title, open, onClose, onAfterClose, children, descriptionId, closeLabel, desktopPanel = false, busy = false, className = "", lang, footer, headerDetail, headerActions }: Props) {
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
  const backdropPress = useRef(false);
  const snapshot = useRef<{ title: ReactNode; children: ReactNode; className: string; footer?: ReactNode; headerDetail?: ReactNode; headerActions?: ReactNode } | null>(null);
  const [retainContent, setRetainContent] = useState(false);
  const visible = open ? { title, children, className, footer, headerDetail, headerActions } : retainContent ? snapshot.current : null;

  useLayoutEffect(() => {
    if (open) snapshot.current = { title, children, className, footer, headerDetail, headerActions };
  }, [open, title, children, className, footer, headerDetail, headerActions]);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      setRetainContent(true);
      delete dialog.dataset.closing;
      if (dialog.open && dialog.matches(":modal") === !modeless) return;
      const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const restore = dialog.open && focused && dialog.contains(focused) ? focused : null;
      if (dialog.open) dialog.close();
      else trigger.current = focused;
      if (modeless) dialog.show();
      else dialog.showModal();
      (restore ?? dialog.querySelector<HTMLElement>("[data-initial-focus]"))?.focus({ preventScroll: true });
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

  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || busy) return;
    const activeLayer = (event.target as Element | null)?.closest?.('[role="menu"], dialog[open]');
    if (!activeLayer || activeLayer === ref.current) {
      event.preventDefault();
      onClose();
    }
  });
  useLayoutEffect(() => {
    if (!open || !modeless) return;
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open, modeless]);

  function finish() {
    if (ref.current?.open) return;
    snapshot.current = null;
    setRetainContent(false);
    const focused = document.activeElement;
    if (trigger.current?.isConnected && (!focused || focused === document.body || ref.current?.contains(focused)) &&
        !document.querySelector("dialog[open]")) {
      trigger.current.focus({ preventScroll: true });
    }
    trigger.current = null;
    onAfterClose?.();
  }

  return <dialog ref={ref} className={"dialog glass-surface " + (visible?.className ?? className)} data-glass
    lang={lang} dir={lang === "fa" ? "rtl" : undefined}
    aria-labelledby={titleId} aria-describedby={descriptionId} onClose={finish}
    onCancel={(event) => { event.preventDefault(); if (!busy && open) onClose(); }}
    onPointerDown={(event) => { backdropPress.current = event.isPrimary && event.target === event.currentTarget; }}
    onClick={(event) => {
      const outside = backdropPress.current && event.target === event.currentTarget;
      backdropPress.current = false;
      if (!desktopPanel && !busy && open && outside) onClose();
    }}>
    <div className="dialog-content" inert={!open}>
      <div className="dialog-header">
        {visible?.headerDetail ? <div className="dialog-heading">
          <h2 id={titleId}>{visible.title}</h2>
          {visible.headerDetail}
        </div> : <h2 id={titleId}>{visible?.title}</h2>}
        {visible?.headerActions}
        <button className="icon-button" type="button" aria-label={closeLabel ?? (lang === "fa" ? "بستن پنجره" : "Close dialog")} onClick={onClose} disabled={busy}><X size={19} /></button>
      </div>
      <div className="dialog-body">{visible?.children}</div>
      {visible?.footer && <footer className="dialog-footer">{visible.footer}</footer>}
    </div>
  </dialog>;
}

export function openFromButton(event: MouseEvent<HTMLButtonElement>, open: () => void) {
  event.currentTarget.focus({ preventScroll: true });
  open();
}
