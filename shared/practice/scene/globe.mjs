import * as THREE from "three";
import { geoEquirectangular, geoGraticule10, geoPath } from "d3";
import { feature } from "topojson-client";
import world from "world-atlas/land-110m.json" with { type: "json" };

const land = feature(world, world.objects.land);
const radians = Math.PI / 180;

function worldTexture(grid) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const drawing = canvas.getContext("2d");
  const projection = geoEquirectangular().scale(canvas.width / (2 * Math.PI))
    .translate([canvas.width / 2, canvas.height / 2]);
  const path = geoPath(projection, drawing);
  drawing.fillStyle = "#30657b";
  drawing.fillRect(0, 0, canvas.width, canvas.height);
  drawing.beginPath();
  path(land);
  drawing.fillStyle = "#91a982";
  drawing.fill();
  drawing.strokeStyle = "#a9be98";
  drawing.lineWidth = 1.5;
  drawing.stroke();
  if (grid) {
    drawing.beginPath();
    path(geoGraticule10());
    drawing.strokeStyle = "rgba(218,240,240,.3)";
    drawing.lineWidth = 1;
    drawing.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function geographicPosition(latitude, longitude, radius = .514) {
  const north = latitude * radians, east = longitude * radians;
  return [radius * Math.cos(north) * Math.cos(east), radius * Math.sin(north), -radius * Math.cos(north) * Math.sin(east)];
}

export function createGlobe(node, parts) {
  const model = new THREE.Group();
  const earth = new THREE.Mesh(new THREE.SphereGeometry(.5, 96, 56),
    new THREE.MeshStandardMaterial({ map: worldTexture(node.grid), roughness: .88, metalness: 0 }));
  earth.userData.occludesPicking = true;
  earth.castShadow = true;
  model.add(earth);
  for (const point of node.parts ?? []) {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(.021, 16, 12),
      new THREE.MeshStandardMaterial({ color: "#ffd391", emissive: "#a54514", emissiveIntensity: .65 }));
    pin.position.fromArray(geographicPosition(point.latitude, point.longitude));
    pin.userData.node = point.id;
    pin.userData.pickable = true;
    model.add(pin);
    parts.set(point.id, pin);
  }
  return model;
}
