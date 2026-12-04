import type { Activity } from "../../../src/types";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";

export function canvasGallery(language: TeachingLanguage): Activity[];
export function computingGallery(language: TeachingLanguage): Activity[];
export function labGallery(language: TeachingLanguage): Activity[];
export function arrayGallery(language: TeachingLanguage): { title: string; activities: Activity[] }[];
