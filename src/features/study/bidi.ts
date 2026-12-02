export type ReadingDirection = "rtl" | "ltr";
export type RunDirection = ReadingDirection | "neutral";

const rtlScript = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u;
const letter = /\p{Letter}/u;
const digit = /\p{Decimal_Number}/u;
const mark = /[\p{Mark}\u200c\u200d]/u;

export function readingDirection(text: string, fallback: ReadingDirection = "ltr"): ReadingDirection {
  let rtl = 0;
  let ltr = 0;
  let first: ReadingDirection | undefined;
  let previous: ReadingDirection | undefined;
  for (const char of text) {
    if (mark.test(char)) continue;
    if (!letter.test(char)) {
      previous = undefined;
      continue;
    }
    const direction = rtlScript.test(char) ? "rtl" : "ltr";
    first ??= direction;
    if (direction !== previous) {
      if (direction === "rtl") rtl++;
      else ltr++;
    }
    previous = direction;
  }
  if (!rtl && !ltr) return fallback;
  // A product name can lead a sentence without setting the direction of the sentence.
  return rtl > 0 && (rtl >= ltr || (first === "rtl" && rtl * 1.5 >= ltr)) ? "rtl" : "ltr";
}

export function textRuns(text: string): { direction: RunDirection; text: string }[] {
  const runs: { direction: RunDirection; text: string }[] = [];
  for (const char of text) {
    const last = runs.at(-1);
    const direction = letter.test(char) ? (rtlScript.test(char) ? "rtl" : "ltr")
      : digit.test(char) ? "ltr" : mark.test(char) ? last?.direction ?? "neutral" : "neutral";
    if (last?.direction === direction) last.text += char;
    else runs.push({ direction, text: char });
  }
  return runs;
}

type Run<T> = { direction: RunDirection; text: string; node?: T };
const joiner = /^[\t\r\n \u00a0\u202f.,:;=+/#_'’%&@()[\]{}<>\\→←↔−‑–—-]*$/u;
const delimiters = new Map([["(", ")"], ["[", "]"], ["{", "}"], ["«", "»"], ["“", "”"], ['"', '"']]);

export function groupBidi<T>(runs: Run<T>[], base: ReadingDirection) {
  const foreign = base === "rtl" ? "ltr" : "rtl";
  const output: { direction?: ReadingDirection; runs: Run<T>[] }[] = [];
  for (let index = 0; index < runs.length; index++) {
    const run = runs[index];
    if (!run.node && !run.text) continue;
    if (run.direction !== foreign) {
      const last = output.at(-1);
      if (last && !last.direction) last.runs.push(run);
      else output.push({ runs: [run] });
      continue;
    }

    const group = [run];
    while (runs[index + 1]?.direction === foreign ||
      (runs[index + 1]?.direction === "neutral" && !runs[index + 1].node &&
        joiner.test(runs[index + 1].text) && runs[index + 2]?.direction === foreign)) {
      group.push(runs[++index]);
    }
    const previous = output.at(-1)?.runs.at(-1);
    const next = runs[index + 1];
    if (previous?.direction === "neutral" && !previous.node && foreign === "ltr" && /^\p{Decimal_Number}/u.test(run.text)) {
      const sign = previous.text.match(/[-+−]$/u)?.[0];
      if (sign) {
        previous.text = previous.text.slice(0, -sign.length);
        group.unshift({ direction: "neutral", text: sign });
      }
    }
    if (next?.direction === "neutral" && !next.node) {
      const suffix = foreign === "ltr" ? next.text.match(/^(?:\+\+|[#%°])+/u)?.[0] : undefined;
      if (suffix) {
        group.push({ direction: "neutral", text: suffix });
        next.text = next.text.slice(suffix.length);
      }
      const opener = previous?.direction === "neutral" && !previous.node ? previous.text.at(-1) : undefined;
      const closer = opener ? delimiters.get(opener) : undefined;
      const punctuation = next.text.match(/^[.!?…]*/u)![0];
      const closing = closer && next.text.slice(punctuation.length).startsWith(closer) ? punctuation + closer : "";
      if (opener && closing && previous) {
        previous.text = previous.text.slice(0, -1);
        group.unshift({ direction: "neutral", text: opener });
        group.push({ direction: "neutral", text: closing });
        next.text = next.text.slice(closing.length);
      } else {
        // Keep closing delimiters with a phrase like "Rust (WebAssembly)".
        const phrase = group.map((part) => part.text).join("");
        for (const [open, close] of delimiters) {
          if (open !== close && next.text.startsWith(close) &&
              phrase.split(open).length > phrase.split(close).length) {
            group.push({ direction: "neutral", text: close });
            next.text = next.text.slice(1);
            break;
          }
        }
      }
    }
    output.push({ direction: foreign, runs: group });
  }
  return output;
}
