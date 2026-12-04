import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useId, useRef, useState } from "react";
import { activityDesign } from "../../../shared/practice/activityDesign";
import { InteractionActions, InteractionCard, InteractionHeader } from "../../../src/features/practice/InteractionCard";

const meta = { title: "Vulkan/Design System", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

const colors = [
  ["Card", "surface"], ["Field", "field"], ["Selected", "selection"], ["Text", "ink"],
  ["Supporting text", "muted"], ["Field edge", "border"], ["Primary action", "accent"],
] as const;
const dimensions = [
  ["Title", "title-size", "18 px"], ["Text and fields", "body-size", "16 px"], ["Labels", "label-size", "14 px"],
  ["Within a row", "row-gap", "12 px"], ["Between regions", "section-gap", "16 px"],
  ["Card inset", "padding", "16–24 px"], ["Control target", "control-size", "44 px"], ["Control radius", "radius", "12 px"],
] as const;

const columns = {
  display: "grid", gap: "var(--interaction-section-gap)", alignItems: "start",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 22rem), 1fr))",
};

function CardPreview({ variant }: { variant: "general" | "language" }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const label = useId();
  const [bookmarked, setBookmarked] = useState(false);
  const [feedback, setFeedback] = useState<"empty" | "saved">();
  const Icon = bookmarked ? BookmarkCheck : Bookmark;
  return <InteractionCard as="aside" label={variant === "language" ? "Language card" : "General card"} variant={variant} className="lesson-task">
    <InteractionHeader title={variant === "language" ? "Describe the change" : "Explain your observation"}
      action={<button className="practice-bookmark icon-button" type="button" aria-label="Bookmark example"
        aria-pressed={bookmarked} data-saved={bookmarked || undefined} onClick={() => setBookmarked(value => !value)}>
        <Icon size={18} aria-hidden="true" />
      </button>} />
    <label htmlFor={label}>
      <span className="lesson-rewrite-label">Your answer</span>
      <textarea id={label} ref={field} rows={2} placeholder="Write one sentence"
        aria-describedby={feedback ? label + "-feedback" : undefined} aria-invalid={feedback === "empty" || undefined}
        onChange={() => { if (feedback) setFeedback(undefined); }} />
    </label>
    <InteractionActions><button type="button" className="primary-button task-primary" onClick={() => {
      if (field.current?.value.trim()) setFeedback("saved");
      else { setFeedback("empty"); field.current?.focus(); }
    }}>Check answer</button></InteractionActions>
    {feedback && <p id={label + "-feedback"} role="status" style={{ fontSize: "var(--interaction-label-size)" }}>
      {feedback === "saved" ? "You’ve entered an answer." : "Enter an answer before checking."}
    </p>}
  </InteractionCard>;
}

export const InteractionTokens: StoryObj<typeof meta> = {
  render: () => <main style={{ display: "grid", gap: "var(--space-6)", maxWidth: "80rem", margin: "auto",
    padding: "clamp(1rem, 3vw, 2rem)", color: "var(--ink)" }}>
    <header>
      <h1 style={{ fontFamily: "var(--font-ui)" }}>Interaction design tokens</h1>
      <p>Shared header, {activityDesign.slots.map(({ region }) => region).join(", ")}.</p>
    </header>
    <section aria-label="Interaction colors" style={columns}>
      {(["general", "language"] as const).map(variant => <InteractionCard key={variant} variant={variant}>
        <InteractionHeader title={variant === "general" ? "General palette" : "Language palette"} />
        <dl style={{ display: "grid", gap: "var(--space-2)", margin: 0 }}>
          {colors.map(([name, token]) => <div key={token} style={{ display: "grid", gridTemplateColumns: "2rem minmax(0, 1fr)",
            gap: "var(--space-2)", alignItems: "center" }}>
            <dt aria-label={name} title={name} style={{ width: "2rem", height: "2rem", borderRadius: "var(--radius-chip)",
              border: "1px solid var(--interaction-outline)", background: `var(--interaction-${token})` }} />
            <dd style={{ margin: 0 }}><strong>{name}</strong><br /><code>--interaction-{token}</code></dd>
          </div>)}
        </dl>
      </InteractionCard>)}
    </section>
    <InteractionCard label="Typography and spacing">
      <InteractionHeader title="Typography and spacing" />
      <dl style={{ ...columns, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))", margin: 0 }}>
        {dimensions.map(([name, token, value]) => <div key={token}>
          <dt><strong>{name}</strong> · {value}</dt><dd style={{ margin: 0 }}><code>--interaction-{token}</code></dd>
        </div>)}
      </dl>
    </InteractionCard>
    <section style={columns} aria-label="Card examples">
      <CardPreview variant="general" />
      <CardPreview variant="language" />
    </section>
  </main>,
};
