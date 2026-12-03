import * as THREE from "three";

const axes = { x: 0, y: 1, z: 2 };
const cappedKinds = new Set(["box", "sphere", "cylinder", "cone", "torus"]);

function sliceContours(mesh, plane, axis) {
  const { geometry, matrixWorld } = mesh;
  const position = geometry.getAttribute("position");
  if (!position || position.count > 16_000) return [];
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const scale = geometry.boundingBox.getSize(new THREE.Vector3()).length();
  const epsilon = Math.max(1e-10, scale * 1e-7);
  const localPlane = plane.clone().applyMatrix4(matrixWorld.clone().invert());
  if (!geometry.boundingBox.intersectsPlane(localPlane)) return [];
  let minimum = Infinity, maximum = -Infinity;
  const vertex = new THREE.Vector3();
  const distances = new Float64Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const distance = localPlane.distanceToPoint(vertex.fromBufferAttribute(position, i));
    distances[i] = distance;
    minimum = Math.min(minimum, distance);
    maximum = Math.max(maximum, distance);
  }
  if (minimum > -epsilon || maximum < epsilon) return [];

  const index = geometry.getIndex();
  const points = new Map();
  const start = new THREE.Vector3(), end = new THREE.Vector3();
  const pointKey = (a, b, offset) => {
    const da = distances[a] - offset, db = distances[b] - offset;
    start.fromBufferAttribute(position, a).lerp(end.fromBufferAttribute(position, b), da / (da - db));
    const key = start.toArray().map(value => Math.round(value / epsilon)).join(":");
    if (!points.has(key)) {
      start.applyMatrix4(matrixWorld);
      const point = new THREE.Vector2(start.getComponent((axis + 1) % 3), start.getComponent((axis + 2) % 3));
      points.set(key, { point, neighbors: new Set() });
    }
    return key;
  };

  // Sample an imperceptible distance into the kept side when the plane lands on a mesh seam.
  const offset = epsilon * .37;
  const getIndex = index ? i => index.getX(i) : i => i;
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const vertices = [getIndex(i), getIndex(i + 1), getIndex(i + 2)];
    const ends = [];
    for (let edge = 0; edge < 3; edge++) {
      const a = vertices[edge], b = vertices[(edge + 1) % 3];
      if ((distances[a] > offset) !== (distances[b] > offset)) ends.push(pointKey(a, b, offset));
    }
    if (ends.length === 2 && ends[0] !== ends[1]) {
      points.get(ends[0]).neighbors.add(ends[1]);
      points.get(ends[1]).neighbors.add(ends[0]);
    }
  }

  const visited = new Set();
  const contours = [];
  for (const first of points.keys()) {
    const contour = [];
    let current = first, previous;
    while (!visited.has(current)) {
      visited.add(current);
      const { point, neighbors } = points.get(current);
      if (neighbors.size !== 2) break;
      contour.push(point);
      const next = [...neighbors].find(key => key !== previous);
      previous = current;
      current = next;
    }
    if (current === first && contour.length >= 3) contours.push(contour);
  }
  return contours;
}

function contains(contour, point) {
  let inside = false;
  for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
    const a = contour[i], b = contour[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function capGeometry(contours, axis, coordinate) {
  const rings = contours.map(points => ({ points, area: Math.abs(THREE.ShapeUtils.area(points)) })).sort((a, b) => b.area - a.area);
  rings.forEach((ring, index) => {
    ring.parent = rings.slice(0, index).findLast(outer => contains(outer.points, ring.points[0]));
    ring.depth = ring.parent ? ring.parent.depth + 1 : 0;
  });
  const positions = [], indices = [];
  let area = 0;
  for (const ring of rings) {
    if (ring.depth % 2) continue;
    const holes = rings.filter(child => child.parent === ring);
    const points = [ring.points, ...holes.map(hole => hole.points)].flat();
    const triangles = THREE.ShapeUtils.triangulateShape(ring.points, holes.map(hole => hole.points));
    if (!triangles.length) continue;
    const offset = positions.length / 3;
    for (const { x, y } of points) {
      const world = [0, 0, 0];
      world[axis] = coordinate;
      world[(axis + 1) % 3] = x;
      world[(axis + 2) % 3] = y;
      positions.push(...world);
    }
    for (const triangle of triangles) indices.push(...triangle.map(index => offset + index));
    area += ring.area - holes.reduce((sum, hole) => sum + hole.area, 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return { geometry, area, segments: rings.reduce((sum, ring) => sum + ring.points.length, 0) };
}

export function createCrossSection(config, spec, elements, world, canvas) {
  const axis = axes[config.axis];
  const side = config.keep === "upper" ? 1 : -1;
  const normal = new THREE.Vector3().setComponent(axis, side);
  const plane = new THREE.Plane(normal);
  const targets = new Set(config.targets);
  const entries = spec.nodes.filter(node => targets.has(node.id)).map(node => ({ node, group: elements.get(node.id) }));
  const clipped = new WeakSet();
  let snapshot;

  function applyClipping(root) {
    root.traverse(mesh => {
      if (!mesh.isMesh || clipped.has(mesh)) return;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        material.clippingPlanes = [plane];
        material.clipShadows = true;
        material.needsUpdate = true;
      }
      clipped.add(mesh);
    });
  }

  function applyCap(entry, mesh, coordinate) {
    entry.cap?.geometry.dispose();
    const { geometry, area, segments } = capGeometry(sliceContours(mesh, plane, axis), axis, coordinate);
    if (!entry.cap) {
      const color = config.color ?? mesh.material.color.clone().lerp(new THREE.Color("#ffd397"), .48);
      entry.cap = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      entry.cap.userData.node = entry.node.id;
      entry.cap.userData.pickable = entry.group.userData.pickable;
      world.add(entry.cap);
    } else entry.cap.geometry = geometry;
    entry.area = area;
    entry.segments = segments;
    entry.coordinate = coordinate;
    entry.source = mesh.geometry;
    entry.transform = mesh.matrixWorld.clone();
  }

  function update(coordinate) {
    plane.constant = -coordinate * side;
    const caps = [];
    let meshes = 0;
    for (const entry of entries) {
      const { node, group } = entry;
      const mesh = group.userData.scaled;
      if (!mesh) continue;
      applyClipping(mesh);
      let candidate = group;
      while (candidate !== world && candidate.visible) candidate = candidate.parent;
      const visible = candidate === world;
      if (visible) meshes++;
      if (mesh.isMesh && (cappedKinds.has(node.kind) || group.userData.sectionClosed)) {
        if (coordinate !== entry.coordinate || mesh.geometry !== entry.source || !entry.transform?.equals(mesh.matrixWorld)) {
          applyCap(entry, mesh, coordinate);
        }
        const opacity = mesh.material.opacity;
        const transparent = opacity < 1;
        const { material } = entry.cap;
        if (transparent !== material.transparent) material.needsUpdate = true;
        material.transparent = transparent;
        material.depthWrite = !transparent;
        material.opacity = opacity;
        entry.cap.visible = visible && entry.area > 0 && opacity > 0;
        if (entry.cap.visible) caps.push({ node: node.id, coordinate: entry.coordinate, area: entry.area, segments: entry.segments });
      } else if (entry.cap) entry.cap.visible = false;
    }
    const segments = caps.reduce((sum, cap) => sum + cap.segments, 0);
    snapshot = { coordinate, segments, caps, meshes };
    canvas.dataset.crossSection = String(coordinate);
    canvas.dataset.sectionSegments = String(segments);
  }

  return { update, read: () => snapshot,
    clips: (mesh, point) => clipped.has(mesh) && plane.distanceToPoint(point) < -1e-7,
    clipsNode: (id, point) => targets.has(id) && plane.distanceToPoint(point) < -1e-7 };
}
