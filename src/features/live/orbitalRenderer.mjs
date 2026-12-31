import * as T from "three";

// A survey craft over a gas giant. Camera framing adapts to the viewport,
// geometry is rendered on demand and the navigation works before WebGL loads.
export function mountOrbit(viewport, chapter) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, 1, .1, 110);
  camera.position.z = 12;
  const objects = new Set();
  const material = (color, metalness = .2) => new T.MeshStandardMaterial({ color, metalness, roughness: .46 });
  function mesh(parent, geometry, surface, x=0, y=0, z=0) {
    objects.add(geometry);
    objects.add(surface);
    const item = new T.Mesh(geometry, surface);
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }
  const lamp = new T.DirectionalLight(0xffe4bd, 3.45);
  lamp.position.set(-7,6,1);
  scene.add(lamp, new T.HemisphereLight(0xadccf3, 0x172037, .56));
  const rim = new T.DirectionalLight(0x81c7ff, 2);
  rim.position.set(4,0,-3);
  scene.add(rim);

  const texture = document.createElement("canvas");
  texture.width=768; texture.height=384;
  const ctx=texture.getContext("2d");
  const pixels=ctx.createImageData(texture.width,texture.height);
  const palette = [205,186,167];
  for(let y=0;y<texture.height;y++) for(let x=0;x<texture.width;x++) {
    const lon=x*2*Math.PI/texture.width;
    const swirl = y + 4*Math.sin(3*lon+y*.023) + 2*Math.sin(8*lon-y*.06) + Math.sin(16*lon+y*.05);
    const belts = .69 + .14*Math.sin(swirl*.083) + .09*Math.sin(swirl*.215) + .04*Math.sin(swirl*.91);
    const offset=(y*texture.width+x)*4;
    for(let ch=0;ch<3;ch++) pixels.data[offset+ch]=palette[ch]*belts + 33*Math.max(0,Math.sin(swirl*.096));
    pixels.data[offset+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const map = new T.CanvasTexture(texture);
  map.colorSpace=T.SRGBColorSpace;
  objects.add(map);
  const world=mesh(scene,new T.SphereGeometry(4.5,96,64),new T.MeshStandardMaterial({map,roughness:1}),3.2,-2.7,-4.2);
  world.rotation.z=.26;
  const haze = mesh(world,new T.SphereGeometry(4.58,80,48),new T.ShaderMaterial({
    vertexShader: `varying vec3 n; varying vec3 eye; void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);eye=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec3 n; varying vec3 eye; void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(eye))),4.);gl_FragColor=vec4(.66,.80,1.,edge*.32);}`,
    transparent:true,depthWrite:false,
  }));
  haze.renderOrder=1;
  const rings=new T.Group();
  {
    world.add(rings); rings.rotation.set(1.19,.18,-.32);
    for(const [inside,outside,opacity] of [[5.35,5.64,.18],[5.69,6.31,.45],[6.35,6.48,.32],[6.57,6.93,.21]]){
      mesh(rings,new T.RingGeometry(inside,outside,160),
        new T.MeshBasicMaterial({color:0xd9c9ad,transparent:true,opacity,side:T.DoubleSide,depthWrite:false}));
    }
  }
  mesh(scene,new T.IcosahedronGeometry(.37,3),material(0x9ca4b3,0),-3,1.7,-10);
  const craft = new T.Group();
  scene.add(craft);
  const ivory=material(0xe7ddd1,.46), foil=material(0xba894d,.55), black=material(0x293740,.55);
  const panel=material(0x193957,.45), bus=material(0x8aabc1,.65);
  const box=(w,h,z)=>new T.BoxGeometry(w,h,z);
  mesh(craft,new T.CylinderGeometry(.32,.38,.77,8),foil).rotation.z=Math.PI/2;
  mesh(craft,box(.39,.43,.56),ivory,.17,.18,0);
  for(const side of [-1,1]){
    mesh(craft,box(.14,.07,.52),bus,0,0,side*.49);
    for(let row=0;row<3;row++){
      const z=side*(.88+row*.52);
      mesh(craft,box(1.06,.044,.49),black,0,0,z);
      for(let cell=0;cell<6;cell++)
        mesh(craft,box(.155,.025,.45),panel,-.435+cell*.174,.036,z);
    }
  }
  const dish=new T.Group();
  craft.add(dish); dish.position.set(-.42,.2,0); dish.rotation.z=.82;
  mesh(dish,new T.CylinderGeometry(.045,.09,.48,10),bus,0,.18);
  mesh(dish,new T.LatheGeometry([new T.Vector2(.012,0),new T.Vector2(.13,.016),new T.Vector2(.28,.07),new T.Vector2(.47,.20)],48),
    new T.MeshStandardMaterial({color:0xf2e7d6,metalness:.42,roughness:.38,side:T.DoubleSide}),0,.38);
  mesh(dish,new T.CylinderGeometry(.012,.02,.34,8),black,0,.55);
  mesh(dish,new T.SphereGeometry(.045,12,8),ivory,0,.73);
  // Foil collars, thruster nozzles, radiator and a twin optical instrument.
  for(const side of [-1,1]){
    mesh(craft,new T.CylinderGeometry(.335,.335,.045,8),ivory,.33*side,0,0).rotation.z=Math.PI/2;
    mesh(craft,new T.CylinderGeometry(.058,.11,.17,12),black,.48,side*.18,0).rotation.z=-Math.PI/2;
    mesh(craft,new T.CylinderGeometry(.083,.095,.28,18),ivory,-.20,.27,side*.23).rotation.z=.24;
  }
  for(let i=0;i<6;i++) mesh(craft,box(.036,.015,.37),black,-.01+.063*i,.404,0);
  craft.rotation.set(.22,-.64,-.26);
  const starGeometry=new T.BufferGeometry();
  const coords=[];
  let seed=913;
  const rand=()=>((seed=(seed*16807)%2147483647)/2147483647);
  for(let i=0;i<450;i++) coords.push((rand()-.5)*72,(rand()-.5)*30,-15-rand()*18);
  starGeometry.setAttribute("position",new T.Float32BufferAttribute(coords,3));
  const starlight=new T.PointsMaterial({size:.045,color:0xdae4f7});
  objects.add(starGeometry); objects.add(starlight);
  scene.add(new T.Points(starGeometry,starlight));
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let frame=0, target=0, angle=0;
  function draw(){
    frame=0;
    angle+=(target-angle)*.18;
    craft.rotation.y=-.64+angle;
    renderer.render(scene,camera);
    if(Math.abs(angle-target)>.002) frame=requestAnimationFrame(draw);
  }
  function resize(){
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();
    craft.position.set(Math.min(camera.aspect*.4,.85),.30,2.3);
    craft.scale.setScalar(camera.aspect<1.8?.92:1.4);
    world.position.x=Math.min(8.4,camera.aspect*1.70);
    world.position.y=-3.35;
    if(!frame)draw();
  }
  function aim(event){
    target=event && !reduce.matches && document.documentElement.dataset.workspaceMotion!=="reduced"
      ? ((event.clientX-viewport.getBoundingClientRect().left)/viewport.clientWidth-.5)*.34 : 0;
    if(!frame)frame=requestAnimationFrame(draw);
  }
  const reset=()=>aim(null);
  viewport.append(renderer.domElement);
  const observer=new ResizeObserver(resize); observer.observe(viewport);
  viewport.addEventListener("pointermove",aim); viewport.addEventListener("pointerleave",reset);
  function selectChapter(index) {
    const tint = [0xffe4c9,0xb7edff,0xffc99c,0xd1d7ff][index%4];
    world.material.color.setHex(tint);
    rings.visible=index%3!==1;
    if(!frame) draw();
  }
  resize();
  selectChapter(chapter);
  function dispose(){
    cancelAnimationFrame(frame); observer.disconnect();
    viewport.removeEventListener("pointermove",aim); viewport.removeEventListener("pointerleave",reset);
    for(const resource of objects)resource.dispose();
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  }
  return {selectChapter,dispose};
}
