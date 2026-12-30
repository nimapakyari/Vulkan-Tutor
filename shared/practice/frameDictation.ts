export function insertDictation(value: string, text: string, start: number, end: number) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const left = before && !/[\s([{"'“‘/-]$/u.test(before) && !/^[.,?!:;]/u.test(text) ? " " : "";
  const right = after && !/^[\s.,?!:;)\]}"'”’/-]/u.test(after) ? " " : "";
  const insert = left + text + right;
  return { value: before + insert + after, caret: before.length + insert.length, insert };
}

// Runs inside the opaque lesson frame. No microphone, audio, or credentials cross
// the boundary. The trusted host can send text only to the same visible field.
export function installFrameDictation(send: (kind: string, value: number | {id:number; top:number; right:number}) => void, insertText: typeof insertDictation) {
  type Field = HTMLInputElement | HTMLTextAreaElement;
  const selector = 'textarea,input:not([type]),input[type=text],input[type=search]';
  let target: Field | undefined;
  let original: string | undefined;
  let needsFocus = false;
  let enabled = false;
  let inserting = false;
  let generation = 0;
  let scheduled = 0;

  function writable(field: Field) {
    return field.isConnected && !field.matches(":disabled,:read-only") &&
      !field.closest('[hidden],[inert],[aria-disabled=true],[aria-hidden=true],[data-no-dictation]') &&
      field.getClientRects().length > 0 && getComputedStyle(field).visibility === "visible";
  }
  let previousPosition = "";
  const size = new ResizeObserver(schedule);
  function position() {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const top = Math.round(rect.bottom - Math.min(20,rect.height/2) - 16);
    const right = Math.round(innerWidth - rect.right + 5);
    const key = generation + "/" + top + "/" + right;
    if (previousPosition !== key) {
      previousPosition = key;
      send("dictation-position",{id:generation,top,right});
    }
  }
  function refresh(invalidate = false) {
    const fields = enabled ? [...document.querySelectorAll<Field>(selector)].filter(writable) : [];
    // Never guess which answer to change on a form with several questions.
    const next = fields.find(field => field === document.activeElement) ??
      (target && fields.includes(target) ? target : fields.length === 1 ? fields[0] : undefined);
    const waiting = !next && fields.length > 1;
    if (target === next && needsFocus === waiting && !invalidate) return position();
    size.disconnect();
    if (target !== next) target?.removeAttribute("data-dictatable");
    target = next;
    needsFocus = waiting;
    original = undefined;
    send("dictation-target", target ? ++generation : 0);
    if (target) {
      target.setAttribute("data-dictatable","");
      size.observe(target);
      size.observe(document.body);
      position();
    }
  }
  function schedule() {
    if (enabled && !scheduled) scheduled = requestAnimationFrame(() => { scheduled = 0; refresh(); });
  }
  const observer = new MutationObserver(schedule);
  function watch() {
    if (!enabled || !document.body) return;
    observer.observe(document.body, { childList:true, subtree:true, attributes:true,
      attributeFilter:["type","hidden","readonly","disabled","inert","open","aria-hidden","aria-disabled"] });
    refresh();
  }
  document.addEventListener("DOMContentLoaded", watch);
  document.addEventListener("focusin", () => { if (enabled) refresh(); });
  // Some multi-step activities reuse a textarea across prompts.
  document.addEventListener("click", event => {
    if (enabled && event.isTrusted && event.target instanceof Element && event.target.closest("button,[role=button]")) {
      const current = generation;
      original = undefined;
      requestAnimationFrame(() => refresh(Boolean(target) && current === generation));
    }
  }, true);
  window.addEventListener("resize", schedule);
  document.addEventListener("scroll", schedule, true);
  document.addEventListener("transitionend", schedule, true);
  document.addEventListener("animationend", schedule, true);

  return {
    get inserting() { return inserting; },
    enable(value: boolean) {
      enabled = value;
      observer.disconnect();
      if (enabled) watch();
      else refresh();
    },
    start(id: number) {
      refresh();
      original = generation === id ? target?.value : undefined;
    },
    insert(id: number, transcript: string, focus: boolean) {
      if (!enabled || typeof transcript !== "string" || !transcript.trim()) return;
      refresh();
      const field = target;
      if (!field || generation !== id || original === undefined) return;
      const start = field.selectionStart ?? field.value.length;
      const end = original === field.value ? field.selectionEnd ?? start : start;
      original = undefined;
      const text = field instanceof HTMLInputElement ? transcript.trim().replace(/\s+/gu, " ") : transcript.trim();
      const { value, insert } = insertText(field.value, text, start, end);
      if (field.maxLength >= 0 && value.length > field.maxLength) {
        send("dictation-overflow", id);
        return;
      }
      field.setRangeText(insert, start, end, "end");
      if (focus) field.focus({ preventScroll:true });
      // Permit the recipe's synchronous draft save even after a long recording,
      // without manufacturing a gesture that could activate grading or downloads.
      inserting = true;
      try {
        field.dispatchEvent(new InputEvent("input", { bubbles:true, inputType:"insertText", data:insert }));
      } finally { inserting = false; }
    },
  };
}
