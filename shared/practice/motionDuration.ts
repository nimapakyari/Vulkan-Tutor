// Production CSS may serialize 200ms as .2s. Web Animations always takes ms.
export function milliseconds(value: string, fallback: number) {
  const time = value.trim();
  const amount = Number.parseFloat(time);
  if (!Number.isFinite(amount) || amount < 0) return fallback;
  return time.endsWith("s") && !time.endsWith("ms") ? amount * 1000 : amount;
}
