import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/manrope";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "@fontsource-variable/rethink-sans";
import { App } from "./app/App";
import "./styles.css";
import "./glass.css";
import "./ui/study.css";
import "./ui/product.css";
import "./ui/workspace.css";

const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={query}><App /></QueryClientProvider>,
);
