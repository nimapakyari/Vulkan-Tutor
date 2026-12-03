import type { ComponentProps } from "react";
import { ChevronDown, Gauge, Globe2, Layers3, type LucideIcon } from "lucide-react";
import { courseSizes, type CourseOptions } from "../../../shared/contracts/course";

function OptionSelect({ icon: Icon, ...props }: ComponentProps<"select"> & { icon: LucideIcon }) {
  return <span className="option-select">
    <select {...props} />
    <Icon size={17} className="select-leading" aria-hidden="true" />
    <ChevronDown size={15} className="select-chevron" aria-hidden="true" />
  </span>;
}

export function CourseOptionsPanel({ options, onChange, disabled = false }: {
  options: CourseOptions; onChange: (next: CourseOptions) => void; disabled?: boolean;
}) {
  return <div className="course-options">
    <div className="option-fields course-core-options">
      <label>Course length
        <OptionSelect icon={Layers3} disabled={disabled} value={options.size ?? "auto"} onChange={(event) => onChange({ ...options, size: event.target.value as CourseOptions["size"] })}>
          {Object.entries(courseSizes).map(([id, size]) => <option key={id} value={id}>
            {size.label}{id === "auto" ? "" : ` · ${size.min}–${size.max} lessons`}
          </option>)}
        </OptionSelect>
      </label>
      <label>Starting level
        <OptionSelect icon={Gauge} disabled={disabled} value={options.depth ?? "auto"} onChange={(event) => onChange({ ...options, depth: event.target.value as CourseOptions["depth"] })}>
          <option value="auto">Match my goal</option>
          <option value="foundation">Start with the basics</option>
          <option value="advanced">Go into technical depth</option>
        </OptionSelect>
      </label>
    </div>
    <label className="course-research-option">
      <Globe2 size={19} aria-hidden="true" /><span>Search the web</span>
      <input className="settings-switch" type="checkbox" role="switch" aria-description="Find extra references. Public links in your request are read separately."
        checked={options.research !== false} disabled={disabled}
        onChange={(event) => onChange({ ...options, research: event.target.checked })} />
    </label>
  </div>;
}
