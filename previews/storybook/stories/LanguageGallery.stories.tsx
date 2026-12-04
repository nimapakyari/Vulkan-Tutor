import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bookmark, BookmarkCheck, Check } from "lucide-react";
import { useState } from "react";
import type { EnglishActivityOutcome } from "../../../shared/subjectModules/english/study";
import { Sandbox } from "../../../src/features/practice/Sandbox";
import { InteractionCard, InteractionHeader } from "../../../src/features/practice/InteractionCard";
import { galleryActivities } from "./languageGalleryData.mjs";
import "../../../src/ui/practice.css";
import "../../../src/features/english/englishFocus.css";

const meta = { title: "Vulkan/Language", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

const results = { correct: "Correct", incorrect: "Try another approach", reviewed: "Reviewed", finished: "Done" };

function Example({ activity, label }: typeof galleryActivities[number]) {
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState(new Set<number>());
  const [outcome, setOutcome] = useState<EnglishActivityOutcome>();
  const entries = activity.recipe?.bookmarks;
  const total = activity.recipe?.kind === "language-lab" ? entries?.length ?? 0 : 0;
  const savedHere = saved.has(index);
  const Icon = savedHere ? BookmarkCheck : Bookmark;
  const action = entries?.[index] && <button className="practice-bookmark icon-button" data-saved={savedHere || undefined}
    type="button" aria-label="Save to notebook" aria-pressed={savedHere} onClick={() => setSaved(previous => {
      const updated = new Set(previous);
      if (updated.has(index)) updated.delete(index);
      else updated.add(index);
      return updated;
    })}><Icon size={17} aria-hidden="true" /></button>;
  return <InteractionCard variant="language" className="english-focus-work" label={label}>
    <InteractionHeader title={activity.title} progress={total > 1 ? { current: index + 1, total } : undefined}
      action={action} status={outcome && <span className="english-activity-status" data-status="complete" data-outcome={outcome}>
        {outcome !== "incorrect" && <Check size={15} aria-hidden="true" />}{results[outcome]}</span>} />
    <Sandbox activity={activity} activityId={"language-gallery/" + label} embedded inlineReview
      timedLanguagePractice={label === "IELTS Speaking"}
      onAnswer={attempt => setOutcome(attempt.correct ? "correct" : "incorrect")}
      onComplete={setOutcome} onState={state => {
        if (state && typeof state === "object" && "index" in state && typeof state.index === "number") setIndex(state.index);
      }} onSpeak={(text, language) => {
        const utterance = new SpeechSynthesisUtterance(text);
        if (language) utterance.lang = language;
        window.speechSynthesis?.speak(utterance);
      }} onCoach={async () => ({ verdict: "unscored", feedback: "Lead with your point and support it with one specific detail.", hint: "" })} />
  </InteractionCard>;
}

export const InteractionGallery: StoryObj<typeof meta> = {
  render: () => <main className="english-focus" style={{ maxWidth: "100rem", width: "100%", padding: "clamp(1rem, 3vw, 2.5rem)" }}>
    <h1 style={{ fontFamily: "var(--font-language-heading)", color: "var(--language-ink)" }}>Language activity gallery</h1>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
      alignItems: "start", gap: "var(--space-4)" }}>
      {galleryActivities.map(example => <Example key={example.label} {...example} />)}
    </div>
  </main>,
};
