import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { LessonTaskPanel } from "../../../src/features/study/LessonTaskPanel";
import { InteractionCard, InteractionHeader } from "../../../src/features/practice/InteractionCard";
import { Sandbox } from "../../../src/features/practice/Sandbox";
import { playbackChart } from "./practiceGalleryData.mjs";
import "../../../src/ui/workspace.css";
import "../../../src/ui/practice.css";
import "./programmingGallery.css";

const meta = { title: "Vulkan/Programming/Workspace", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

function WorkspacePreview() {
  const [query] = useState(() => new QueryClient());
  return <main className="programming-gallery programming-workspace-preview">
    <header className="programming-gallery-header"><h1>Code workspace</h1></header>
    <div className="programming-gallery-grid">
      <QueryClientProvider client={query}><LessonTaskPanel lessonId="synthetic-storybook-code" slot="evaluation" task={{
        kind: "javascript",
        prompt: "Calculate recall at k. Divide the number of relevant retrieved items by the total number of relevant items.",
        starter: "function recallAtK(retrieved, relevant, k) {\n  const top = retrieved.slice(0, k);\n  const hits = top.filter(id => relevant.includes(id));\n  return hits.length / Math.max(1, relevant.length);\n}",
        cases: [
          { name: "One of two relevant items", check: 'console.log(recallAtK(["A", "B"], ["B", "C"], 2));', expected: "0.5" },
          { name: "Both relevant items", check: 'console.log(recallAtK(["A", "B", "C"], ["A", "C"], 3));', expected: "1" },
          { name: "Cutoff excludes a hit", check: 'console.log(recallAtK(["A", "B"], ["B"], 1));', expected: "0" },
        ],
      }} /></QueryClientProvider>
      <InteractionCard label="Training evidence">
        <InteractionHeader title={playbackChart.title} />
        <Sandbox activity={playbackChart} activityId="synthetic-storybook/learning-curves" embedded
          onAnswer={() => {}} onSpeak={() => {}} onCoach={async () => ({ verdict: "unscored", feedback: "", hint: "" })} />
      </InteractionCard>
    </div>
  </main>;
}

export const CodeWorkspace: StoryObj<typeof meta> = { render: () => <WorkspacePreview /> };
