import { ArrowUpRight, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { apiRequest, json, post } from "../../app/apiClient";
import { BidiText } from "../study/BidiText";
import type { EnglishNotebookEncounter, EnglishNotebookEntry, EnglishNotebookSave,
  EnglishNotebookSource } from "../../../shared/contracts/englishNotebook";

const path = (courseId: string) => "/api/course/" + encodeURIComponent(courseId) + "/english-notebook";
export const englishNotebookKey = ["english-notebook"];
export const englishNotebookQueryKey = (language = "en") => [...englishNotebookKey, language];
export const readEnglishNotebook = (courseId: string, signal: AbortSignal) =>
  json<{ entries: EnglishNotebookEntry[] }>(path(courseId), { signal });
export const saveEnglishNotebookEntry = (courseId: string, input: EnglishNotebookSave) =>
  json<{ entry: EnglishNotebookEntry }>(path(courseId), post(input));
export async function recordEnglishNotebookEncounter(courseId: string, input: EnglishNotebookEncounter) {
  return (await apiRequest(path(courseId) + "/encounter", post(input))).ok;
}

const labels = { word: "Word", phrase: "Phrase", sentence: "Sentence", pattern: "Pattern" };

const pageSize = 30;

export function EnglishNotebook({ courseId, language, term, onOpen, restoreFocus }: { courseId: string; language: string; term: string;
  onOpen?: (item: EnglishNotebookSource, text:string) => void;
  restoreFocus: () => void;
}) {
  const query = useQueryClient();
  const [limit, setLimit] = useState(pageSize);
  const key = englishNotebookQueryKey(language);
  const entries = useQuery({ queryKey: key, queryFn: ({ signal }) => readEnglishNotebook(courseId, signal) });
  const remove = useMutation({
    mutationFn: (id: string) => json(path(courseId) + "/" + encodeURIComponent(id), { method: "DELETE" }),
    onSuccess: () => {
      restoreFocus();
      void query.invalidateQueries({ queryKey: key });
    },
  });
  const match = (text: string) => text.normalize("NFKC").toLocaleLowerCase().includes(term);
  const visible = entries.data?.entries.filter(item => match(item.text) || item.sources.some(source =>
    [source.lessonTitle, source.courseTitle, source.note ?? ""].some(match)));
  return <section className="language-notebook" aria-label="Saved language entries">
    {entries.isPending && <p role="status">Loading notebook…</p>}
    {(entries.error || remove.error) && <p className="error-text" role="alert">{(entries.error || remove.error)?.message}</p>}
    {visible?.length === 0 && <p className="notebook-empty">{term ? "No entries match your search." : "Select a word or phrase in a lesson to save it here."}</p>}
    {Boolean(visible?.length) && <ul className="notebook-list language-notebook-list">
      {visible?.slice(0, limit).map(item => {
        const source = item.sources.find(source => source.courseId && source.lessonId);
        const note = item.sources.find(source => source.note)?.note;
        return <li key={item.id} data-category={item.kind === "word" ? "vocabulary" : "structure"}>
          <div className="language-notebook-copy">
            <strong dir="auto"><BidiText text={item.text} /></strong>
            <span className="language-notebook-kind">{labels[item.kind]}</span>
            {note && <p className="notebook-source" dir="auto"><BidiText text={note} /></p>}
          </div>
          <div className="notebook-item-tools">
            {source && onOpen && <button type="button" className="icon-button" title="Open source lesson"
              aria-label={`Open source lesson for ${item.text}`} onClick={() => onOpen(source,item.text)}><ArrowUpRight size={18} aria-hidden="true" /></button>}
            <button type="button" className="icon-button notebook-remove"
              aria-label={`Remove ${item.text} from notebook`} title="Remove from notebook"
              disabled={remove.isPending} onClick={() => remove.mutate(item.id)}><Trash2 size={17} aria-hidden="true" /></button>
          </div>
        </li>;
      })}
    </ul>}
    {visible && visible.length > limit && <button className="subtle-button language-notebook-more" type="button"
      onClick={() => setLimit(count => count + pageSize)}>Show more saved entries</button>}
  </section>;
}
