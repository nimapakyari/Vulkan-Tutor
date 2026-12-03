import { clauseScope } from "./clauseScope.mjs";
import { compose } from "./compose.mjs";
import { dialogue } from "./dialogue.mjs";
import { gapLab, matchLab } from "./drills.mjs";
import { focus } from "./focus.mjs";
import { languageLab } from "./languageLab.mjs";
import { listeningSet } from "./listening.mjs";
import { readingEvidence } from "./readingEvidence.mjs";
import { readingHeadings } from "./readingHeadings.mjs";
import { registerScene } from "./register.mjs";
import { tenseTimeline } from "./tenseTimeline.mjs";
import { voiceShift } from "./voiceShift.mjs";
import { word } from "./word.mjs";
import { writing } from "./writing.mjs";

export const languageRecipeRenderers = {
  "clause-scope": clauseScope, compose, dialogue, focus, "gap-lab": gapLab, "language-lab": languageLab,
  "listening-set": listeningSet, "match-lab": matchLab, "reading-evidence": readingEvidence,
  "reading-headings": readingHeadings, "register-shift": registerScene, "tense-timeline": tenseTimeline,
  "voice-shift": voiceShift, word, writing,
};
