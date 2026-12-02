import bedroomImage from "./assets/the-bedroom.jpg";

export const bedroom = Object.freeze({
  src: bedroomImage,
  alt: "A painted bedroom with a wooden bed, two chairs and blue walls.",
  credit: "Vincent van Gogh, The Bedroom (1889). Art Institute of Chicago, Helen Birch Bartlett Memorial Collection.",
});

export async function colorSampler(image: HTMLImageElement) {
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Color sampling is unavailable in this browser.");
  context.drawImage(image, 0, 0);

  return (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Choose a point on the painting.");
    const column = Math.round(Math.max(0, Math.min(1, x)) * (canvas.width - 1));
    const row = Math.round(Math.max(0, Math.min(1, y)) * (canvas.height - 1));
    const [red, green, blue] = context.getImageData(column, row, 1, 1).data;
    return "#" + [red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("");
  };
}
