// Runs inside the practice frame, including for previously saved diagrams.
export function fitDiagram() {
  async function fit() {
    const svg = document.querySelector<SVGSVGElement>('.recipe[data-scene-kind="diagram"] svg.scene-svg');
    if (!svg) return;
    await document.fonts.ready;
    const frames = Array.from(svg.querySelectorAll<SVGGElement>('[id^="diagram-frame-"]'));
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const frame of frames) {
      const hidden = frame.hasAttribute("hidden");
      frame.removeAttribute("hidden");
      const circles = Array.from(frame.querySelectorAll<SVGCircleElement>("circle.scene-shape"));
      for (const circle of circles) {
        const label = circle.parentElement?.querySelector("text");
        if (!label) continue;
        const cx = circle.cx.baseVal.value, cy = circle.cy.baseVal.value;
        const nearest = Math.min(...circles.filter(other => other !== circle).map(other =>
          Math.hypot(other.cx.baseVal.value-cx, other.cy.baseVal.value-cy)));
        const original = circle.r.baseVal.value;
        const width = label.getComputedTextLength();
        const radius = Math.max(original, Math.min(width/2+7, nearest/2-8));
        circle.setAttribute("r", String(radius));
        if (width > radius*2-10) {
          label.setAttribute("textLength", String(Math.max(8, radius*2-10)));
          label.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
      }
      for (const shaft of frame.querySelectorAll<SVGPathElement>("path.scene-path")) {
        const head = shaft.nextElementSibling;
        if (!head?.matches("path.scene-fill")) continue;
        const length = shaft.getTotalLength();
        if (!length) continue;
        const start = shaft.getPointAtLength(0), end = shaft.getPointAtLength(length);
        const dx = (end.x-start.x)/length, dy = (end.y-start.y)/length;
        for (const circle of circles) {
          const cx = circle.cx.baseVal.value, cy = circle.cy.baseVal.value, radius = circle.r.baseVal.value+3;
          // Only trim endpoints inside nodes. Crossings in the middle retain their original meaning.
          for (const [point, sign] of [[start, 1], [end, -1]] as const) {
            const x = point.x-cx, y = point.y-cy;
            if (Math.hypot(x,y) >= radius) continue;
            const projection = sign*(x*dx+y*dy);
            const distance = Math.sqrt(projection**2 + radius**2 - x*x - y*y)-projection;
            point.x += sign*distance*dx;
            point.y += sign*distance*dy;
          }
        }
        shaft.setAttribute("d", "M"+start.x+" "+start.y+"L"+end.x+" "+end.y);
        head.setAttribute("transform", "translate("+end.x+" "+end.y+") rotate("+Math.atan2(dy,dx)*180/Math.PI+")");
      }
      const box = frame.getBBox();
      if (box.width && box.height) {
        left = Math.min(left, box.x); top = Math.min(top, box.y);
        right = Math.max(right, box.x+box.width); bottom = Math.max(bottom, box.y+box.height);
      }
      if (hidden) frame.setAttribute("hidden", "");
    }
    if (!Number.isFinite(left)) return;
    const width = right-left+24, height = bottom-top+24;
    svg.setAttribute("viewBox", [left-12,top-12,width,height].join(" "));
    svg.setAttribute("preserveAspectRatio", "xMinYMid meet");
    svg.closest<HTMLElement>(".recipe")?.style.setProperty("--practice-diagram-width", Math.ceil(width * 1.35) + "px");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fit, {once:true});
  else void fit();
}
