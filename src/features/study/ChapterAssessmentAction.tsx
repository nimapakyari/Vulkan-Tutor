import { ListChecks } from "lucide-react";
import { openFromButton } from "../../ui/Dialog";

export function ChapterAssessmentAction({ language, onOpen }: { language: "en" | "fa"; onOpen: () => void }) {
  return <button className="secondary-button programming-assessment-action" type="button" onClick={event => openFromButton(event, onOpen)} lang={language} dir="auto">
    <ListChecks size={17} aria-hidden="true" />
    {language === "fa" ? "ارزیابی اختیاری فصل" : "Optional chapter assessment"}
  </button>;
}
