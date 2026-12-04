import { z } from "zod";

export const languageTagSchema = z.string().trim().min(2).max(35).refine(value => {
  try { return Intl.getCanonicalLocales(value).length === 1; }
  catch { return false; }
}, "Use a valid language tag such as en or es-MX.");
