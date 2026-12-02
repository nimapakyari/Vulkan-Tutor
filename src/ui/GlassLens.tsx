import { useEffect, useId, useState, type RefObject } from "react";

// Encode the direction and strength of the rounded rim in the red/green channels.
function displacementMap(width: number, height: number, radius: number) {
  const canvas = document.createElement("canvas");
  const columns = canvas.width = Math.min(width, 360);
  const rows = canvas.height = Math.min(height, 110);
  const context = canvas.getContext("2d");
  if (!context) return "";
  const image = context.createImageData(columns, rows);
  const corner = Math.min(radius, height / 2, width / 2);
  const rim = Math.min(corner * .65, 15);

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = (column + .5) * width / columns - width / 2;
      const y = (row + .5) * height / rows - height / 2;
      const qx = Math.abs(x) - (width / 2 - corner);
      const qy = Math.abs(y) - (height / 2 - corner);
      const dx = Math.max(qx, 0);
      const dy = Math.max(qy, 0);
      const length = Math.hypot(dx, dy);
      const depth = corner - length - Math.min(Math.max(qx, qy), 0);
      const strength = depth > 0 && depth < rim ? Math.sin(Math.PI * depth / rim) ** 1.5 : 0;
      const normalX = length ? dx / length : Number(qx > qy);
      const normalY = length ? dy / length : Number(qy >= qx);
      const offset = (row * columns + column) * 4;
      image.data[offset] = 128 - 114 * strength * normalX * Math.sign(x);
      image.data[offset + 1] = 128 - 114 * strength * normalY * Math.sign(y);
      image.data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export function GlassLens({ target }: { target: RefObject<HTMLFormElement | null> }) {
  const id = `any-lens-${useId().replace(/[^a-z0-9-]/gi, "")}`;
  const [map, setMap] = useState<{ url: string; width: number; height: number } | null>(null);

  useEffect(() => {
    const element = target.current;
    if (!element || !/\bChrom(?:e|ium)\//.test(navigator.userAgent) ||
      !CSS.supports("backdrop-filter", 'url("#glass-filter")')) return;
    const preferences = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)");
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { offsetWidth: width, offsetHeight: height } = element;
        if (preferences.matches || !width || !height) {
          setMap(null);
          return;
        }
        const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 28;
        setMap({ url: displacementMap(width, height, radius), width, height });
      });
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    preferences.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      preferences.removeEventListener("change", update);
    };
  }, [target]);

  useEffect(() => {
    const element = target.current;
    if (!map?.url || !element) return;
    element.style.setProperty("--glass-refraction", `url("#${id}")`);
    return () => { element.style.removeProperty("--glass-refraction"); };
  }, [target, id, map?.url]);

  if (!map?.url) return null;
  return <svg className="glass-definitions" width="0" height="0" focusable="false" aria-hidden="true">
    <defs>
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage href={map.url} x="0" y="0" width={map.width} height={map.height} preserveAspectRatio="none" result="rim" />
        <feDisplacementMap in="SourceGraphic" in2="rim" scale="25" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>;
}
