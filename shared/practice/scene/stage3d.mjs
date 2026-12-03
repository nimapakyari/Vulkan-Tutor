import * as THREE from "three";

const yUp = new THREE.Vector3(0, 1, 0);
const directions = {
  "three-quarter": [1.05, .69, 1.25], front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, .0001],
};

export function viewDirection(view = "three-quarter") {
  return new THREE.Vector3(...directions[view]).normalize();
}

export function visibleBounds(world) {
  const box = new THREE.Box3();
  const transformed = new THREE.Box3();
  world.traverseVisible(object => {
    if (!object.geometry || object.userData.anchor) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.every(material => material?.visible === false || material?.opacity === 0)) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    if (object.geometry.boundingBox && !object.geometry.boundingBox.isEmpty()) {
      box.union(transformed.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld));
    }
  });
  return box;
}

export function frameDistance(box, center, back, fov, aspect) {
  const right = new THREE.Vector3().crossVectors(yUp, back).normalize();
  if (!right.lengthSq()) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(back, right);
  const vertical = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * .81;
  const horizontal = vertical * aspect;
  const point = new THREE.Vector3();
  let distance = .04;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    point.set(x, y, z).sub(center);
    distance = Math.max(distance, point.dot(back) + Math.abs(point.dot(right)) / horizontal,
      point.dot(back) + Math.abs(point.dot(up)) / vertical);
  }
  return distance;
}

export function projectedFrame(world, camera) {
  const bounds = visibleBounds(world);
  if (bounds.isEmpty()) return null;
  const screen = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    point.set(x, y, z).project(camera);
    if (Number.isFinite(point.x) && Number.isFinite(point.y) && point.z >= -1 && point.z <= 1) screen.expandByPoint(point);
  }
  return { bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
    screen: screen.isEmpty() ? null : { left: (screen.min.x + 1) / 2, right: (screen.max.x + 1) / 2,
      top: (1 - screen.max.y) / 2, bottom: (1 - screen.min.y) / 2 } };
}

function studioReflection() {
  const width = 128, height = 64;
  const data = new Uint16Array(width * height * 4);
  const encode = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = x / width, v = y / height;
    const overhead = Math.exp(-(((u - .7) / .16) ** 4 + ((v - .74) / .09) ** 4)) * 2.4;
    const rim = Math.exp(-(((u - .2) / .045) ** 4 + ((v - .57) / .17) ** 4)) * 1.3;
    const base = .025 + .16 * v;
    const index = (y * width + x) * 4;
    data[index] = encode(base + overhead + .56 * rim);
    data[index + 1] = encode(base + .95 * overhead + .77 * rim);
    data[index + 2] = encode(base + .86 * overhead + rim);
    data[index + 3] = encode(1);
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function lightStage(scene, lighting) {
  if (lighting === "scene") {
    scene.add(new THREE.HemisphereLight("#e9f4ff", "#526077", .28));
    return null;
  }
  scene.environment = studioReflection();
  scene.environmentIntensity = .92;
  scene.add(new THREE.HemisphereLight("#e5f4ff", "#8292a5", 1.25));
  const key = new THREE.DirectionalLight("#fff3df", 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 3.2;
  key.shadow.bias = -.001;
  const rim = new THREE.DirectionalLight("#8cbcff", 1.35);
  scene.add(key, key.target, rim, rim.target);
  return { key, rim };
}

export function aimStudio(lights, center, size) {
  if (!lights) return;
  const { key, rim } = lights;
  const extent = Math.max(.15, size.length() * .57);
  key.target.position.copy(center);
  rim.target.position.copy(center);
  key.position.copy(center).addScaledVector(lightKey, extent);
  rim.position.copy(center).addScaledVector(lightRim, extent);
  Object.assign(key.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: extent * .05, far: extent * 5 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = extent * .007;
}

const lightKey = new THREE.Vector3(-1.24, 2.65, 1.28);
const lightRim = new THREE.Vector3(1.8, .9, -1.6);
