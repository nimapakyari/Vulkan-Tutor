import { ArrowUpRight, Trash2 } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, json, post } from "../../app/apiClient";
import { BidiText } from "../study/BidiText";
import type { EnglishNotebookEncounter, EnglishNotebookEntry, EnglishNotebookSave,
  EnglishNotebookSource } from "../../../shared/contracts/englishNotebook";

const path = (courseId: string) => "/api/course/" + encodeURIComponent(courseId) + "/english-notebook";
export const englishNotebookKey = ["english-notebook"];
export const readEnglishNotebook = (courseId: string, signal: AbortSignal) =>
  json<{ entries: EnglishNotebookEntry[] }>(path(courseId), { signal });
export const saveEnglishNotebookEntry = (courseId: string, input: EnglishNotebookSave) =>
  json<{ entry: EnglishNotebookEntry }>(path(courseId), post(input));
export async function recordEnglishNotebookEncounter(courseId: string, input: EnglishNotebookEncounter) {
  return (await apiRequest(path(courseId) + "/encounter", post(input))).ok;
}

const labels = { word: "Word", phrase: "Phrase", sentence: "Sentence", pattern: "Pattern" };

function NotebookReference({ source, onOpen }: { source: EnglishNotebookSource; onOpen?: (item: EnglishNotebookSource) => void }) {
  const label = `${source.courseTitle} · ${source.lessonTitle}`;
  return source.courseId && source.lessonId && onOpen ? <button type="button" className="subtle-button english-notebook-source"
    onClick={() => onOpen(source)} title="Open lesson"><BidiText text={label} /><ArrowUpRight size={14} aria-hidden="true" /></button> :
    <span className="notebook-source" dir="auto"><BidiText text={label} /></span>;
}

export function EnglishNotebook({ courseId, term, onOpen }: { courseId: string; term: string;
  onOpen?: (item: EnglishNotebookSource) => void;
}) {
  const query = useQueryClient();
  const entries = useQuery({ queryKey: englishNotebookKey, queryFn: ({ signal }) => readEnglishNotebook(courseId, signal) });
  const remove = useMutation({
    mutationFn: (id: string) => json(path(courseId) + "/" + encodeURIComponent(id), { method: "DELETE" }),
    onSuccess: () => void query.invalidateQueries({ queryKey: englishNotebookKey }),
  });
  const match = (text: string) => text.normalize("NFKC").toLowerCase().includes(term);
  const visible = entries.data?.entries.filter(item => match(item.text) || item.sources.some(source =>
    [source.lessonTitle, source.courseTitle, source.note ?? ""].some(match)));
  return <section className="notebook-chapter" aria-label="English notebook">
    <h3>English notebook</h3>
    {entries.isPending && <p role="status">Loading English notebook…</p>}
    {(entries.error || remove.error) && <p className="error-text" role="alert">{(entries.error || remove.error)?.message}</p>}
    {visible?.length === 0 && <p className="notebook-empty">{term ? "No English entries match." : "Save an English word, phrase, sentence or pattern from any of your English lessons."}</p>}
    <ul className="notebook-list">
      {visible?.map(item => {
        const refs = new Map<string, EnglishNotebookSource>();
        item.sources.forEach(source => {
          const key = JSON.stringify([source.courseId ?? source.courseTitle, source.lessonId ?? source.lessonTitle, source.blockId]);
          if (!refs.has(key)) refs.set(key, source);
        });
        const [first, ...others] = [...refs.values()];
        const note = item.sources.find(source => source.note)?.note;
        return <li key={item.id} data-category={item.kind === "word" ? "vocabulary" : "structure"}>
          <div className="notebook-item-meta"><span className="notebook-chip">{labels[item.kind]}</span></div>
          <strong dir="auto"><BidiText text={item.text} /></strong>
          {note && <p className="notebook-source" dir="auto"><BidiText text={note} /></p>}
          {item.evidence.includes("independent-writing") && <span className="notebook-source">Used in your writing</span>}
          <div className="notebook-item-actions english-notebook-actions">
            {first && <NotebookReference source={first} onOpen={onOpen} />}
            <div className="notebook-item-tools"><button type="button" className="icon-button notebook-remove"
              aria-label={`Remove ${item.text} from English notebook`} title="Remove from English notebook"
              disabled={remove.isPending} onClick={() => remove.mutate(item.id)}><Trash2 size={16} aria-hidden="true" /></button></div>
          </div>
          {others.length > 0 && <details className="notebook-source"><summary>Other lesson sources</summary>
            {others.map((source, index) => <div key={index}><NotebookReference source={source} onOpen={onOpen} /></div>)}</details>}
        </li>;
      })}
    </ul>
  </section>;
}
