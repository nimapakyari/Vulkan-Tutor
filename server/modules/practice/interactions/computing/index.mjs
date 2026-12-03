import { algorithmSort, bufferTrace } from "./dataStructures.mjs";
import { eventLab } from "./events.mjs";
import { binarySearch, classifier } from "./algorithms.mjs";
import { codeTrace } from "./codeTrace.mjs";

export const computingRecipeRenderers = {
  "algorithm-sort": algorithmSort, "binary-search": binarySearch, "buffer-trace": bufferTrace, classifier,
  "code-trace": codeTrace, "event-lab": eventLab,
};
