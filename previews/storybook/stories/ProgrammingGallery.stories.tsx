import { problemGallery } from "./problemLabData.mjs";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { Activity } from "../../../src/types";
import { InteractionCard, InteractionHeader } from "../../../src/features/practice/InteractionCard";
import { Sandbox } from "../../../src/features/practice/Sandbox";
import { programmingActivityIcon } from "../../../src/features/programming/ProgrammingActivityIcon";
import { ProgrammingWorkshop } from "../../../src/features/programming/ProgrammingWorkshop";
import { arrayGallery, canvasGallery, computingGallery, labGallery } from "./programmingGalleryData.mjs";
import { aiEngineeringGallery, spatialComputingGallery, workbenchGallery } from "./computingWorkbenchData.mjs";
import "../../../src/ui/practice.css";
import "./programmingGallery.css";

const meta = { title: "Vulkan/Programming", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

function Example({ activity, id, language = "en", nested = false }: { activity: Activity; id: string; language?: TeachingLanguage; nested?: boolean }) {
  const card = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = card.current;
    if (!element || visible) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setVisible(true); }, { rootMargin: "280px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);
  return <InteractionCard ref={card} lang={language} dir={language === "fa" ? "rtl" : "ltr"}>
    <InteractionHeader title={activity.title} heading={nested ? "h4" : "h3"} icon={programmingActivityIcon(activity.recipe?.kind)} />
    {visible ? <Sandbox activity={activity} activityId={"programming-gallery/" + id} teachingLanguage={language} embedded
      onAnswer={() => {}} onSpeak={() => {}} onCoach={async () => ({ verdict: "unscored", feedback: "", hint: "" })} /> :
      <div className="programming-gallery-placeholder" aria-hidden="true" />}
  </InteractionCard>;
}

function Gallery() {
  const [chapterLanguage, setChapterLanguage] = useState<TeachingLanguage>("en");
  const problems = useMemo(() => problemGallery(chapterLanguage), [chapterLanguage]);
  const lessons = useMemo(() => arrayGallery(chapterLanguage), [chapterLanguage]);
  const canvases = useMemo(() => canvasGallery(chapterLanguage), [chapterLanguage]);
  const labs = useMemo(() => labGallery(chapterLanguage), [chapterLanguage]);
  const aiEngineering = useMemo(() => aiEngineeringGallery(chapterLanguage), [chapterLanguage]);
  const tools = useMemo(() => computingGallery(chapterLanguage), [chapterLanguage]);
  const workbench = useMemo(() => workbenchGallery(chapterLanguage), [chapterLanguage]);
  const spatial = useMemo(() => spatialComputingGallery(chapterLanguage), [chapterLanguage]);
  const persian = chapterLanguage === "fa";
  return <main className="programming-gallery" lang={chapterLanguage} dir={persian ? "rtl" : "ltr"}>
    <header className="programming-gallery-header">
      <h1>{persian ? "تعامل‌های برنامه‌نویسی" : "Programming interactions"}</h1>
      <label className="programming-gallery-language">
        <span>{persian ? "زبان آموزش" : "Teaching language"}</span>
        <select value={chapterLanguage} onChange={event => setChapterLanguage(event.target.value === "fa" ? "fa" : "en")}>
          <option value="en" lang="en">English</option>
          <option value="fa" lang="fa">فارسی</option>
        </select>
      </label>
      <nav aria-label={persian ? "بخش‌های نمونه‌ها" : "Gallery sections"}>
        <a href="#problems">{persian ? "حل مسئله" : "Problem solving"}</a>
        <a href="#ai-engineering">{persian ? "مهندسی هوش مصنوعی" : "AI engineering"}</a>
        <a href="#computing-workbench">{persian ? "ابزارهای چندمنظوره" : "Reusable tools"}</a>
        <a href="#spatial-computing">{persian ? "مدل‌های فضایی" : "Spatial models"}</a>
        <a href="#canvas">{persian ? "بوم" : "Canvas"}</a>
        <a href="#programming-labs">{persian ? "آزمایشگاه‌ها" : "Programming labs"}</a>
        <a href="#computing-tools">{persian ? "ابزارهای برنامه‌نویسی" : "Computing tools"}</a>
        <a href="#array-chapter">{persian ? "فصل آرایه" : "Array chapter"}</a>
      </nav>
    </header>
    <section aria-labelledby="problems">
      <h2 id="problems">{persian ? "حل مسئله و تمرین مصاحبه" : "Problem solving and interview practice"}</h2>
      <div className="programming-gallery-grid">
        {problems.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/problem/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section aria-labelledby="ai-engineering">
      <h2 id="ai-engineering">{persian ? "آزمایش‌های مهندسی هوش مصنوعی" : "AI engineering experiments"}</h2>
      <div className="programming-gallery-grid">
        {aiEngineering.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/ai-engineering/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section aria-labelledby="computing-workbench">
      <h2 id="computing-workbench">{persian ? "ابزارهای چندمنظوره" : "Reusable computing tools"}</h2>
      <div className="programming-gallery-grid">
        {workbench.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/workbench/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section aria-labelledby="spatial-computing">
      <h2 id="spatial-computing">{persian ? "مدل‌های فضایی" : "Spatial computing models"}</h2>
      <div className="programming-gallery-grid">
        {spatial.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/spatial/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section aria-labelledby="canvas" lang={chapterLanguage} dir={persian ? "rtl" : "ltr"}>
      <h2 id="canvas">{persian ? "بوم" : "Canvas"}</h2>
      <div className="programming-gallery-grid">
        {canvases.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/canvas/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section aria-labelledby="programming-labs" lang={chapterLanguage} dir={persian ? "rtl" : "ltr"}>
      <h2 id="programming-labs">{persian ? "آزمایشگاه‌های برنامه‌نویسی" : "Programming labs"}</h2>
      <div className="programming-gallery-grid">
        {labs.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/lab/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section aria-labelledby="computing-tools" lang={chapterLanguage} dir={persian ? "rtl" : "ltr"}>
      <h2 id="computing-tools">{persian ? "ابزارهای مشترک برنامه‌نویسی" : "Shared computing tools"}</h2>
      <div className="programming-gallery-grid">
        {tools.map((activity, index) => <Example key={activity.title} activity={activity}
          id={chapterLanguage + "/tool/" + index} language={chapterLanguage} />)}
      </div>
    </section>
    <section className="programming-gallery-chapter" aria-labelledby="array-chapter" lang={chapterLanguage} dir={persian ? "rtl" : "ltr"}>
      <div className="programming-gallery-section-heading">
        <div>
          <h2 id="array-chapter">{persian ? "فصل آرایه" : "Array chapter"}</h2>
          <p>{persian ? "۱۶ درس و ۳۲ تمرین" : "16 lessons and 32 exercises"}</p>
        </div>
      </div>
      <div className="programming-gallery-grid">
        {lessons.map(({ title, activities }, index) => <div key={index} className="programming-gallery-lesson">
          <h3>{title}</h3>
          <ProgrammingWorkshop key={chapterLanguage} language={chapterLanguage} title={title} activities={activities.map((activity, round) =>
            <Example key={round} activity={activity} id={chapterLanguage + "/" + index + "/" + round} language={chapterLanguage} nested />)} />
        </div>)}
      </div>
    </section>
  </main>;
}

export const InteractionGallery: StoryObj<typeof meta> = { render: () => <Gallery /> };
