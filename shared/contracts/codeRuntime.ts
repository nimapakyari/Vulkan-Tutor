import { z } from "zod";

export const containerCodeLanguages = ["rust", "go"] as const;
export const runnableCodeLanguages = ["python", "javascript", "sql", ...containerCodeLanguages] as const;
export type ContainerCodeLanguage = typeof containerCodeLanguages[number];
export type RunnableCodeLanguage = typeof runnableCodeLanguages[number];

export function containerCodeLanguage(name?: string): ContainerCodeLanguage | undefined {
  switch (name?.toLowerCase()) {
    case "rust": case "rs": return "rust";
    case "go": case "golang": return "go";
  }
}

export const maxCodeSourceBytes = 32_000;
export const codeRunRequestSchema = z.strictObject({
  language: z.enum(containerCodeLanguages),
  source: z.string().min(1).max(maxCodeSourceBytes).refine(source =>
    source.trim().length > 0 && new TextEncoder().encode(source).byteLength <= maxCodeSourceBytes),
});

export type CodeRuntimeAvailability = {
  runtimes: Record<ContainerCodeLanguage, { available: boolean; reason?: string }>;
};

export type CodeRunResult = {
  table?: { columns: string[]; rows: string[][] };
  status: "ok" | "compile-error" | "runtime-error" | "timeout" | "output-limit";
  stdout: string;
  stderr: string;
};
