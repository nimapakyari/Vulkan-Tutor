import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { Activity } from "../../../src/types";
import { InteractionCard, InteractionHeader } from "../../../src/features/practice/InteractionCard";
import { Sandbox } from "../../../src/features/practice/Sandbox";
import { ProgrammingWorkshop } from "../../../src/features/programming/ProgrammingWorkshop";
import { arrayGallery, computingGallery } from "./programmingGalleryData.mjs";
import "../../../src/ui/practice.css";
import "./programmingGallery.css";

const meta = { title: "Vulkan/Programming", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

function Example({ activity, id, language = "en" }: { activity: Activity; id: string; language?: TeachingLanguage }) {
  return <InteractionCard lang={language} dir={language === "fa" ? "rtl" : "ltr"}>
    <InteractionHeader title={activity.title} />
    <Sandbox activity={activity} activityId={"programming-gallery/" + id} teachingLanguage={language} embedded
      onAnswer={() => {}} onSpeak={() => {}} onCoach={async () => ({ verdict: "unscored", feedback: "", hint: "" })} />
  </InteractionCard>;
}

function Gallery() {
  const [chapterLanguage, setChapterLanguage] = useState<TeachingLanguage>("en");
  const lessons = useMemo(() => arrayGallery(chapterLanguage), [chapterLanguage]);
  const persian = chapterLanguage === "fa";
  return <main className="programming-gallery">
    <header className="programming-gallery-header">
      <h1>Programming interactions</h1>
      <nav aria-label="Gallery sections">
        <a href="#computing-tools">Computing tools</a>
        <a href="#array-chapter">Array chapter</a>
      </nav>
    </header>
    <section aria-labelledby="computing-tools">
      <h2 id="computing-tools">Shared computing tools</h2>
      <div className="programming-gallery-grid">
        {computingGallery.map((activity, index) => <Example key={activity.title} activity={activity} id={"tool/" + index} />)}
      </div>
    </section>
    <section className="programming-gallery-chapter" aria-labelledby="array-chapter" lang={chapterLanguage} dir={persian ? "rtl" : "ltr"}>
      <div className="programming-gallery-section-heading">
        <div>
          <h2 id="array-chapter">{persian ? "فصل آرایه" : "Array chapter"}</h2>
          <p>{persian ? "۱۶ درس و ۳۲ تمرین" : "16 lessons and 32 exercises"}</p>
        </div>
        <label className="programming-gallery-language">
          <span>{persian ? "زبان آموزش" : "Teaching language"}</span>
          <select value={chapterLanguage} onChange={event => setChapterLanguage(event.target.value === "fa" ? "fa" : "en")}>
            <option value="en">English</option>
            <option value="fa">فارسی</option>
          </select>
        </label>
      </div>
      <div className="programming-gallery-grid">
        {lessons.map(({ title, activities }, index) => <div key={index} className="programming-gallery-lesson">
          <h3>{title}</h3>
          <ProgrammingWorkshop key={chapterLanguage} language={chapterLanguage} activities={activities.map((activity, round) =>
            <Example key={round} activity={activity} id={chapterLanguage + "/" + index + "/" + round} language={chapterLanguage} />)} />
        </div>)}
      </div>
    </section>
  </main>;
}

export const InteractionGallery: StoryObj<typeof meta> = { render: () => <Gallery /> };
