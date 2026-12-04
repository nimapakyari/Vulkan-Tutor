import { useEffect, useRef, useState } from "react";
import { CodeXml } from "lucide-react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { bracketMatching, defaultHighlightStyle, indentOnInput, syntaxHighlighting } from "@codemirror/language";

async function languageExtension(language: string) {
  const name = language.toLowerCase();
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

const languageLabels: Record<string, string> = { python: "Python", py: "Python", javascript: "JavaScript", js: "JavaScript",
  typescript: "TypeScript", ts: "TypeScript", rust: "Rust", rs: "Rust", go: "Go", golang: "Go" };

export default function CodeEditor({ label, language, value, onChange }: {
  label: string; language: string; value: string; onChange: (value: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>(null);
  const change = useRef(onChange);
  const initial = useRef(value);
  const [mode] = useState(() => new Compartment());
  useEffect(() => { change.current = onChange; }, [onChange]);

  useEffect(() => {
    if (!element.current) return;
    const view = new EditorView({ parent: element.current, state: EditorState.create({ doc: initial.current, extensions: [
      lineNumbers(), history(), drawSelection(), highlightActiveLine(), bracketMatching(), indentOnInput(),
      syntaxHighlighting(defaultHighlightStyle), keymap.of([...defaultKeymap, ...historyKeymap]), mode.of([]),
      EditorView.contentAttributes.of({ "aria-label": label, spellcheck: "false", autocapitalize: "off", "data-gramm": "false" }),
      EditorState.changeFilter.of((transaction) => transaction.newDoc.length <= 20_000),
      EditorView.updateListener.of((update) => { if (update.docChanged) change.current(update.state.doc.toString()); }),
    ] }) });
    editor.current = view;
    return () => { editor.current = null; view.destroy(); };
  }, [label, mode]);

  useEffect(() => {
    let active = true;
    void languageExtension(language).then((extension) => {
      if (active) editor.current?.dispatch({ effects: mode.reconfigure(extension) });
    }).catch(() => {});
    return () => { active = false; };
  }, [label, language, mode]);

  useEffect(() => {
    const view = editor.current;
    if (view && value !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  const languageLabel = languageLabels[language.toLowerCase()] ?? language;
  return <div className="lesson-code-editor">
    <div className="lesson-code-bar"><span><CodeXml size={15} aria-hidden="true" />{label}</span>{languageLabel && <bdi>{languageLabel}</bdi>}</div>
    <div ref={element} />
  </div>;
}
