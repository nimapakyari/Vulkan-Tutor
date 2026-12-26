import { Component, lazy, Suspense, useMemo, type ReactNode } from "react";

import { useDarkMode } from "./WorkspaceTheme";

const GemSmoke = lazy(() => import("@paper-design/shaders-react").then(({ GemSmoke }) => ({ default: GemSmoke })));

class ShaderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export function BrandGlass({ phase }: { phase: "still" | "idle" | "engaged" | "working" }) {
  const dark = useDarkMode();
  const themeValues = useMemo(() => {
    const theme = getComputedStyle(document.documentElement);
    const color = (name: string) => theme.getPropertyValue("--" + name).trim();
    return { colors: ["brand-glass-slate", "brand-glass-pearl", "brand-glass-sand", "brand-glass-ivory", "lesson-surface"].map(color),
      inner: color("brand-inner-glow"), back: color("brand-transparent"),
      speeds: { still: 0, idle: Number(color("brand-speed-idle")), engaged: Number(color("brand-speed-engaged")), working: Number(color("brand-speed-working")) } };
  }, [dark]);
  return <ShaderBoundary><Suspense fallback={null}>
    <GemSmoke className="brand-glass-canvas" width="100%" height="100%" shape="metaballs" colors={themeValues.colors}
      colorBack={themeValues.back} colorInner={themeValues.inner} speed={themeValues.speeds[phase]} frame={64} size={.82} scale={.98}
      innerGlow={.88} outerGlow={.84} innerDistortion={.96} outerDistortion={.88} angle={-29}
      maxPixelCount={530000} minPixelRatio={1} />
  </Suspense></ShaderBoundary>;
}
