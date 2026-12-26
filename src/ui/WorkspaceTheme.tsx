import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { workspaceStorage } from "../app/workspaceStorage";

const key = "vulkan.theme";
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
};
export const darkMode = () => document.documentElement.hasAttribute("data-dark");
export const useDarkMode = () => useSyncExternalStore(subscribe, darkMode, () => false);

function applyTheme(dark: boolean) {
  document.documentElement.toggleAttribute("data-dark", dark);
  const color = getComputedStyle(document.documentElement).getPropertyValue("--dashboard-surface").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  listeners.forEach(notify => notify());
}

export function initializeTheme() {
  let dark = false;
  try { dark = workspaceStorage.getItem(key) === "dark"; } catch { /* Storage can be disabled. */ }
  applyTheme(dark);
}

export function ThemeButton() {
  const dark = useDarkMode();
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const Icon = dark ? Sun : Moon;
  function toggle() {
    applyTheme(!dark);
    try { workspaceStorage.setItem(key, dark ? "light" : "dark"); } catch { /* Keep the session preference. */ }
  }
  return <button className="icon-button workspace-theme glass-surface" data-control="glass" data-glass
    type="button" title={label} aria-label={label} onClick={toggle}>
    <Icon size={18} aria-hidden="true" />
  </button>;
}
