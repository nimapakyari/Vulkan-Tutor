// Serialized into fixed-answer activities. Diagnose only what the supplied
// spellings establish. A different free response needs a human or tutor.
export function recallFeedback(answer, alternatives, lang) {
  if (!answer || alternatives.includes(answer)) return "";
  const fa = lang === "fa";
  const marks = text => text.normalize("NFD").replace(/\p{M}/gu, "");
  const spaced = text => text.replace(/[-\s'’]/gu, "");
  const order = text => text.split(" ").sort().join(" ");
  if (alternatives.some(value => marks(answer) === marks(value))) {
    return fa ? "علامت‌های روی حروف را بررسی کن." : "Check the marks on the letters.";
  }
  if (alternatives.some(value => spaced(answer) === spaced(value))) {
    return fa ? "فاصله، خط تیره یا آپاستروف را بررسی کن." : "Check the spaces, hyphens or apostrophes.";
  }
  if (answer.includes(" ") && alternatives.some(value => order(answer) === order(value))) {
    return fa ? "واژه‌ها درست‌اند. ترتیبشان را عوض کن." : "You have the words. Check their order.";
  }
  if (alternatives.some(value => value.startsWith(answer + " "))) {
    return fa ? "شروع عبارت درست است. ادامه‌اش را بنویس." : "That beginning fits. Finish the phrase.";
  }
  if (alternatives.some(value => value.endsWith(" " + answer))) {
    return fa ? "پایان عبارت درست است. قبلش چه می‌آید؟" : "That ending fits. What comes before it?";
  }
  return "";
}
