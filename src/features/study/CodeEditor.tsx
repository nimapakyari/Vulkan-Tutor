import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ActivityReset } from "../practice/InteractionCard";
import { Copy, WrapText } from "lucide-react";
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { Compartment, EditorSelection, EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, drawSelection, highlightActiveLine, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentMore, indentLess, toggleComment } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, foldKeymap, indentOnInput, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import { linter, type Diagnostic } from "@codemirror/lint";
import "./codeWorkspace.css";

const workspaceHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.controlKeyword], color: "var(--code-keyword)", fontWeight: "650" },
  { tag: [tags.string, tags.regexp], color: "var(--canvas-copper)" },
  { tag: [tags.number, tags.atom, tags.bool, tags.null], color: "var(--canvas-teal)" },
  { tag: [tags.typeName, tags.className, tags.function(tags.variableName)], color: "var(--canvas-violet)" },
  { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
  { tag: tags.invalid, color: "var(--error-ink)" },
]);

async function languageExtension(language: string): Promise<Extension> {
  const name = language.toLowerCase();
  if (name === "sql" || name === "sqlite") {
    const { sql, SQLite } = await import("@codemirror/lang-sql");
    return sql({ dialect: SQLite });
  }
  if (name === "python" || name === "py") return (await import("@codemirror/lang-python")).python();
  if (["javascript", "typescript", "js", "jsx", "ts", "tsx"].includes(name)) {
    const { javascript } = await import("@codemirror/lang-javascript");
    return javascript({ jsx: name.endsWith("x"), typescript: name === "typescript" || name.startsWith("ts") });
  }
  if (!name) return [];
  const aliases: Record<string, string> = { rs: "rust", golang: "go", "c++": "cpp", "c#": "csharp", sh: "shell" };
  const { languages } = await import("@codemirror/language-data");
  const target = aliases[name] ?? name;
  const match = languages.find(({ name, alias, extensions }) => name.toLowerCase() === target || alias.includes(target) || extensions.includes(target));
  return match ? match.load() : [];
}

const languageLabels: Record<string, string> = { sql: "SQL", sqlite: "SQLite", python: "Python", py: "Python", javascript: "JavaScript", js: "JavaScript",
  typescript: "TypeScript", ts: "TypeScript", rust: "Rust", rs: "Rust", go: "Go", golang: "Go" };

export default function CodeEditor({ toolbar, label, language, value, starter, onChange, onExecute, actions, focusText, readOnly=false, locale = "en" }: {
  toolbar: HTMLElement | null; label: string; language: string; value: string; starter: string; onChange: (value: string) => void;
  focusText?:string;
  readOnly?: boolean;
  onDictation?: (active: boolean) => void;
  onExecute?: () => void; actions?: ReactNode; locale?: "en" | "fa";
}) {
  const element = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>(null);
  const current = useRef({ onChange, onExecute });
  const doc = useRef(value);
  const [point] = useState(()=>new Compartment());
  const [mode] = useState(() => new Compartment());
  const [wrapping] = useState(() => new Compartment());
  const [wrap, setWrap] = useState(true);
  const [notice, setNotice] = useState("");
  const translate = (en: string, fa: string) => locale === "fa" ? fa : en;
  useEffect(() => { current.current = { onChange, onExecute }; }, [onChange, onExecute]);

  useEffect(() => {
    if (!element.current) return;
    const syntaxDiagnostics = linter(view => {
      const diagnostics: Diagnostic[] = [];
      syntaxTree(view.state).iterate({ enter: node => {
        if (node.type.isError && diagnostics.length < 20) {
          diagnostics.push({ from: node.from, to: node.to, severity: "warning",
            message: locale === "fa" ? "ساختار کد را در این نقطه بررسی کن." : "Check the syntax here." });
        }
      } });
      return diagnostics;
    }, { delay: 500 });
    const view = new EditorView({ parent: element.current, state: EditorState.create({ doc: doc.current, extensions: [
      point.of([]), EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly), history(), drawSelection(), highlightActiveLine(), bracketMatching(), indentOnInput(),
      closeBrackets(), autocompletion(), search({ top: true }), highlightSelectionMatches(), syntaxDiagnostics,
      syntaxHighlighting(workspaceHighlight), mode.of([]), wrapping.of([]),
      keymap.of([
        { key: "Mod-Enter", run: () => { if (!current.current.onExecute) return false; current.current.onExecute(); return true; } },
        { key: "Mod-]", run: indentMore }, { key: "Mod-[", run: indentLess }, { key: "Mod-/", run: toggleComment },
        ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...foldKeymap, ...defaultKeymap, ...historyKeymap,
      ]),
      EditorView.contentAttributes.of({ "aria-label": label, spellcheck: "false", autocapitalize: "off", "data-gramm": "false" }),
      EditorState.changeFilter.of(transaction => transaction.newDoc.length <= 20_000),
      EditorView.updateListener.of(update => {
        if (update.docChanged) current.current.onChange(update.state.doc.toString());
      }),
    ] }) });
    editor.current = view;
    return () => {
      doc.current = view.state.doc.toString();
      editor.current = null;
      view.destroy();
    };
  }, [readOnly, label, locale, mode, wrapping]);

  useEffect(() => {
    let active = true;
    void languageExtension(language).then(extension => {
      if (active) editor.current?.dispatch({ effects: mode.reconfigure(extension) });
    }).catch(() => {});
    return () => { active = false; };
  }, [label, locale, language, mode]);

  useEffect(() => {
    const view = editor.current;
    if (view && value !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    editor.current?.dispatch({ effects: wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [label, locale, wrap, wrapping]);

  useEffect(()=>{
    const view=editor.current;
    const at=focusText ? view?.state.doc.toString().indexOf(focusText) ?? -1 : -1;
    view?.dispatch({effects:point.reconfigure(EditorView.decorations.of(at>=0 && focusText ?
      Decoration.set([Decoration.mark({class:"lb-focus"}).range(at,at+focusText.length)]) : Decoration.none))});
  },[focusText,value,point,readOnly,label,locale]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(editor.current?.state.doc.toString() ?? value);
      setNotice(translate("Code copied.", "کد کپی شد."));
    } catch { setNotice(translate("Couldn’t copy the code.", "کپی‌کردن کد ممکن نشد.")); }
  }

  function restore() {
    const view = editor.current;
    if (!view) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: starter }, selection: EditorSelection.cursor(0), userEvent: "input" });
    setNotice(translate("Starter code restored. You can undo this change.", "کد آغازین بازیابی شد. این تغییر قابل واگردانی است."));
    view.focus();
  }

  const languageLabel = languageLabels[language.toLowerCase()] ?? language;
  const toolbarLabel = useId();
  const copyLabel = translate("Copy code", "کپی کد");
  const wrapLabel = translate("Wrap long lines", "شکستن خط‌های بلند");
  const restoreLabel = translate("Restore starter code", "بازیابی کد آغازین");
  return <section className="lesson-code-editor code-workspace" aria-label={[label, languageLabel].filter(Boolean).join(" · ")}>
    {toolbar && createPortal(
      <div className="lesson-code-bar code-workspace-tools" role="group" aria-labelledby={toolbarLabel}>
        <span className="screen-reader-only" id={toolbarLabel}>{translate("Editor tools", "ابزارهای ویرایشگر")} {languageLabel}</span>
        <button type="button" className="code-icon" aria-label={copyLabel} title={copyLabel}
          disabled={!value} onClick={() => void copy()}><Copy size={16} aria-hidden="true" /></button>
        <button type="button" className="code-icon" aria-label={wrapLabel} title={wrapLabel}
          aria-pressed={wrap} onClick={() => setWrap(previous => !previous)}><WrapText size={16} aria-hidden="true" /></button>
        <ActivityReset label={restoreLabel} disabled={value === starter} onReset={restore} />
      </div>, toolbar)}
    <div className="code-workspace-editor" ref={element} />
    {actions && <div className="code-workspace-actions" dir={locale === "fa" ? "rtl" : "ltr"}>{actions}</div>}
    <span className="scene-accessible-heading" aria-live="polite" aria-atomic="true">{notice}</span>
  </section>;
}
