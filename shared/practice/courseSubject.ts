import { courseSubjects, type CourseSubject } from "../contracts/course.ts";

const topics: [CourseSubject, RegExp][] = [
  ["humanities", /\b(?:history|philosophy|sociology|political science|literature|ethics|economics|historical sources?)\b/iu],
  ["ai", /\b(?:ai|llms?|machine learning|deep learning|neural networks?|artificial intelligence|transformers?|chatgpt)\b/iu],
  ["language", /\b(?:ielts|toefl|english|spanish|french|turkish|german|arabic|japanese|grammar|vocabulary|travel words|travel phrases|polite requests|language learning)\b/iu],
  ["music", /\b(?:music|guitar|piano|violin|harmony|chords?|fretboard|sight[- ]reading|solfège|drums|rhythm)\b/iu],
  ["astronomy", /\b(?:astronom\w*|cosmolog\w*|solar system|exoplanet\w*|galax\w*|black holes?|planet\w*|orbit(?:al)?|kepler)\b/iu],
  ["arts", /\b(?:ui|ux|hci|interaction design|graphic design|human.computer interaction|usability|typography|colou?r systems?|colou?r contrast|contrast\b.{0,30}\bcolou?r)\b/iu],
  ["engineering", /\b(?:engineer\w*|electronic\w*|circuits?|arduino|robotics|microcontroller\w*|signal processing|transistor\w*)\b/iu],
  ["computing", /\b(?:comput\w*|coding|program(?:s|ming|matic)?|debug(?:s|ged|ging|ger)?|apis?|code|algorithms?|python|javascript|typescript|html|css|sql|rust|system design|data structures?|binary search|operating systems?|web development)\b/iu],
  ["mathematics", /\b(?:math\w*|calcul\w*|algebra|geometry|statistics|probability|trigonometry|linear equations?|integration|logarithms?)\b/iu],
  ["physics", /\b(?:physic\w*|quantum|optics|mechanics|thermodynamics|relativity|gravity|refraction|magnet\w*|waves)\b/iu],
  ["arts", /\b(?:art|arts|paint\w*|drawing|illustrat\w*|design|colou?r theory|photograph\w*|sculpt\w*|typography|animation)\b/iu],
];

export function inferCourseSubject(title: string, goal = "", explicit?: CourseSubject | null): CourseSubject | undefined {
  if (explicit && courseSubjects.includes(explicit)) return explicit;
  const name = title.normalize("NFKC");
  const description = goal.normalize("NFKC");
  return topics.find(([, pattern]) => pattern.test(name))?.[0]
    ?? topics.find(([, pattern]) => pattern.test(description))?.[0];
}
