import { Check, Circle } from "lucide-react";
import { useState } from "react";

export function LessonCompletion({ completed, onChange, lang = "en" }: {
  completed: boolean; onChange: (completed: boolean) => Promise<void>; lang?: "en";
}) {

  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setPending(true);
    setError("");
    try { await onChange(!completed); }
    catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }

  const label = "Mark lesson complete";
  return <div className="lesson-completion" lang={lang} dir={undefined}>
    <button type="button" className="lesson-completion-button" disabled={pending}
      aria-busy={pending} aria-pressed={completed} onClick={() => void toggle()}>
      {completed ? <Check size={17} aria-hidden="true" /> : <Circle size={17} aria-hidden="true" />}
      {label}
    </button>
    {error && <p className="error-text" role="alert">{error}</p>}
  </div>;
}
