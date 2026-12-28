type Row = { start: number; end: number };
type Target = "highest" | "lowest" | "rise" | "fall" | "steady";

// Use the same precision as the visible data. An invalid or tied question
// must go back to the author rather than silently choosing the first row.
export function trendWinner(rows: Row[], target: Target) {
  const scores = rows.map(({ start, end }) => {
    const change = Math.round(end * 100) - Math.round(start * 100);
    switch (target) {
      case "highest": return end;
      case "lowest": return -end;
      case "rise": return change;
      case "fall": return -change;
      case "steady": return -Math.abs(change);
    }
  });
  const best = Math.max(...scores);
  if ((target === "rise" || target === "fall") && best <= 0) return -1;
  return scores.indexOf(best) === scores.lastIndexOf(best) ? scores.indexOf(best) : -1;
}

export function trendQuestion(target: Target, periods: string[], lang: string) {
  const end = periods[1];
  return (lang === "fa" ? {
    highest: "در " + end + " کدام بیشترین مقدار را داشت؟", lowest: "در " + end + " کدام کمترین مقدار را داشت؟",
    rise: "کدام بیشترین افزایش عددی را داشت؟", fall: "کدام بیشترین کاهش عددی را داشت؟", steady: "کدام کمترین تغییر را داشت؟",
  } : {
    highest: "Which was highest in " + end + "?", lowest: "Which was lowest in " + end + "?",
    rise: "Which increased by the most units?", fall: "Which fell by the most units?", steady: "Which changed the least?",
  })[target];
}
