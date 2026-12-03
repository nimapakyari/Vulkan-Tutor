export const sceneAssetCatalog = {
  bedroom: {
    kind: "image",
    alt: "The Bedroom by Vincent van Gogh, with a bed, chairs and open window.",
    credit: "Vincent van Gogh, The Bedroom (1889), Art Institute of Chicago.",
    source: "https://www.artic.edu/artworks/28560/the-bedroom",
  },
  "hinge-assembly": {
    kind: "model",
    alt: "A simplified hinge with a base, a moving leaf and a pivot pin.",
    credit: "Original Vulkan schematic model.",
    parts: ["Base", "Leaf", "Pivot"],
  },
  "breadboard-18": {
    kind: "model",
    alt: "An 18-column solderless board with five-hole terminal strips, a center gap and four continuous power rails.",
    credit: "Original Vulkan board mesh. Solderless board layout reference: SparkFun.",
    source: "https://learn.sparkfun.com/tutorials/how-to-use-a-breadboard/",
    parts: ["Base", "Face", "Contacts"],
  },
} as const;

export function getSceneAsset(id: string) {
  return Object.hasOwn(sceneAssetCatalog, id) ?
    sceneAssetCatalog[id as keyof typeof sceneAssetCatalog] : undefined;
}
