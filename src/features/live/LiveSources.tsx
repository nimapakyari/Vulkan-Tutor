import type { LiveSource } from "../../../shared/contracts/live";

export function LiveSources({ items,courseId }: {items?:LiveSource[];courseId?:string}) {
  if (!items?.length) return null;
  return <details className="live-sources">
    <summary>Sources sent to Vulkan · {items.length}</summary>
    {items.map(({url,title,excerpt,sourceId,page,part},index)=>{
      const href = sourceId && courseId ?
        "/api/course/"+encodeURIComponent(courseId)+"/sources/"+encodeURIComponent(sourceId)+
          "?page="+(page ?? 1)+"&part="+(part ?? 1) :
        url?.startsWith("https://") ? url : undefined;
      const label = title + (page ? " · p. "+page : "");
      return <section key={index}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer">{label}</a> : <strong>{label}</strong>}
        <p dir="auto">{excerpt}</p>
      </section>;
    })}
  </details>;
}
