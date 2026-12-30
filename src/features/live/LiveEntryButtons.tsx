import { ArrowUpRight, AudioLines, History, Archive, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Dialog } from "../../ui/Dialog";
import { workspaceStorage } from "../../app/workspaceStorage";
import { json, post } from "../../app/apiClient";
import type { LiveEntry, LiveSummary } from "../../../shared/contracts/live";
import "./entry.css";

export function LiveEntryButtons({onOpen}: {onOpen:(entry: LiveEntry)=>void}) {
  const [history,setHistory] = useState(false);
  const {data,error,refetch} = useQuery({
    queryKey:["live-sessions"],queryFn:({signal})=>json<LiveSummary[]>("/api/live/sessions",{signal}),retry:false,
  });
  const [ended,setEnded] = useState(()=>Number(workspaceStorage.getItem("live/ended-through") || 0));
  const [target,setTarget] = useState<LiveSummary>();
  const [pending,setPending] = useState(false);
  const [problem,setProblem] = useState("");
  const recent=data?.[0] && data[0].updated>ended ? data[0] : undefined;
  function finish(item:LiveSummary) {
    workspaceStorage.setItem("live/ended-through",String(item.updated));
    setEnded(item.updated);
  }
  async function remove(item:LiveSummary) {
    setPending(true);
    try {
      await json("/api/live/sessions/"+item.id,{...post({revision:item.revision}),method:"DELETE"});
      if (recent?.id===item.id) finish(item);
      const key="vulkan/live-draft/"+item.id;
      workspaceStorage.removeItem(key);
      workspaceStorage.removeItem(key+"/previous");
      const result=await refetch();
      if (!result.data?.length) setHistory(false);
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : "Could not delete the session.");
      await refetch();
    } finally { setPending(false); setTarget(undefined); }
  }
  return <>
    <button type="button" className="primary-button" aria-haspopup="dialog" onClick={()=>onOpen({})}>
      <AudioLines size={18}/>Live session
    </button>
    {!!data?.length && <div className="session-resume">
      {recent && <>
        <button type="button" onClick={()=>onOpen({id:recent.id,courseId:recent.courseId,lessonId:recent.lessonId})} title={recent.goal}>
          <span>Resume · {recent.title || recent.goal}</span><ArrowUpRight size={17}/>
          {recent.next && <small>{recent.next}</small>}
        </button>
        <button type="button" className="icon-button" onClick={()=>finish(recent)} title="End and save in history" aria-label="End and save in history"><Archive size={17}/></button>
      </>}
      <button type="button" className="icon-button" onClick={()=>setHistory(true)} title="All sessions" aria-label="All sessions"><History size={18}/>{!recent && <span>Saved sessions</span>}</button>
    </div>}
    {error && <button type="button" className="secondary-button" onClick={()=>void refetch()}>Reload sessions</button>}
    {history && <Dialog open title="Live sessions" onClose={()=>{if(!pending){setTarget(undefined);setProblem("");setHistory(false);}}}>
      {problem && <p role="alert">{problem}</p>}
      <div className="session-log">{data?.map(item=>{
        const title=item.title || item.goal;
        return <div key={item.id} className="session-row">
          {target?.id===item.id ? <>
            <span>Delete “{title}” and its notes?{item.courseId && " The course will stay."}</span>
            <button disabled={pending} onClick={()=>setTarget(undefined)}>Cancel</button>
            <button disabled={pending} onClick={()=>void remove(item)}>Delete</button>
          </> : <>
            <button disabled={pending} onClick={()=>{setHistory(false);onOpen({id:item.id,courseId:item.courseId,lessonId:item.lessonId});}}>
              <strong>{title}</strong>{item.title && <span>{item.goal}</span>}
              <time>{new Date(item.updated).toLocaleDateString("en",{ month:"short",day:"numeric"})}</time>
            </button>
            <button disabled={pending} aria-label={"Delete session: "+title} title="Delete session" onClick={()=>{setProblem("");setTarget(item);}}><Trash2 size={17}/></button>
          </>}
        </div>;
      })}</div>
    </Dialog>}
  </>;
}
