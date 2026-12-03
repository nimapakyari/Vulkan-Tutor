import { sceneDimensions } from "./composedProjection.mjs";

export function createWebGLRenderer(surface, T, extent, marks, rig, onFailure) {
  let renderer;
  const geometries = new Set(), materials = new Set();
  const colors = { blue: 0x4e74b4, teal: 0x44877d, amber: 0xc98b47, violet: 0x8065a6, rose: 0xa96476, slate: 0x65768b };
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
    const meshMaterial = (color, opacity = 1) => trackedMaterial(new T.MeshStandardMaterial({
      color: colors[color] ?? colors.blue, roughness: .69, metalness: .08,
      side: T.DoubleSide, transparent: opacity < 1, opacity,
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
      if (shape) group.add(new T.Mesh(trackedGeometry(shape()), meshMaterial(mark.color, mark.shape === "plane" ? .75 : 1)));
      if (mark.shape === "path" || mark.shape === "polygon") {
        const geometry = trackedGeometry(new T.BufferGeometry());
        const count = mark.curve?.samples ?? mark.points.length;
        geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage));
        const polygon = mark.shape === "polygon";
        if (polygon) geometry.setIndex(new T.BufferAttribute(new Uint16Array((count - 2) * 3), 1).setUsage(T.DynamicDrawUsage));
        const display = polygon ? new T.Mesh(geometry, meshMaterial(mark.color)) :
          new T.Line(geometry, trackedMaterial(new T.LineBasicMaterial({ color: colors[mark.color] ?? colors.blue })));
        display.frustumCulled = false;
        group.add(display);
      }
    }

    const jointGeometry = rig && trackedGeometry(new T.SphereGeometry(.12, 14, 10));
    const boneGeometry = rig && trackedGeometry(new T.CylinderGeometry(.075, .075, 1, 12));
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
    let width, height;
    function project(cameraFrame) {
      const { scale, back } = cameraFrame;
      camera.left = -sceneDimensions.width / (2 * scale);
      camera.right = -camera.left;
      camera.top = sceneDimensions.height / (2 * scale);
      camera.bottom = -camera.top;
      camera.near = .05;
      camera.far = extent * 16;
      camera.position.fromArray(back).multiplyScalar(extent * 5);
      camera.lookAt(0, 0, 0);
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

    function draw(nextMarks, pose, cameraFrame) {
      if (disposed) return;
      project(cameraFrame);
      for (const mark of nextMarks) {
        const group = byId.get(mark.id);
        group.visible = mark.show;
        group.position.fromArray(mark.at);
        group.scale.fromArray(mark.size);
        group.rotation.set(...mark.rotate.map(angle => angle * Math.PI / 180));
        const material = group.children.find(child => child.isMesh)?.material;
        if (material) material.emissive.setHex(mark.selected ? 0x234571 : 0x000000);
        if (mark.shape === "path" || mark.shape === "polygon") {
          const geometry = group.children[0].geometry;
          const position = geometry.getAttribute("position");
          const points = mark.points.flat();
          if (!geometry.userData.ready || points.some((value, i) => position.array[i] !== Math.fround(value))) {
            position.array.set(points);
            position.needsUpdate = true;
            geometry.userData.ready = true;
            if (mark.shape === "polygon") {
              const contour = mark.points.map(([x, y]) => new T.Vector2(x, y));
              const indices = T.ShapeUtils.triangulateShape(contour, []).flat();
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
          joint.scale.setScalar((name === "head" ? 2.6 : 1) * scale);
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
          bone.scale.set(scale, length, scale);
          bone.quaternion.setFromUnitVectors(up, direction.copy(difference).normalize());
        });
      }
      resize();
      redraw();
    }
    function pick(x, y, targets) {
      const bounds = canvas.getBoundingClientRect();
      raycaster.setFromCamera({ x: (x - bounds.left) / bounds.width * 2 - 1, y: 1 - (y - bounds.top) / bounds.height * 2 }, camera);
      for (const { object } of raycaster.intersectObjects(scene.children, true)) {
        let group = object;
        while (group && !group.userData.mark) group = group.parent;
        if (group && targets.has(group.userData.mark) && group.visible) return group.userData.mark;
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
