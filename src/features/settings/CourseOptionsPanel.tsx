import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { ChevronDown, Gauge, Layers2, Globe2, Hash, Languages, Layers3, ScanLine, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { type CourseOptions } from "../../../shared/contracts/course";
import { courseSizes, maxCourseLessons } from "../../../shared/course/length";

const lessonCounts = Array.from({ length: maxCourseLessons }, (_, index) => index + 1);

export function CourseOption({ icon: Icon, label, className, ...props }: ComponentProps<"select"> & { icon: LucideIcon; label: string }) {
  const name = useId();
  return <label className={className}>
    <span id={name}>{label}</span>
    <span className="option-select">
      <select {...props} aria-labelledby={name} />
      <Icon size={17} className="select-leading" aria-hidden="true" />
      <ChevronDown size={15} className="select-chevron" aria-hidden="true" />
    </span>
  </label>;
}

export function CourseOptionsPanel({ options, onChange, disabled = false, detectedMode, children, linked }: {
  options: CourseOptions; onChange: (next: CourseOptions) => void; disabled?: boolean; detectedMode?: string;
  children?: ReactNode; linked?: boolean;
}) {
  const [expanded, setExpanded] = useState(Boolean(linked));
  const advancedId = useId();
  const search = options.research !== false;
  const adjustments = [linked, options.difficulty && options.difficulty !== "auto", options.depth && options.depth !== "auto"].filter(Boolean).length;
  return <div className="course-options">
    <div className="option-fields course-core-options">
      <CourseOption label="Course mode" icon={Layers2} disabled={disabled} value={options.subjectMode ?? "auto"}
        onChange={(event) => onChange({ ...options, subjectMode: event.currentTarget.value as CourseOptions["subjectMode"] })}>
        <option value="auto">{detectedMode ? "Automatic · " + detectedMode : "Automatic"}</option>
        <option value="english">English learning</option>
        <option value="programming">Programming</option>
        <option value="general">General</option>
      </CourseOption>
      <CourseOption label="Course length" className="course-length-field" icon={Layers3} disabled={disabled} value={options.lessonCount === undefined ? options.size ?? "auto" : "custom"}
          onChange={({ currentTarget: { value } }) => {
            if (value === "custom") onChange({ ...options, lessonCount: 8, lessonCountMode: "approximate" });
            else onChange({ ...options, size: value as CourseOptions["size"], lessonCount: undefined, lessonCountMode: undefined });
          }}>
          {Object.entries(courseSizes).map(([id, size]) => <option key={id} value={id}>
            {size.label}{id === "auto" ? "" : ` · ${size.min}–${size.max} lessons`}
          </option>)}
          <option value="custom">Choose a lesson count</option>
        </CourseOption>
      {options.lessonCount !== undefined && <>
        <CourseOption label="Lesson count" icon={Hash} disabled={disabled} value={options.lessonCount}
            onChange={(event) => onChange({ ...options, lessonCount: Number(event.currentTarget.value) })}>
            {lessonCounts.map((count) => <option key={count} value={count}>{count}</option>)}
          </CourseOption>
        <CourseOption label="Count preference" icon={ScanLine} disabled={disabled} value={options.lessonCountMode ?? "exact"}
            onChange={(event) => onChange({ ...options, lessonCountMode: event.currentTarget.value as CourseOptions["lessonCountMode"] })}>
            <option value="approximate">Approximate</option>
            <option value="exact">Exact</option>
          </CourseOption>
      </>}
    </div>
    <div className="course-preferences">
      <button type="button" className="course-advanced-toggle" aria-expanded={expanded} aria-controls={advancedId}
        onClick={() => setExpanded(!expanded)}>
        <ChevronDown size={15} aria-hidden="true" /> Advanced
        {adjustments > 0 && <small>{adjustments}</small>}
      </button>
      <label className="course-language" title="Teaching language">
        <Languages size={16} aria-hidden="true" />
        <select aria-label="Teaching language" disabled={disabled} value={options.language ?? ""} onChange={event => {
          const value = event.currentTarget.value;
          onChange({ ...options, language: value === "fa" || value === "en" ? value : undefined });
        }}>
          <option value="">Auto · English</option>
          <option value="en">English</option>
          <option value="fa">Persian</option>
        </select>
        <ChevronDown size={13} aria-hidden="true" />
      </label>
      <label className="course-search" title={search ? "Search the web · On" : "Search the web · Off"}>
        <input type="checkbox" role="switch" aria-label="Search the web"
          aria-description="Find extra references. Public links in your request are read separately."
          checked={search} disabled={disabled} onChange={event => onChange({ ...options, research: event.target.checked })} />
        <Globe2 size={17} aria-hidden="true" />
      </label>
    </div>
    <div id={advancedId} className="course-advanced" inert={!expanded}>
      <div className="course-advanced-clip">
        <div className="option-fields course-core-options">
          {children}
          <CourseOption label="Exercise difficulty" icon={Gauge} disabled={disabled} value={options.difficulty ?? "auto"}
              onChange={(event) => onChange({ ...options, difficulty: event.currentTarget.value as CourseOptions["difficulty"] })}>
              <option value="auto">Match my goal</option>
              <option value="gentle">Guided</option>
              <option value="standard">Balanced</option>
              <option value="challenge">Challenging</option>
            </CourseOption>
          <CourseOption label="Explanation depth" icon={SlidersHorizontal} disabled={disabled} value={options.depth ?? "auto"}
              onChange={(event) => onChange({ ...options, depth: event.currentTarget.value as CourseOptions["depth"] })}>
              <option value="auto">Match my goal</option>
              <option value="foundation">First principles</option>
              <option value="core">How it works</option>
              <option value="advanced">Technical</option>
            </CourseOption>
        </div>
      </div>
    </div>
  </div>;
}
