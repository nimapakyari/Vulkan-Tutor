import * as THREE from "three";

const colors = ["#88aee5", "#6cd4bd", "#efb388", "#78bbdd", "#c2aaf1", "#f2ce80"];
const corners = [[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0]];
const rightAngle = Math.PI / 2;

export function createUnfoldingBox(node, makeMaterial) {
  const shape = new THREE.Group();
  const plate = new THREE.PlaneGeometry(1, 1);
  const edges = new THREE.EdgesGeometry(plate);
  const edgeMaterial = new THREE.LineBasicMaterial({ color: "#203645", opacity: .63, transparent: true, depthWrite: false });
  const faceColors = node.faceColors ?? (node.color ? colors.map(() => node.color) : colors);
  const faces = faceColors.map(color => {
    const material = makeMaterial({ ...node, color });
    material.polygonOffset = true;
    material.polygonOffsetFactor = 1;
    material.polygonOffsetUnits = 1;
    const mesh = new THREE.Mesh(plate, material);
    mesh.castShadow = node.material !== "glass";
    mesh.receiveShadow = true;
    mesh.add(new THREE.LineSegments(edges, edgeMaterial));
    return mesh;
  });
  const [bottom, near, right, far, left, top] = faces;
  const [nearHinge, rightHinge, farHinge, leftHinge, lidHinge] = faces.slice(1).map(() => new THREE.Group());
  shape.add(bottom, nearHinge, rightHinge, farHinge, leftHinge);
  nearHinge.add(near);
  rightHinge.add(right);
  farHinge.add(far, lidHinge);
  leftHinge.add(left);
  lidHinge.add(top);
  bottom.rotation.x = rightAngle;
  right.rotation.y = rightAngle;
  far.rotation.y = Math.PI;
  left.rotation.y = -rightAngle;
  top.rotation.x = -rightAngle;
  let progress = 0;
  let dimensions;

  function pose(value) {
    const angle = value * rightAngle;
    nearHinge.rotation.x = angle;
    rightHinge.rotation.z = -angle;
    farHinge.rotation.x = -angle;
    leftHinge.rotation.z = angle;
    lidHinge.rotation.x = -angle;
  }

  function update(size, value) {
    const next = THREE.MathUtils.clamp(value, 0, 1);
    if (next === progress && dimensions?.every((dimension, i) => dimension === size[i])) return false;
    dimensions = size;
    progress = next;
    const [width, height, depth] = dimensions;
    const lower = -height / 2;
    bottom.position.y = lower;
    bottom.scale.set(width, depth, 1);
    nearHinge.position.set(0, lower, depth / 2);
    rightHinge.position.set(width / 2, lower, 0);
    farHinge.position.set(0, lower, -depth / 2);
    leftHinge.position.set(-width / 2, lower, 0);
    for (const face of [near, far]) face.scale.set(width, height, 1);
    for (const face of [left, right]) face.scale.set(depth, height, 1);
    for (const face of [near, right, far, left]) face.position.y = height / 2;
    lidHinge.position.y = height;
    top.position.z = depth / 2;
    top.scale.set(width, depth, 1);
    pose(progress);
    return true;
  }

  function readCorners() {
    return faces.map(face => corners.map(corner => face.localToWorld(new THREE.Vector3(...corner)).toArray()));
  }

  function movementBounds() {
    // Fit to the whole movement once so the camera stays steady under the learner's pointer.
    const bounds = new THREE.Box3();
    const point = new THREE.Vector3();
    for (let step = 0; step <= 12; step++) {
      pose(step / 12);
      shape.updateMatrixWorld(true);
      for (const face of faces) for (const corner of corners) {
        bounds.expandByPoint(point.fromArray(corner).applyMatrix4(face.matrixWorld));
      }
    }
    pose(progress);
    shape.updateMatrixWorld(true);
    return bounds;
  }

  function setOpacity(opacity) {
    edgeMaterial.opacity = .63 * opacity;
    for (const { material } of faces) {
      const transparent = opacity < 1;
      if (transparent !== material.transparent) material.needsUpdate = true;
      material.opacity = opacity;
      material.transparent = transparent;
      material.depthWrite = !transparent;
    }
  }

  return { shape, update, readCorners, movementBounds, setOpacity };
}
