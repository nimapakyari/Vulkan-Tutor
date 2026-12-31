import { useEffect, useRef } from "react";

export function OrbitalScene({ chapter }: { chapter: number }) {
  const viewport = useRef<HTMLDivElement>(null);
  const currentChapter = useRef(chapter);
  const scene = useRef<ReturnType<typeof import("./orbitalRenderer.mjs").mountOrbit>>(undefined);
  useEffect(() => {
    currentChapter.current=chapter;
    scene.current?.selectChapter(chapter);
  },[chapter]);
  useEffect(() => {
    let disposed = false;
    void import("./orbitalRenderer.mjs").then(({ mountOrbit }) => {
      if (!disposed && viewport.current) scene.current = mountOrbit(viewport.current, currentChapter.current);
    }).catch(() => { /* The illustrated backdrop is available without WebGL. */ });
    return () => { disposed = true; scene.current?.dispose(); scene.current=undefined; };
  }, []);
  return <div className="course-orbit-scene" ref={viewport} aria-hidden="true"><i /></div>;
}
