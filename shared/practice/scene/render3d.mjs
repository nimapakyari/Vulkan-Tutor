import * as THREE from "three";
import { sceneOverlayLabel } from "./layout.ts";
import { createGlobe } from "./globe.mjs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { revolutionSegments, tubeSegments, tubeSides } from "../../contracts/sceneSpec.ts";
import { numberOf, opacityOf, positionOf, sceneColor, sizeOf, vectorOf, viewBounds, visibleNode } from "./view.mjs";
import { sampleSceneSurface } from "./state.ts";
import { aimLessonLights, aimStudio, frameDistance, lightStage, projectedFrame, viewDirection, visibleBounds } from "./stage3d.mjs";
import { drawRuler } from "./ruler.ts";
import { createCrossSection } from "./section3d.mjs";
import { createUnfoldingBox } from "./unfold3d.mjs";

const svgNamespace = "http://www.w3.org/2000/svg";
const rad = Math.PI / 180;
const axisDirections = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const geometryBuilders = {
  box: node => node.bevel ? new RoundedBoxGeometry(1, 1, 1, 3, node.bevel) : new THREE.BoxGeometry(1, 1, 1),
  plane: () => new THREE.PlaneGeometry(1, 1),
  sphere: () => new THREE.SphereGeometry(.5, 40, 24),
  cylinder: () => new THREE.CylinderGeometry(.5, .5, 1, 36),
  cone: () => new THREE.ConeGeometry(.5, 1, 36),
  torus: () => new THREE.TorusGeometry(.36, .12, 20, 52),
};

function syncSolid(node, group, engine) {
  const mesh = group.userData.scaled;
  const revolve = node.kind === "revolve";
  const profile = revolve ? node.profile.map(([radius, elevation]) =>
    [Math.max(0, numberOf(radius, engine, 0)), numberOf(elevation, engine, 0)]) : undefined;
  const points = revolve ? undefined : node.points.map(point => vectorOf(point, engine));
  const amount = revolve ? THREE.MathUtils.clamp(numberOf(node.sweep, engine, 360), 1, 360) : Math.max(.001, numberOf(node.radius, engine, .04));
  const signature = JSON.stringify([amount, profile ?? points]);
  if (group.userData.solidSignature === signature) return;
  let geometry;
  if (revolve) {
    geometry = revolveGeometry(profile, amount);
    const first = profile[0], last = profile.at(-1);
    group.userData.sectionClosed = (first[0] === 0 && last[0] === 0) || first.every((value, i) => value === last[i]);
  } else {
    const path = points.map(point => new THREE.Vector3(...point));
    const curve = path.length === 2 ? new THREE.LineCurve3(...path) : new THREE.CatmullRomCurve3(path, node.closed);
    geometry = new THREE.TubeGeometry(curve, tubeSegments, amount, tubeSides, node.closed && path.length > 2);
    group.userData.sectionClosed = node.closed && path.length > 2;
  }
  mesh.geometry.dispose();
  mesh.geometry = geometry;
  group.userData.solidSignature = signature;
}

function revolveGeometry(profile, degrees) {
  // Keep the omitted sector centered on the front of the model.
  const start = (360 - degrees) * rad / 2;
  const sweep = degrees * rad;
  const points = profile.map(point => new THREE.Vector2(...point));
  const surface = new THREE.LatheGeometry(points, revolutionSegments, start, sweep);
  const first = points[0], last = points.at(-1);
  if (degrees >= 359.999 || points.length < 3 || !(first.equals(last) || (first.x === 0 && last.x === 0))) return surface;
  const shape = new THREE.Shape(points);
  const near = new THREE.ShapeGeometry(shape).rotateY(start - Math.PI / 2);
  const far = new THREE.ShapeGeometry(shape).rotateY(start + sweep - Math.PI / 2);
  const normals = far.getAttribute("normal");
  const indices = far.getIndex().array;
  for (let i = 0; i < normals.array.length; i++) normals.array[i] = -normals.array[i];
  for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  const solid = mergeGeometries([surface, near, far]);
  near.dispose();
  far.dispose();
  if (!solid) return surface;
  surface.dispose();
  return solid;
}

function materialFor(node, engine) {
  const color = sceneColor(node.color, node.kind === "plane" ? "#d9dfe4" : "#7996af");
  const opacity = opacityOf(node, engine);
  const appearance = node.material === "glass" ? { roughness: .19, metalness: .24, clearcoat: .94, opacity: Math.min(opacity, .62), transparent: true, depthWrite: false }
    : node.material === "metal" ? { roughness: .28, metalness: .52 }
      : node.material === "emissive" ? { roughness: .42, emissive: color, emissiveIntensity: .65 }
        : { roughness: .62, metalness: 0 };
  return new THREE.MeshPhysicalMaterial({
    color, opacity, side: THREE.DoubleSide, transparent: opacity < 1, depthWrite: opacity >= 1, ...appearance,
  });
}

function glbMetadata(source) {
  if (source.byteLength < 20) throw new Error("The model file is incomplete.");
  const view = new DataView(source);
  const chunkSize = view.getUint32(12, true);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== source.byteLength ||
      view.getUint32(16, true) !== 0x4e4f534a || chunkSize > source.byteLength - 20 || chunkSize > 1_000_000) {
    throw new Error("Use a self-contained glTF 2 binary file.");
  }
  const metadata = JSON.parse(new TextDecoder().decode(new Uint8Array(source, 20, chunkSize)));
  if ([...(metadata.buffers ?? []), ...(metadata.images ?? [])].some(item => item.uri !== undefined)) {
    throw new Error("The model refers to an external file.");
  }
}

function collectResources(object, geometries, materials, textures) {
  object.traverse(child => {
    if (child.geometry) geometries.add(child.geometry);
    for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
}

function markSelection(object, selected) {
  object.traverse(child => {
    for (const material of Array.isArray(child.material) ? child.material : child.material ? [child.material] : []) {
      if (!material.emissive) continue;
      material.userData.originalEmissive ??= material.emissive.clone();
      material.userData.originalIntensity ??= material.emissiveIntensity;
      if (selected) {
        material.emissive.set(0x93f1cf);
        material.emissiveIntensity = .34;
      } else {
        material.emissive.copy(material.userData.originalEmissive);
        material.emissiveIntensity = material.userData.originalIntensity;
      }
    }
  });
}

export function createSurface3d(stage, spec, engine, onFailure) {
  let renderer;
  const canvas = document.createElement("canvas");
  try {
    const context = canvas.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "low-power" });
    if (!context) return null;
    renderer = new THREE.WebGLRenderer({ canvas, context });
  } catch {
    return null;
  }
  const geometries = new Set(), materials = new Set(), textures = new Set();
  const elements = new Map(), anchors = new Map(), parts = new Map();
  const labelNodes = [];
  const overlayLabel = sceneOverlayLabel(spec);
  canvas.setAttribute("aria-hidden", "true");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.localClippingEnabled = Boolean(spec.interactions?.crossSection);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const world = new THREE.Group();
  const lessonLights = new Map();
  scene.add(world);
  const [, , span, height] = viewBounds(spec);
  const extent = Math.max(span, height);
  const studio = lightStage(scene, spec.presentation.lighting);

  const declaredCamera = spec.presentation.camera;
  const autoFrame = !declaredCamera || declaredCamera.fit;
  const camera = new THREE.PerspectiveCamera(declaredCamera?.fov ?? 43, 1, .015, 100000);
  const focus = new THREE.Vector3(), rotation = new THREE.Spherical();
  const homeFocus = new THREE.Vector3(), homeRotation = new THREE.Spherical();
  const manualDirection = declaredCamera && new THREE.Vector3(...declaredCamera.position).sub(new THREE.Vector3(...declaredCamera.target));
  const frameDirection = manualDirection ? manualDirection.clone().normalize() : viewDirection(spec.presentation.view);
  let homeBounds;
  const overlay = document.createElementNS(svgNamespace, "svg");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.pointerEvents = "none";
  const measurement = spec.interactions?.ruler ? document.createElementNS(svgNamespace, "g") : null;
  stage.prepend(overlay);
  stage.prepend(canvas);
  let frameWidth = 0, frameHeight = 0, disposed = false, renderedState;
  canvas.getSceneFraming = () => {
    const framing = projectedFrame(world, camera);
    return framing && { ...framing.screen, bounds: framing.bounds };
  };
  const raycaster = new THREE.Raycaster();
  const unfolding = new Map();
  raycaster.params.Line.threshold = .12;

  function groupOf(node) {
    if (elements.has(node.id)) return elements.get(node.id);
    const group = new THREE.Group();
    group.userData.node = node.id;
    group.userData.pickable = Boolean(node.selectable || node.drag || (spec.interactions?.connect !== false && node.anchors?.length) ||
      node.kind === "model" && node.parts?.length);
    elements.set(node.id, group);
    const parent = spec.nodes.find(candidate => candidate.id === node.parent);
    (parent ? groupOf(parent) : world).add(group);
    return group;
  }

  for (const node of spec.nodes) {
    const group = groupOf(node);
    const createGeometry = geometryBuilders[node.kind];
    if (createGeometry) {
      const mesh = new THREE.Mesh(createGeometry(node), materialFor(node, engine));
      mesh.castShadow = node.material !== "glass";
      mesh.receiveShadow = true;
      group.add(mesh);
      group.userData.scaled = mesh;
    } else if (node.kind === "unfold-box") {
      const box = createUnfoldingBox(node, face => materialFor(face, engine));
      unfolding.set(node.id, box);
      group.add(box.shape);
    } else if (node.kind === "globe") {
      const globe = createGlobe(node, parts);
      group.add(globe);
      group.userData.scaled = globe;
    } else if (["surface", "revolve", "tube"].includes(node.kind)) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), materialFor(node, engine));
      mesh.castShadow = node.material !== "glass";
      mesh.receiveShadow = true;
      group.add(mesh);
      group.userData.scaled = mesh;
    } else if (node.kind === "path" || node.kind === "polygon") {
      const geometry = new THREE.BufferGeometry();
      const lineMaterial = new THREE.LineBasicMaterial({ color: sceneColor(node.color), opacity: opacityOf(node, engine), transparent: true });
      const LineType = node.closed || node.kind === "polygon" ? THREE.LineLoop : THREE.Line;
      const line = new LineType(geometry, lineMaterial);
      line.frustumCulled = false;
      group.add(line);
      group.userData.path = line;
    } else if (node.kind === "light") {
      const directional = node.lightType === "directional" ||
        (node.lightType === undefined && node.id === "directional_light" && spec.presentation.lighting === "scene");
      const color = sceneColor(node.color, "#fffaf2");
      const intensity = numberOf(node.intensity, engine, 1.5);
      const light = directional ? new THREE.DirectionalLight(color, intensity) : new THREE.PointLight(color, intensity, 0, 1.7);
      if (node.castShadow) {
        light.castShadow = true;
        if (directional) {
          light.shadow.mapSize.set(1024, 1024);
          light.shadow.bias = -.001;
        } else {
          light.shadow.mapSize.set(512, 512);
          light.shadow.camera.near = .01;
          light.shadow.camera.far = Math.max(12, extent * 4);
          light.shadow.normalBias = .008;
          light.shadow.camera.updateProjectionMatrix();
        }
      }
      if (directional) {
        scene.add(light, light.target);
        lessonLights.set(light, group);
      } else group.add(light);
      group.userData.light = light;
    }
    if (node.kind === "text" && node.id === overlayLabel) {
      const element = document.createElementNS(svgNamespace, "text");
      element.setAttribute("dominant-baseline", "middle");
      element.setAttribute("text-anchor", "middle");
      element.setAttribute("fill", "#e7f5f7");
      element.setAttribute("font-size", "12");
      element.setAttribute("paint-order", "stroke");
      element.setAttribute("stroke", "#10191e");
      element.setAttribute("stroke-width", "3");
      element.textContent = node.text;
      overlay.append(element);
      labelNodes.push({ group, element });
    }
    for (const anchor of node.anchors ?? []) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(Math.min(.13, extent * .009), 14, 10),
        new THREE.MeshBasicMaterial({ color: "#ffc780" }));
      mesh.position.fromArray(vectorOf(anchor.position, engine));
      mesh.userData.node = node.id;
      mesh.userData.anchor = anchor.id;
      mesh.userData.pickable = spec.interactions?.connect !== false;
      group.add(mesh);
      anchors.set(`${node.id}/${anchor.id}`, mesh);
    }
  }
  const sectionConfig = spec.interactions?.crossSection;
  const section = sectionConfig && createCrossSection(sectionConfig, spec, elements, world, canvas);
  if (section) canvas.getSceneSection = section.read;
  if (unfolding.size) canvas.getSceneUnfoldGeometry = id => (id ? unfolding.get(id) : unfolding.values().next().value)?.readCorners();

  const curvedWires = spec.presentation.connectionStyle === "wire";
  const connections = curvedWires ? null :
    new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#ffd292" }));
  if (connections) {
    connections.frustumCulled = false;
    scene.add(connections);
  }
  const wires = new THREE.Group();
  if (curvedWires) scene.add(wires);
  const wireMeshes = new Map(), wireMaterials = new Map();
  const wireRadius = Math.min(.09, Math.max(.018, extent * .0042));
  const grid = spec.presentation.groundGrid ? new THREE.GridHelper(extent * 1.2, 20, "#5a8490", "#3b626b") : undefined;
  if (grid) {
    grid.material.transparent = true;
    grid.material.opacity = spec.presentation.theme === "glass" ? .1 : .18;
    scene.add(grid);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(extent * 1.2, extent * 1.2),
    new THREE.ShadowMaterial({ opacity: studio ? .24 : .34 }));
  floor.receiveShadow = true;
  // Authored directional shadows belong on the actual receiver geometry.
  floor.visible = studio !== null || !Array.from(lessonLights.keys()).some(light => light.castShadow);
  floor.rotateX(-Math.PI / 2);
  scene.add(floor);

  function syncGeometry(force = false) {
    const snapshot = engine.getState();
    if (!force && renderedState === snapshot) return;
    const { selected, connections: edges, values: sceneValues } = snapshot;
    let unfoldedProgress;
    let unfoldedChanged = false;
    for (const node of spec.nodes) {
      const group = elements.get(node.id);
      group.visible = visibleNode(node, engine);
      group.position.fromArray(positionOf(node, engine));
      group.rotation.set(...vectorOf(node.rotation, engine).map(value => value * rad));
      group.userData.scaled?.scale.fromArray(sizeOf(node, engine));
      const box = unfolding.get(node.id);
      if (box) {
        const progress = THREE.MathUtils.clamp(sceneValues[node.parameter], 0, 1);
        if (box.update(sizeOf(node, engine), progress)) unfoldedChanged = true;
        box.setOpacity(Math.min(opacityOf(node, engine), node.material === "glass" ? .62 : 1));
        unfoldedProgress ??= progress;
      }
      if (group.userData.light) group.userData.light.intensity = Math.max(0, numberOf(node.intensity, engine, 1.5));
      for (const anchor of node.anchors ?? []) anchors.get(`${node.id}/${anchor.id}`).position.fromArray(vectorOf(anchor.position, engine));
      const material = group.userData.scaled?.material ?? group.userData.path?.material;
      if (material && node.opacity !== undefined) {
        const opacity = Math.min(opacityOf(node, engine), node.material === "glass" ? .62 : 1);
        const transparent = opacity < 1;
        if (transparent !== material.transparent) material.needsUpdate = true;
        material.opacity = opacity;
        material.transparent = transparent;
        material.depthWrite = !transparent;
      }
      if (node.kind === "surface" && group.userData.surfaceValues !== sceneValues) {
        const mesh = group.userData.scaled;
        const { positions, indices } = sampleSceneSurface(node, engine.evaluateSurface);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.computeVertexNormals();
        mesh.geometry.dispose();
        mesh.geometry = geometry;
        group.userData.surfaceValues = sceneValues;
      }
      if (node.kind === "revolve" || node.kind === "tube") syncSolid(node, group, engine);
      if (group.userData.path) {
        const points = node.points.map(point => point.map(value => engine.evaluate(value))).filter(point => point.every(Number.isFinite));
        const values = points.flat();
        const path = group.userData.path;
        const attribute = path.geometry.getAttribute("position");
        if (attribute && attribute.array.length === values.length) {
          attribute.array.set(values);
          attribute.needsUpdate = true;
          path.geometry.boundingBox = null;
        } else {
          path.geometry.dispose();
          path.geometry = new THREE.BufferGeometry();
          path.geometry.setAttribute("position", new THREE.Float32BufferAttribute(values, 3));
        }
      }
      if (!node.parent) markSelection(group, false);
    }
    if (selected) {
      const selectedObject = parts.get(selected) ?? elements.get(selected);
      if (selectedObject) markSelection(selectedObject, true);
    }
    world.updateMatrixWorld(true);
    aimLessonLights(lessonLights, world);
    if (section) {
      section.update(sceneValues[sectionConfig.parameter]);
      const point = new THREE.Vector3();
      for (const { id, anchors: nodeAnchors } of spec.nodes) for (const anchor of nodeAnchors ?? []) {
        const mesh = anchors.get(`${id}/${anchor.id}`);
        mesh.visible = !section.clipsNode(id, mesh.getWorldPosition(point));
      }
    }
    if (unfoldedProgress !== undefined) canvas.dataset.unfoldProgress = String(unfoldedProgress);
    if (unfoldedChanged && autoFrame && homeBounds && !force) fitUnfoldingView();
    syncConnections(edges);
    renderedState = snapshot;
  }

  function syncConnections(edges) {
    const positions = [];
    const activeWires = new Set();
    for (const { from, to } of edges) {
      const a = anchors.get(`${from.node}/${from.anchor}`), b = anchors.get(`${to.node}/${to.anchor}`);
      if (!a || !b || !a.visible || !b.visible) continue;
      const start = a.getWorldPosition(new THREE.Vector3()), end = b.getWorldPosition(new THREE.Vector3());
      if (start.distanceToSquared(end) < 1e-8) continue;
      if (curvedWires) {
        const key = [`${from.node}/${from.anchor}`, `${to.node}/${to.anchor}`].sort().join(":");
        activeWires.add(key);
        updateWire(key, start, end, from.anchor, to.anchor);
      } else positions.push(...start.toArray(), ...end.toArray());
    }
    if (!connections) {
      for (const [key, wire] of wireMeshes) {
        if (activeWires.has(key)) continue;
        wires.remove(wire.mesh);
        wire.mesh.geometry.dispose();
        wireMeshes.delete(key);
      }
      return;
    }
    const attribute = connections.geometry.getAttribute("position");
    if (attribute && attribute.array.length === positions.length) {
      attribute.array.set(positions);
      attribute.needsUpdate = true;
    } else {
      connections.geometry.dispose();
      connections.geometry = new THREE.BufferGeometry();
      connections.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    }
  }

  function updateWire(key, start, end, fromAnchor, toAnchor) {
    const current = wireMeshes.get(key);
    if (current?.start.equals(start) && current.end.equals(end)) return;
    const length = start.distanceTo(end);
    const rise = Math.max(.16, Math.min(extent * .14, length * .31));
    const bend = new THREE.Vector3(end.z - start.z, 0, start.x - end.x).normalize()
      .multiplyScalar(length * .065 * (key.length % 2 ? 1 : -1));
    bend.y = rise;
    const curve = new THREE.CubicBezierCurve3(start, start.clone().lerp(end, .21).add(bend),
      end.clone().lerp(start, .21).add(bend), end);
    const geometry = new THREE.TubeGeometry(curve, 28, wireRadius, 8, false);
    if (current) {
      current.mesh.geometry.dispose();
      current.mesh.geometry = geometry;
      current.start = start;
      current.end = end;
      return;
    }
    const hints = [fromAnchor, toAnchor].join(" ");
    const color = /\b(?:positive|plus|vcc)\b/i.test(hints) ? "#ff5647"
      : /\b(?:negative|minus|ground|gnd|return)\b/i.test(hints) ? "#599ff6" : "#ffd075";
    let material = wireMaterials.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness: .48, metalness: .02 });
      wireMaterials.set(color, material);
      materials.add(material);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    wires.add(mesh);
    wireMeshes.set(key, { mesh, start, end });
  }

  function currentFrameBounds() {
    const visible = visibleBounds(world);
    const box = visible.isEmpty() ? new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)) : visible;
    const bounds = spec.presentation.frameBounds;
    if (bounds) box.union(new THREE.Box3(new THREE.Vector3(...bounds.min), new THREE.Vector3(...bounds.max)));
    return box;
  }

  function fitUnfoldingView() {
    const box = currentFrameBounds();
    const center = box.getCenter(new THREE.Vector3());
    const aspect = Math.max(.01, stage.clientWidth / Math.max(1, stage.clientHeight));
    const distance = frameDistance(box, center, frameDirection, camera.fov, aspect);
    focus.add(center.clone().sub(homeFocus));
    rotation.radius *= distance / homeRotation.radius;
    homeFocus.copy(center);
    homeRotation.radius = distance;
    homeBounds = box;
  }

  function cameraFit() {
    syncGeometry(true);
    const box = currentFrameBounds();
    homeBounds = box;
    const center = box.getCenter(new THREE.Vector3());
    homeFocus.copy(autoFrame ? center : new THREE.Vector3(...declaredCamera.target));
    const aspect = Math.max(.01, stage.clientWidth / Math.max(1, stage.clientHeight));
    const offset = autoFrame ? frameDirection.clone().multiplyScalar(frameDistance(box, center, frameDirection, camera.fov, aspect)) : manualDirection;
    homeRotation.setFromVector3(offset).makeSafe();
    const room = box.clone();
    for (const [id, foldable] of unfolding) if (elements.get(id).visible) room.union(foldable.movementBounds());
    const size = room.getSize(new THREE.Vector3());
    const roomCenter = room.getCenter(new THREE.Vector3());
    const longest = Math.max(.15, size.length());
    floor.position.set(roomCenter.x, room.min.y - longest * .008, roomCenter.z);
    floor.scale.setScalar(longest * 2 / extent);
    if (grid) {
      grid.position.copy(floor.position).add(new THREE.Vector3(0, longest * .001, 0));
      grid.scale.copy(floor.scale).multiplyScalar(.7);
    }
    aimStudio(studio, roomCenter, size);
    camera.near = Math.max(.001, Math.min(longest, homeRotation.radius) * .01);
    camera.far = Math.max(camera.near + 1, homeRotation.radius * 8 + longest * 4 + center.distanceTo(homeFocus));
    camera.updateProjectionMatrix();
    home();
  }

  function resize() {
    const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
    if (frameWidth === width && frameHeight === height) return;
    frameWidth = width;
    frameHeight = height;
    renderer.setSize(width, height, false);
    overlay.setAttribute("viewBox", `0 0 ${width} ${height}`);
    camera.aspect = width / height;
    if (homeBounds && autoFrame) {
      const distance = frameDistance(homeBounds, homeFocus, frameDirection, camera.fov, camera.aspect);
      if (homeRotation.radius > 0) rotation.radius *= distance / homeRotation.radius;
      homeRotation.radius = distance;
    }
    camera.updateProjectionMatrix();
  }

  function render() {
    if (disposed) return;
    syncGeometry();
    resize();
    camera.position.setFromSpherical(rotation).add(focus);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    for (const { group, element } of labelNodes) {
      const point = group.getWorldPosition(new THREE.Vector3());
      point.project(camera);
      const visible = group.visible && point.z >= -1 && point.z <= 1 && Math.abs(point.x) <= .96 && Math.abs(point.y) <= .96;
      element.style.visibility = visible ? "visible" : "hidden";
      if (!visible) continue;
      element.setAttribute("x", String(frameWidth * (.5 + point.x / 2)));
      element.setAttribute("y", String(frameHeight * (.5 - point.y / 2)));
    }
    if (measurement) {
      drawRuler(measurement, engine.getState().ruler, xyz => {
        const point = new THREE.Vector3(...xyz).project(camera);
        return point.z >= -1 && point.z <= 1 ? [frameWidth * (.5 + point.x / 2), frameHeight * (.5 - point.y / 2)] : null;
      }, 5);
      if (!measurement.parentNode) overlay.append(measurement);
    }
  }

  function home() {
    focus.copy(homeFocus);
    rotation.copy(homeRotation);
    render();
  }

  function setRay(event) {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    const y = 1 - (event.clientY - bounds.top) / bounds.height * 2;
    raycaster.setFromCamera({ x, y }, camera);
  }

  function pick(event) {
    setRay(event);
    for (const { object, point } of raycaster.intersectObject(world, true)) {
      if (section?.clips(object, point)) continue;
      let target = object, result;
      let visible = true;
      while (target && target !== world) {
        if (!target.visible) {
          visible = false;
          break;
        }
        if (!result && target.userData.pickable) result = { node: target.userData.node, anchor: target.userData.anchor };
        target = target.parent;
      }
      if (result && visible) return result;
      if (visible && object.userData.occludesPicking) break;
    }
    return null;
  }

  function measurePoint(event) {
    setRay(event);
    for (const { object, point } of raycaster.intersectObject(world, true)) {
      if (!object.isMesh || section?.clips(object, point)) continue;
      let candidate = object;
      for (; candidate !== world && candidate.visible; candidate = candidate.parent) { /* Walk the visible model hierarchy. */ }
      if (candidate === world) return point.toArray();
    }
    return null;
  }

  function position(event, node) {
    setRay(event);
    const group = elements.get(node.id);
    const center = group.getWorldPosition(new THREE.Vector3());
    const parent = group.parent;
    const start = parent.localToWorld(new THREE.Vector3());
    const axis = parent.localToWorld(axisDirections[node.drag.axis].clone()).sub(start).normalize();
    const ray = raycaster.ray;
    const delta = ray.origin.clone().sub(center);
    const direction = ray.direction.dot(axis);
    const scale = 1 - direction ** 2;
    if (scale < .015) return null;
    const length = (axis.dot(delta) - direction * ray.direction.dot(delta)) / scale;
    return parent.worldToLocal(center.addScaledVector(axis, length)).toArray();
  }

  canvas.getSceneDragGesture = id => {
    const node = spec.nodes.find(candidate => candidate.id === id);
    const group = elements.get(id);
    const screen = group && projectedFrame(group, camera)?.screen;
    if (!node?.drag || !screen) return null;
    const frame = canvas.getBoundingClientRect();
    const start = group.getWorldPosition(new THREE.Vector3()).project(camera);
    const end = group.parent.localToWorld(group.position.clone().add(axisDirections[node.drag.axis])).project(camera);
    const dx = (end.x - start.x) * frame.width, dy = (start.y - end.y) * frame.height;
    const length = Math.hypot(dx, dy);
    if (length < 4) return null;
    for (const row of [.5, .25, .75]) for (const column of [.5, .25, .75]) {
      const x = screen.left + (screen.right - screen.left) * column;
      const y = screen.top + (screen.bottom - screen.top) * row;
      if (x <= 0 || x >= 1 || y <= 0 || y >= 1) continue;
      const hit = pick({ clientX: frame.left + x * frame.width, clientY: frame.top + y * frame.height });
      if (hit?.node === id && !hit.anchor) return { x, y, dx: dx / length, dy: dy / length };
    }
    return null;
  };

  const cleanup = resource => {
    collectResources(resource, geometries, materials, textures);
    for (const item of geometries) item.dispose();
    for (const item of materials) item.dispose();
    const bitmapSources = new Set();
    for (const item of textures) {
      if (item.image && typeof item.image.close === "function") bitmapSources.add(item.image);
      item.dispose();
    }
    for (const image of bitmapSources) image.close();
    geometries.clear();
    materials.clear();
    textures.clear();
  };

  function failed() {
    if (!disposed) onFailure();
  }

  let resizeFrame = 0;
  const observer = new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; render(); });
  });
  observer.observe(stage);
  canvas.addEventListener("webglcontextlost", failed);

  cameraFit();
  return {
    render, pick, measurePoint, position, home, fit: cameraFit,
    orbit(dx, dy) {
      rotation.theta -= dx * .008;
      rotation.phi = THREE.MathUtils.clamp(rotation.phi - dy * .008, .14, Math.PI - .14);
      render();
    },
    zoom(factor) {
      rotation.radius = THREE.MathUtils.clamp(rotation.radius * factor, homeRotation.radius * .28, homeRotation.radius * 3);
      render();
    },
    reveal(id) {
      const marker = parts.get(id);
      if (!marker) return;
      const center = marker.parent.getWorldPosition(new THREE.Vector3());
      const direction = marker.getWorldPosition(new THREE.Vector3()).sub(center).normalize();
      const facing = camera.position.clone().sub(center).normalize();
      if (direction.dot(facing) > .3) return;
      focus.copy(center);
      rotation.setFromVector3(direction.multiplyScalar(rotation.radius));
      rotation.makeSafe();
      render();
    },
    async loadAsset(asset, value, url) {
      if (disposed) return;
      const nodes = spec.nodes.filter(node => node.asset === asset.id);
      if (asset.kind === "image") {
        const texture = await new THREE.TextureLoader().loadAsync(url);
        if (disposed) { texture.dispose(); return; }
        texture.colorSpace = THREE.SRGBColorSpace;
        for (const node of nodes) {
          const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide });
          const mesh = new THREE.Mesh(geometryBuilders.plane(), material);
          const group = elements.get(node.id);
          group.add(mesh);
          group.userData.scaled = mesh;
        }
        return;
      }
      glbMetadata(value);
      const imported = await new GLTFLoader().parseAsync(value, "");
      if (disposed) { cleanup(imported.scene); return; }
      collectResources(imported.scene, geometries, materials, textures);
      for (const node of nodes) {
        for (const part of node.parts ?? []) {
          if (!imported.scene.getObjectByName(part.name)) throw new Error(`The model is missing the named part ${part.name}.`);
        }
      }
      for (const node of nodes) {
        const model = imported.scene.clone(true);
        model.traverse(child => {
          if (!child.isMesh) return;
          const original = child.material;
          child.material = Array.isArray(original) ? original.map(item => item.clone()) : original.clone();
          child.castShadow = true;
          child.receiveShadow = true;
        });
        for (const part of node.parts ?? []) {
          const child = model.getObjectByName(part.name);
          child.userData.node = part.id;
          child.userData.pickable = true;
          parts.set(part.id, child);
        }
        const group = elements.get(node.id);
        group.add(model);
        group.userData.scaled = model;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(resizeFrame);
      canvas.removeEventListener("webglcontextlost", failed);
      cleanup(scene);
      scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      overlay.remove();
    },
  };
}
