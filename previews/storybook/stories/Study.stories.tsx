import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Component as AiLoader } from "../../../src/components/ui/ai-loader";
import { Dialog } from "../../../src/ui/Dialog";
import { CourseOptionsPanel } from "../../../src/features/settings/CourseOptionsPanel";
import { LessonSkeleton } from "../../../src/features/study/StudyFeedback";
import type { CourseOptions } from "../../../shared/contracts/course";

function CourseOptionsPreview() {
  const [options, setOptions] = useState<CourseOptions>({ size: "short" });
  return <CourseOptionsPanel options={options} onChange={setOptions} />;
}

function DialogPreview({ error }: { error?: string }) {
  const [open, setOpen] = useState(false);
  return <div style={{ padding: "1rem" }}>
    <button className="primary-button" type="button" onClick={() => setOpen(true)}>Open saved items</button>
    <Dialog title="Saved" open={open} onClose={() => setOpen(false)}>
      {error ? <p className="error-text" role="alert">{error}</p> : <p className="dialog-empty">Save a section to come back to it.</p>}
    </Dialog>
  </div>;
}

const meta = { title: "Vulkan/Study" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
export const CourseOptionsControls: Story = { render: () => <CourseOptionsPreview /> };
export const TutorWorking: Story = { render: () => <AiLoader /> };
export const EmptySaved: Story = { render: () => <DialogPreview /> };
export const ErrorState: Story = { render: () => <DialogPreview error="Saved items could not load. Try again." /> };
export const LoadingLesson: Story = { render: () => <div style={{ maxWidth: 480, padding: "1rem" }}><LessonSkeleton /></div> };
export const ReadingColors: Story = {
  render: () => <div style={{ display: "grid", gap: 8, padding: "1rem" }}>
    {["page", "paper", "stage", "accent", "primary"].map((token) =>
      <div key={token} style={{ padding: 12, borderRadius: 10, background: "var(--" + token + ")", color: "var(--ink)" }}>{token}</div>)}
  </div>,
};
