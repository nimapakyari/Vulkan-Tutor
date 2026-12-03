import { writeFile } from "node:fs/promises";
import { BoxGeometry } from "three";
import { breadboardColumns, breadboardRows, breadboardSocket, breadboardTop } from "../shared/contracts/breadboard.ts";

const width = 5.52;
const depth = 3.64;
const radius = .055;
const surfaces = [
  { name: "Base", color: [.55, .54, .49, 1], boxes: [[-width / 2, width / 2, -.15, -.055, -depth / 2, depth / 2]] },
  { name: "Face", color: [.95, .90, .78, 1], boxes: [] },
  { name: "Contacts", color: [.095, .09, .07, 1], boxes: [] },
];

const face = surfaces[1].boxes;
const contacts = surfaces[2].boxes;
const faceBand = (low, high) => {
  if (high > low) face.push([-width / 2, width / 2, -.055, breadboardTop, low, high]);
};

let lastZ = -depth / 2;
for (const [row, z] of breadboardRows) {
  if (row === "f") {
    faceBand(lastZ, -.11);
    surfaces[0].boxes.push([-width / 2, width / 2, -.055, .029, -.11, .11]);
    lastZ = .11;
  }
  faceBand(lastZ, z - radius);
  let lastX = -width / 2;
  for (let column = 1; column <= breadboardColumns; column++) {
    const [x] = breadboardSocket(row + column).position;
    face.push([lastX, x - radius, -.055, breadboardTop, z - radius, z + radius]);
    contacts.push([x - radius, x + radius, -.055, .015, z - radius, z + radius]);
    lastX = x + radius;
  }
  face.push([lastX, width / 2, -.055, breadboardTop, z - radius, z + radius]);
  lastZ = z + radius;
}
faceBand(lastZ, depth / 2);

const binary = [];
const bufferViews = [];
const accessors = [];
let byteLength = 0;
const addAttribute = values => {
  const floats = Float32Array.from(values);
  const bytes = Buffer.from(floats.buffer);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  floats.forEach((value, index) => {
    const axis = index % 3;
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  });
  binary.push(bytes);
  bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target: 34962 });
  byteLength += bytes.length;
  accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: floats.length / 3, type: "VEC3", min, max });
  return accessors.length - 1;
};

const meshes = surfaces.map(({ boxes }, material) => {
  const positions = [], normals = [];
  for (const [x0, x1, y0, y1, z0, z1] of boxes) {
    const box = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const geometry = box.toNonIndexed().translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    positions.push(...geometry.attributes.position.array);
    normals.push(...geometry.attributes.normal.array);
    box.dispose();
    geometry.dispose();
  }
  return { primitives: [{ attributes: { POSITION: addAttribute(positions), NORMAL: addAttribute(normals) }, material }] };
});

const document = {
  asset: { version: "2.0", generator: "Vulkan original breadboard mesh" }, scene: 0,
  scenes: [{ nodes: [0, 1, 2] }], nodes: surfaces.map(({ name }, mesh) => ({ name, mesh })), meshes,
  materials: surfaces.map(({ color }) => ({ pbrMetallicRoughness: { baseColorFactor: color, metallicFactor: .03, roughnessFactor: .68 } })),
  buffers: [{ byteLength }], bufferViews, accessors,
};
const json = Buffer.from(JSON.stringify(document));
const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, " ")]);
const header = Buffer.alloc(20);
header.write("glTF");
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + padded.length + byteLength, 8);
header.writeUInt32LE(padded.length, 12);
header.write("JSON", 16);
const chunk = Buffer.alloc(8);
chunk.writeUInt32LE(byteLength);
chunk.write("BIN\0", 4);
await writeFile(new URL("../shared/practice/assets/breadboard-18.glb", import.meta.url), Buffer.concat([header, padded, chunk, ...binary]));
