import { offlinePreview } from "./offlinePreview";

const temporary = new Map<string, string>();

export const workspaceStorage = {
  keys: () => offlinePreview ? [...temporary.keys()] : Object.keys(window.localStorage),
  getItem: (key: string) => offlinePreview ? temporary.get(key) ?? null : window.localStorage.getItem(key),
  setItem: (key: string, value: string) => {
    if (offlinePreview) temporary.set(key, value);
    else window.localStorage.setItem(key, value);
  },
  removeItem: (key: string) => {
    if (offlinePreview) temporary.delete(key);
    else window.localStorage.removeItem(key);
  },
};
