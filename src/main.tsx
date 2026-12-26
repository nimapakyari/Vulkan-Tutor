import { milliseconds } from "../shared/practice/motionDuration";
import { installDisclosureMotion } from "../shared/practice/disclosureMotion";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/manrope";
import "@fontsource-variable/rethink-sans";
import { App } from "./app/App";
import "./styles.css";
import "./glass.css";
import "./ui/study.css";
import "./ui/product.css";
import "./ui/practice.css";
import "./ui/workspace.css";
import { initializeTheme } from "./ui/WorkspaceTheme";

initializeTheme();
installDisclosureMotion(milliseconds);
const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={query}><App /></QueryClientProvider>,
);
