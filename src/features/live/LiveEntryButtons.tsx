import { ArrowUpRight, AudioLines, History } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Dialog } from "../../ui/Dialog";
import { json } from "../../app/apiClient";
import type { LiveEntry, LiveSummary } from "../../../shared/contracts/live";
import "./entry.css";

export function LiveEntryButtons({onOpen}: {onOpen:(entry: LiveEntry)=>void}) {
  const [history,setHistory] = useState(false);
  const {data,error,refetch} = useQuery({
    queryKey:["live-sessions"],queryFn:({signal})=>json<LiveSummary[]>("/api/live/sessions",{signal}),retry:false,
  });
  const recent=data?.[0];
  return <>
    <button type="button" className="primary-button" aria-haspopup="dialog" onClick={()=>onOpen({})}>
      <AudioLines size={18}/>Live session
    </button>
    {recent && <div className="session-resume">
      <button type="button" onClick={()=>onOpen({id:recent.id,courseId:recent.courseId,lessonId:recent.lessonId})} title={recent.goal}>
        <span>Resume · {recent.title || recent.goal}</span><ArrowUpRight size={17}/>
        <small>{recent.next}</small>
      </button>
      {data.length>1 && <button type="button" className="icon-button" onClick={()=>setHistory(true)} title="All sessions" aria-label="All sessions"><History size={18}/></button>}
    </div>}
    {error && <button type="button" className="secondary-button" onClick={()=>void refetch()}>Reload sessions</button>}
    {history && <Dialog open title="Live sessions" onClose={()=>setHistory(false)}>
      <div className="session-log">{data?.map(item=><button key={item.id} onClick={()=>{setHistory(false);onOpen({id:item.id,courseId:item.courseId,lessonId:item.lessonId});}}>
        <strong>{item.title || item.goal}</strong>{item.title && <span>{item.goal}</span>}{item.next && <span>{item.next}</span>}
        <time>{new Date(item.updated).toLocaleDateString("en",{ month:"short",day:"numeric"})}</time>
      </button>)}</div>
    </Dialog>}
  </>;
}
