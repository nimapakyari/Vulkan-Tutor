import { Fragment } from "react";
import { groupBidi, readingDirection, textRuns, type ReadingDirection } from "./bidi";

export function BidiText({ text, direction = readingDirection(text) }: { text: string; direction?: ReadingDirection }) {
  return groupBidi(textRuns(text), direction).map(({ direction, runs }, index) => {
    const content = runs.map((run) => run.text).join("");
    return direction
      ? <bdi dir={direction} key={index}>{content}</bdi>
      : <Fragment key={index}>{content}</Fragment>;
  });
}
