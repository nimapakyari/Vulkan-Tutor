import type { Meta, StoryObj } from "@storybook/react-vite";
import { InteractionCard, InteractionHeader } from "../../../src/features/practice/InteractionCard";
import { Sandbox } from "../../../src/features/practice/Sandbox";
import { practiceGalleryActivities } from "./practiceGalleryData.mjs";
import "../../../src/ui/practice.css";

const meta = { title: "Vulkan/Practice", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

export const InteractionGallery: StoryObj<typeof meta> = {
  render: () => <main style={{ maxWidth: "100rem", marginInline: "auto", padding: "clamp(1rem, 3vw, 2.5rem)" }}>
    <h1 style={{ fontFamily: "var(--font-heading)", color: "var(--ink)", marginBlockEnd: "var(--space-4)" }}>Shared interaction gallery</h1>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
      alignItems: "start", gap: "var(--space-4)" }}>
      {practiceGalleryActivities.map(({ label, activity }) => <InteractionCard key={label} label={label}>
        <InteractionHeader title={activity.title} />
        <Sandbox activity={activity} activityId={"practice-gallery/" + label} embedded
          onAnswer={() => {}} onSpeak={(text, language) => {
            const utterance = new SpeechSynthesisUtterance(text);
            if (language) utterance.lang = language;
            window.speechSynthesis?.speak(utterance);
          }}
          onCoach={async () => ({ verdict: "unscored", feedback: "Try a second value and compare the results.", hint: "" })} />
      </InteractionCard>)}
    </div>
  </main>,
};
