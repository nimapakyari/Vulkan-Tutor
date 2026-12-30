import { polygonPlane, solidShapes, surfaceRings, surfaceSides } from "./composedSurfaces.mjs";
import { sceneDimensions } from "./composedProjection.mjs";

export function createWebGLRenderer(surface, T, extent, marks, rig, onFailure) {
  let renderer;
  const geometries = new Set(), materials = new Set();
  const colors = { blue: 0x4e74b4, teal: 0x44877d, amber: 0xc98b47, violet: 0x8065a6, rose: 0xa96476, slate: 0x65768b };
  const theme = getComputedStyle(surface);
  for (const name of Object.keys(colors)) {
    const color = theme.getPropertyValue("--composition-" + name).trim();
    if (/^(?:#[0-9a-f]{3,8}|rgba?\()/i.test(color)) colors[name] = color;
  }
  let observer;
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    renderer?.dispose();
    renderer?.domElement.remove();
  }
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
    if (!context) return null;
    renderer = new T.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    canvas.setAttribute("aria-hidden", "true");
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xfffaf3, 0x8e9bb8, 2.45));
    const key = new T.DirectionalLight(0xfff4e3, 2.2);
    key.position.set(-4, 8, 5);
    scene.add(key);

    const trackedGeometry = geometry => { geometries.add(geometry); return geometry; };
    const trackedMaterial = material => { materials.add(material); return material; };
    const meshMaterial = (color, opacity = 1, finish) => trackedMaterial(new T.MeshStandardMaterial({
      color: colors[color] ?? colors.blue, roughness: finish === "gloss" ? .26 : .69, metalness: finish === "gloss" ? .23 : .05,
      side: T.DoubleSide, transparent: opacity < 1, depthWrite: opacity === 1, opacity,
    }));
    const shapes = new Map([
      ["sphere", () => new T.SphereGeometry(.5, 24, 16)], ["box", () => new T.BoxGeometry(1, 1, 1)],
      ["plane", () => new T.PlaneGeometry(1, 1)], ["cone", () => new T.ConeGeometry(.5, 1, 24)],
      ["cylinder", () => new T.CylinderGeometry(.5, .5, 1, 24)],
      ["torus", () => new T.TorusGeometry(.44, .06, 10, 48)],
    ]);
    const byId = new Map();
    for (const mark of marks) {
      const group = new T.Group();
      group.userData.mark = mark.id;
      (byId.get(mark.parent) ?? scene).add(group);
      byId.set(mark.id, group);
      const shape = shapes.get(mark.shape);
      if (shape) group.add(new T.Mesh(trackedGeometry(shape()), meshMaterial(mark.color, 1, mark.finish)));
      if (solidShapes.has(mark.shape)) {
        const count = mark.curve?.samples ?? mark.points.length;
        const rings = mark.shape === "extrude" ? 2 : count;
        const sides = mark.shape === "extrude" ? count : 24;
        const geometry = trackedGeometry(new T.BufferGeometry());
        geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(rings * sides * 3), 3).setUsage(T.DynamicDrawUsage));
        geometry.setIndex(new T.BufferAttribute(new Uint16Array((rings - 1) * sides * 6 + (sides - 2) * 6), 1).setUsage(T.DynamicDrawUsage));
        const mesh = new T.Mesh(geometry, meshMaterial(mark.color, 1, mark.finish));
        mesh.frustumCulled = false;
        group.add(mesh);
      }
      if (mark.shape === "path" || mark.shape === "polygon") {
        const geometry = trackedGeometry(new T.BufferGeometry());
        const count = mark.curve?.samples ?? mark.points.length;
        geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage));
        const polygon = mark.shape === "polygon";
        if (polygon) geometry.setIndex(new T.BufferAttribute(new Uint16Array((count - 2) * 3), 1).setUsage(T.DynamicDrawUsage));
        const display = polygon ? new T.Mesh(geometry, meshMaterial(mark.color, 1, mark.finish)) :
          new T.Line(geometry, trackedMaterial(new T.LineBasicMaterial({ color: colors[mark.color] ?? colors.blue })));
        display.frustumCulled = false;
        group.add(display);
      }
    }

    const solidRig = rig?.style === "solid";
    const jointGeometry = rig && trackedGeometry(new T.SphereGeometry(1, 18, 12));
    const boneGeometry = rig && trackedGeometry(new T.CylinderGeometry(.5, .5, 1, 18));
    const jointMaterial = rig && meshMaterial(rig.color ?? "teal");
    const joints = new Map(), bones = [];
    if (rig) {
      for (const name of Object.keys(rig.frames[0])) {
        const joint = new T.Mesh(jointGeometry, jointMaterial);
        if (name === "head") joint.scale.setScalar(2.6);
        scene.add(joint);
        joints.set(name, joint);
      }
      for (const _ of rig.links) {
        const bone = new T.Mesh(boneGeometry, jointMaterial);
        scene.add(bone);
        bones.push(bone);
      }
    }

    const camera = new T.OrthographicCamera();
    const raycaster = new T.Raycaster();
    const up = new T.Vector3(0, 1, 0);
    const difference = new T.Vector3();
    const direction = new T.Vector3();
    const midpoint = new T.Vector3();
    const alignment = new T.Quaternion();
    let width, height;
    function project(cameraFrame) {
      const { scale, back, center } = cameraFrame;
      camera.left = -sceneDimensions.width / (2 * scale);
      camera.right = -camera.left;
      camera.top = sceneDimensions.height / (2 * scale);
      camera.bottom = -camera.top;
      const distance = Math.max(extent * 5, sceneDimensions.height / scale * 2);
      camera.near = Math.min(.05, distance / 25);
      camera.far = distance * 3;
      camera.position.set(...back.map((value, i) => value * distance + center[i]));
      camera.lookAt(...center);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }

    function redraw() {
      if (!disposed) renderer.render(scene, camera);
    }

    function resize() {
      const nextWidth = surface.clientWidth || sceneDimensions.width;
      const nextHeight = surface.clientHeight || sceneDimensions.height;
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      renderer.setSize(width, height, false);
    }

    function updateSolid(mark, geometry) {
      const signature = JSON.stringify([mark.points, mark.radius, mark.endRadius, mark.depth]);
      if (geometry.userData.signature === signature) return;
      geometry.userData.signature = signature;
      const { rings, cap } = surfaceRings(mark);
      const positions = rings.flat();
      const position = geometry.getAttribute("position");
      position.array.set(positions.flat());
      position.needsUpdate = true;
      const indices = surfaceSides(rings).flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
      if (cap) {
        const count = rings[0].length;
        const contour = mark.shape === "extrude" ? mark.points.map(([x, y]) => new T.Vector2(x, y)) :
          Array.from({ length: count }, (_, i) => new T.Vector2(Math.cos(i * Math.PI * 2 / count), Math.sin(i * Math.PI * 2 / count)));
        const triangles = T.ShapeUtils.triangulateShape(contour, []);
        const offset = positions.length - count;
        for (const [a, b, c] of triangles) indices.push(c, b, a, offset + a, offset + b, offset + c);
      }
      const index = geometry.getIndex();
      index.array.set(indices);
      index.needsUpdate = true;
      geometry.setDrawRange(0, indices.length);
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }

    function draw(nextMarks, pose, cameraFrame) {
      if (disposed) return;
      project(cameraFrame);
      for (const mark of nextMarks) {
        const group = byId.get(mark.id);
        group.visible = mark.show;
        if (!mark.show) continue;
        group.position.fromArray(mark.at);
        group.scale.fromArray(mark.size);
        group.rotation.set(...mark.rotate.map(angle => angle * Math.PI / 180));
        if (mark.alignment) group.quaternion.premultiply(alignment.fromArray(mark.alignment));
        const material = group.children.find(child => child.material)?.material;
        if (material) {
          material.emissive?.setHex(mark.selected ? 0x234571 : 0x000000);
          const opacity = mark.material ? (mark.material === "glass" ? .42 : 1) * (mark.opacity ?? 1)
            : mark.opacity ?? (mark.shape === "plane" ? .75 : 1);
          if (material.opacity !== opacity) {
            const transparent = opacity < 1;
            if (material.transparent !== transparent) material.needsUpdate = true;
            material.opacity = opacity;
            material.transparent = transparent;
            material.depthWrite = !transparent;
          }
        }
        if (solidShapes.has(mark.shape)) updateSolid(mark, group.children[0].geometry);
        if (mark.shape === "path" || mark.shape === "polygon") {
          const geometry = group.children[0].geometry;
          const position = geometry.getAttribute("position");
          const points = mark.points.flat();
          if (!geometry.userData.ready || points.some((value, i) => position.array[i] !== Math.fround(value))) {
            position.array.set(points);
            position.needsUpdate = true;
            geometry.userData.ready = true;
            if (mark.shape === "polygon") {
              const { coordinates } = polygonPlane(mark.points);
              const contour = coordinates.map(([x, y]) => new T.Vector2(x, y));
              const indices = contour.length ? T.ShapeUtils.triangulateShape(contour, []).flat() : [];
              const buffer = geometry.getIndex();
              buffer.array.set(indices);
              buffer.needsUpdate = true;
              geometry.setDrawRange(0, indices.length);
              geometry.computeVertexNormals();
            }
          }
        }
      }
      if (!pose) {
        for (const joint of joints.values()) joint.visible = false;
        for (const bone of bones) bone.visible = false;
      } else {
        const scale = rig.scale;
        for (const [name, point] of Object.entries(pose.joints)) {
          const joint = joints.get(name);
          joint.visible = true;
          joint.position.fromArray(point);
          const diameter = Math.max(...pose.links.map(([a, b], i) => a === name || b === name ? pose.widths?.[i] ?? .15 : 0));
          const radius = name === "head" ? .32 : solidRig ? Math.max(.075, diameter * .42) : .12;
          joint.scale.setScalar(radius * scale);
        }
        pose.links.forEach(([start, end], index) => {
          const a = joints.get(start).position, b = joints.get(end).position;
          difference.subVectors(b, a);
          const length = difference.length();
          const bone = bones[index];
          bone.visible = length > 1e-5;
          if (!bone.visible) return;
          midpoint.addVectors(a, b).multiplyScalar(.5);
          bone.position.copy(midpoint);
          const width = (solidRig ? pose.widths[index] : .15) * scale;
          bone.scale.set(width, length, width);
          bone.quaternion.setFromUnitVectors(up, direction.copy(difference).normalize());
        });
      }
      resize();
      redraw();
    }
    function pick(x, y, targets, surfaceOnly = false) {
      const bounds = canvas.getBoundingClientRect();
      raycaster.setFromCamera({ x: (x - bounds.left) / bounds.width * 2 - 1, y: 1 - (y - bounds.top) / bounds.height * 2 }, camera);
      for (const { object } of raycaster.intersectObjects(scene.children, true)) {
        let group = object;
        while (group && !group.userData.mark) group = group.parent;
        if (!group || !group.visible) continue;
        if (targets.has(group.userData.mark)) return group.userData.mark;
        if (surfaceOnly && object.material?.depthWrite) return;
      }
    }

    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      dispose();
      onFailure();
    }, { once: true });
    surface.append(canvas);
    observer = new ResizeObserver(() => { if (!disposed) { resize(); redraw(); } });
    observer.observe(surface);
    return { draw, pick, dispose };
  } catch {
    dispose();
    return null;
  }
}
