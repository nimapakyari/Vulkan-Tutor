import { useId, useRef } from "react";
import { AudioLines, Music2, Volume2, VolumeX } from "lucide-react";

type Props = {
  music:boolean;
  teacher:boolean;
  canSpeak:boolean;
  toggleMusic:()=>void;
  toggleTeacher:()=>void;
};

export function CourseAudio({music,teacher,canSpeak,toggleMusic,toggleTeacher}: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const audible = music || (teacher && canSpeak);
  return <>
    <button type="button" className="icon-button glass-surface" title="Audio" aria-label="Audio"
      data-control="glass" data-glass popoverTarget={id} onClick={event=>{
        const rect=event.currentTarget.getBoundingClientRect();
        panel.current?.style.setProperty("--anchor-bottom",rect.bottom+8+"px");
        panel.current?.style.setProperty("--anchor-right",innerWidth-rect.right+"px");
      }}>
      {audible ? <Volume2 size={19}/> : <VolumeX size={19}/>}
    </button>
    <div ref={panel} id={id} popover="auto" role="dialog" aria-label="Audio" className="reading-settings course-audio">
      {canSpeak && <button type="button" role="switch" aria-checked={teacher} onClick={toggleTeacher}>
        <AudioLines size={17}/>Teacher<span/>
      </button>}
      <button type="button" role="switch" aria-checked={music} onClick={toggleMusic}>
        <Music2 size={17}/>Music &amp; effects<span/>
      </button>
    </div>
  </>;
}
