export function sortFrames(algorithm, input) {
  const values = [...input];
  const frames = [{ values: [...values], active: [], fixed: 0, comparisons: 0, moves: 0, event: "start" }];
  let comparisons = 0;
  let moves = 0;
  const frame = (event, active, fixed) => frames.push({ values: [...values], active, fixed, comparisons, moves, event });
  for (let index = 0; index < values.length - 1; index++) {
    if (algorithm === "selection") {
      let best = index;
      for (let right = index + 1; right < values.length; right++) {
        comparisons++;
        frame("compare", [best, right], index);
        if (values[right] < values[best]) best = right;
      }
      if (best !== index) {
        [values[best], values[index]] = [values[index], values[best]];
        moves++;
        frame("swap", [index, best], index);
      }
    } else {
      let right = index + 1;
      while (right > 0) {
        comparisons++;
        frame("compare", [right - 1, right], 0);
        if (values[right - 1] <= values[right]) break;
        [values[right - 1], values[right]] = [values[right], values[right - 1]];
        moves++;
        frame("swap", [right - 1, right], 0);
        right--;
      }
    }
    const complete = index + 1 === values.length - 1;
    frame(complete ? "done" : "prefix", [], complete ? values.length : index + (algorithm === "insertion" ? 2 : 1));
  }
  return frames;
}
