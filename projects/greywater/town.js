import { facadeScans } from './facade-textures.js';
import { townPalette } from './palette.js';
import * as T from 'three';
import { createRiver } from './river.js';
import { createHandling } from './handling.js';
import { buildModelHome } from './home.js';
import { loadFurnishings } from './interiors.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { attach } from '../mercy-moving/vendor/fps-controls.js';
import { loadTownMaterials } from '../mercy-moving/materials.js';
import { buildBuilding, material } from './buildings.js';
import { makeStreets } from './streets.js';
import { roadAsphalt,trailAsphalt,brushedConcrete } from './paving-textures.js';
import { banks, bounds, parking, townPlan } from './plan.js';

const seedValue = Number(new URLSearchParams(location.search).get('seed') || '39');
const seed = Number.isFinite(seedValue) ? seedValue >>> 0 : 39;
const status = document.querySelector('#status');
const use = document.querySelector('#use');
const progress = document.querySelector('#visited');
const map = document.querySelector('#map');
const mapButton = document.querySelector('#map-button');

function startMap(lots) {
  const ctx=map.getContext('2d'), margin=18, width=map.width-margin*2, height=map.height-margin*2;
  const x=v=>margin+(v-bounds.minX)/(bounds.maxX-bounds.minX)*width;
  const z=v=>margin+(v-bounds.minZ)/(bounds.maxZ-bounds.minZ)*height;
  return (position, visited)=>{
    ctx.fillStyle='#252c28';
    ctx.fillRect(0,0,map.width,map.height);
    ctx.fillStyle='#4c646c';
    ctx.fillRect(x(banks[0]),0,x(banks[1])-x(banks[0]),map.height);
    ctx.strokeStyle='#7b8076';
    ctx.lineWidth=7;
    for(const [a,b,c,d] of [[-84,0,95,0],[-48,-55,-48,55],[76,-55,76,55],[-84,34,22,34]]){
      ctx.beginPath();ctx.moveTo(x(a),z(b));ctx.lineTo(x(c),z(d));ctx.stroke();
    }
    for(const b of lots){
      ctx.fillStyle=visited.has(b.id)?'#c4ac7a':b.kind==='cedar'?'#9d9c83':'#7b8c7d';
      ctx.fillRect(x(b.x-b.width/2),z(b.z-b.depth/2),x(b.x+b.width/2)-x(b.x-b.width/2),z(b.z+b.depth/2)-z(b.z-b.depth/2));
    }
    ctx.fillStyle='#fdf3d9';
    ctx.beginPath();ctx.arc(x(position.x),z(position.z),4,0,2*Math.PI);ctx.fill();
  };
}

async function parkedCars(scene) {
  const loader = new GLTFLoader();
  const bodyColors = ['#536268', '#978d74', '#69433a', '#737d74'];
  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = contactCanvas.height = 64;
  const ctx = contactCanvas.getContext('2d');
  const shade = ctx.createRadialGradient(32,32,9,32,32,31);
  shade.addColorStop(0,'#1b201cd9');
  shade.addColorStop(1,'#1b201c00');
  ctx.fillStyle = shade;
  ctx.fillRect(0,0,64,64);
  const shadowMat = new T.MeshBasicMaterial({ map:new T.CanvasTexture(contactCanvas), transparent:true, depthWrite:false });
  return Promise.all(parking.map(async ({ x,z,style }, i) => {
    const { scene: model } = await loader.loadAsync(new URL(`../../parts/grab3d/g3-1990s-${style}.glb`, import.meta.url).href);
    model.traverse(mesh => {
      if (!mesh.isMesh) return;
      const finish = mat => {
        if (!mat.name.includes('_body_pbr')) return mat;
        const muted = mat.clone();
        muted.color.set(bodyColors[i]);
        muted.roughness = Math.max(.46, muted.roughness);
        return muted;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(finish) : finish(mesh.material);
    });
    const holder = new T.Group();
    holder.rotation.y = Math.sign(z) * Math.PI / 2;
    holder.add(model);
    let box = new T.Box3().setFromObject(holder);
    const width = box.max.z - box.min.z;
    if (width > 2) {
      holder.scale.setScalar(2 / width);
      box = new T.Box3().setFromObject(holder);
    }
    const center = box.getCenter(new T.Vector3());
    holder.position.set(x-center.x,.012-box.min.y,z-center.z);
    scene.add(holder);
    const dimensions = box.getSize(new T.Vector3());
    const contact = new T.Mesh(new T.PlaneGeometry(dimensions.x*1.14,dimensions.z*1.23), shadowMat);
    contact.position.set(x,.021,z);
    contact.rotation.x=-Math.PI/2;
    scene.add(contact);
    return {x,z,halfLength:dimensions.x/2,halfWidth:dimensions.z/2,height:dimensions.y};
  }));
}

async function start() {
  const lots=townPlan(seed);
  const scene=new T.Scene();
  const fog='#969f99';
  const sky=new T.Mesh(new T.SphereGeometry(270,24,12),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:'varying vec3 skyPoint; void main(){skyPoint=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 skyPoint;
      void main() {
        vec3 d=normalize(skyPoint);
        float height=max(d.y,0.);
        float clouds=sin(d.x*6.+d.z*5.)*.028+sin(d.z*14.+sin(d.x*8.))*.018;
        vec3 edge=vec3(.32,.36,.345);
        vec3 top=vec3(.194,.248,.256)+clouds;
        gl_FragColor=vec4(mix(edge,top,smoothstep(.03,.64,height)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);
  scene.fog=new T.FogExp2(fog,.0145);
  scene.add(new T.HemisphereLight('#c3d0d3','#6b665a',1.19));
  const daylight=new T.DirectionalLight('#d1d7d2',.77);
  daylight.position.set(-45,69,-36);
  scene.add(daylight);
  const blue=new T.DirectionalLight('#bac9cc',.23);
  blue.position.set(67,19,55);
  scene.add(blue);

  const textureLoader = new T.TextureLoader();
  const modelLoader = new GLTFLoader();
  const [atlas, roads, lawn, lawnNormal, spruce, birch, furnish, road, wornRoad, sidewalk, buildingScans]=await Promise.all([
    loadTownMaterials(new URL('../mercy-moving/assets/town-materials-v2.png',import.meta.url).href),
    fetch(new URL('roads.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Road mesh unavailable');return r.json();}),
    textureLoader.loadAsync(new URL('../../parts/haven/ph-hotel-lawn-color.jpg',import.meta.url).href),
    textureLoader.loadAsync(new URL('../../parts/haven/ph-hotel-lawn-normal.jpg',import.meta.url).href),
    modelLoader.loadAsync(new URL('../../parts/hearthwild/norway-spruce.glb', import.meta.url).href),
    modelLoader.loadAsync(new URL('../../parts/hearthwild/silver-birch.glb', import.meta.url).href),
    loadFurnishings({home:true}),
    roadAsphalt(),trailAsphalt(),brushedConcrete(),facadeScans(),
  ]);
  const { streetObstacles,contactSurfaces }=makeStreets(scene,roads,atlas,lots,seed,{ lawn,lawnNormal,spruce:spruce.scene,birch:birch.scene },{road,wornRoad,sidewalk});
  const cars=await parkedCars(scene);
  const river=createRiver(scene,furnish,seed);
  streetObstacles.push({x:river.relay.position.x,z:river.relay.position.z,radius:.35});
  for (const [x,z] of [[-29,-5.37],[-10,-5.37],[22,-5.37]]) {
    const lamp=new T.PointLight('#e1bd82',26,11);
    lamp.position.set(x,6.27,z);
    scene.add(lamp);
  }
  const palette=townPalette(atlas,buildingScans,sidewalk);
  const buildings=lots.map(lot=>{
    const house=lot.residential?buildModelHome(lot,palette,furnish):buildBuilding(lot,palette,furnish);
    house.root.position.set(lot.x,0,lot.z);
    house.root.rotation.y=lot.side>0?0:Math.PI;
    scene.add(house.root);
    return {...house,lot};
  });
  const homes=buildings.filter(building=>building.lot.residential);
  const looseItems=homes.flatMap(home=>home.items.map(item=>({item,home})));
  looseItems.push(...river.items.map(item=>({item})));
  const visited=new Set();
  const inRange=(b,x,z,margin)=>Math.abs(x-b.lot.x)<b.lot.width/2+margin&&Math.abs(z-b.lot.z)<b.lot.depth/2+margin;
  const local=(b,x,z)=>({x:(x-b.lot.x)*b.lot.side,z:(z-b.lot.z)*b.lot.side});
  function heightAt(x,z,y=0) {
    return Math.max(0,...buildings.filter(b=>inRange(b,x,z,6)).map(b=>{
      const p=local(b,x,z);
      return b.heightAt(p.x,p.z,y);
    }));
  }
  function blocked(x,z,y=.28) {
    if(x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ) return true;
    if(x>banks[0]-.32&&x<banks[1]+.32&&Math.abs(z)>7.12) return true;
    if(cars.some(car=>Math.abs(car.x-x)<car.halfLength+.22&&Math.abs(car.z-z)<car.halfWidth+.22))return true;
    if(streetObstacles.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+.26))return true;
    return buildings.some(b=>{
      if(!inRange(b,x,z,.45))return false;
      const p=local(b,x,z);
      return b.blocked(p.x,p.z,y);
    });
  }
  function move(p,dx,dz) {
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.082));
    p.floorY??=heightAt(p.x,p.z);
    function step(x,z) {
      if(blocked(x,z,p.floorY))return;
      const y=heightAt(x,z,p.floorY);
      if(Math.abs(y-p.floorY)>=.175)return;
      p.x=x;p.z=z;p.floorY=y;
    }
    for(let i=0;i<steps;i++){
      step(p.x+dx/steps,p.z);
      step(p.x,p.z+dz/steps);
    }
  }

  function nearDoor(p) {
    if(p.floorY>1.10)return;
    for(const b of buildings){
      if(!inRange(b,p.x,p.z,1.6))continue;
      const position=local(b,p.x,p.z);
      const door=b.nearbyDoor(position);
      if(door)return { b, position, door };
    }
  }
  const locationOptions=new URLSearchParams(location.search);
  const showHome=locationOptions.has('home'), showRiver=locationOptions.has('river');
  const modelHome=buildings.find(building=>building.lot.modelHome);
  const camera=new T.PerspectiveCamera(65,1,.055,310);
  if(showRiver)camera.position.set(24.23,1.67,6.45);
  else if(showHome)camera.position.set(modelHome.lot.x,1.67,modelHome.lot.z-modelHome.lot.depth/2-3.8);
  else camera.position.set(-39,1.67,-3.2);
  camera.rotation.order='YXZ';
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  scene.add(camera);
  const handling=await createHandling(scene,camera,homes,{surfaces:[...contactSurfaces,river.relay],cars});
  handling.update(1/30);
  for(const item of river.items){
    const p=item.root.position;
    p.y=(handling.surfaceY(p.x,p.z)??0)+.014;
    handling.activate(item);
  }
  for(const home of homes)home.batchShell();
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.07;
  document.body.append(renderer.domElement);
  const itemRay=new T.Raycaster(), aim=new T.Vector3(), target=new T.Vector3(), itemLine=new T.Vector3();
  const inventory=new Map();
  const bag=document.querySelector('#inventory');
  const bagButton=document.querySelector('#inventory-button');
  const bagItems=document.querySelector('#inventory-items');
  function pickedItem() {
    if(handling.held)return;
    const p=camera.position;
    const nearby=homes.find(home=>inRange(home,p.x,p.z,.3));
    camera.getWorldDirection(aim);
    for(const {item,home} of looseItems) {
      item.root.getWorldPosition(target);
      target.y+=item.offset;
      itemLine.copy(target).sub(p);
      const distance=itemLine.length();
      if(distance>1.85||distance<.005||aim.dot(itemLine)/distance<.977)continue;
      itemRay.set(p,itemLine.normalize());
      itemRay.far=distance;
      const hit=itemRay.intersectObject((nearby??home)?.root??scene,true)[0];
      if(hit){
        let mesh=hit.object;
        while(mesh&&mesh!==item.root)mesh=mesh.parent;
        if(!mesh&&hit.distance<distance-.09)continue;
      }
      return item;
    }
  }
  function updateInventory() {
    bagButton.textContent=`Inventory (${inventory.size}) [I]`;
    bagItems.replaceChildren(...[...inventory.values()].map(item=>{
      const row=document.createElement('li');row.textContent=item;return row;
    }));
    document.querySelector('#inventory-empty').hidden=inventory.size>0;
  }
  function toggleBag() {
    bag.hidden=!bag.hidden;
    bagButton.setAttribute('aria-expanded',String(!bag.hidden));
  }
  function aimedSwitch() {
    camera.getWorldDirection(aim);
    const home=homes.find(home=>inRange(home,camera.position.x,camera.position.z,.05));
    if(!home)return;
    for(const control of home.switchesAt){
      home.root.localToWorld(target.copy(control.position));
      itemLine.copy(target).sub(camera.position);
      const distance=itemLine.length();
      if(distance>.98||distance<.02||aim.dot(itemLine)/distance<.992)continue;
      itemRay.set(camera.position,itemLine.normalize());
      itemRay.far=distance+.015;
      const hit=itemRay.intersectObject(home.root,true)[0];
      if(hit&&(hit.object===control.plate||hit.object===control.lever))return {home,control};
    }
  }
  function release(throwing) {
    if(!(throwing?handling.throw():handling.drop()))return false;
    inventory.clear();
    updateInventory();
    return true;
  }
  function aimedRelay() {
    itemLine.copy(river.interactAt).sub(camera.position);
    const range=itemLine.length();
    return range>.02&&range<1.77&&camera.getWorldDirection(aim).dot(itemLine)/range>.91;
  }
  function interact() {
    river.startAudio();
    if(aimedRelay()){
      river.toggle();
      return;
    }
    const aimed=aimedSwitch();
    if(aimed){
      aimed.home.toggleSwitch(aimed.control);
      roomLast=undefined;
      return;
    }
    if(release(false))return;
    const item=pickedItem();
    if(item){
      inventory.set(item.id,item.name);
      handling.grab(item);
      updateInventory();
      document.querySelector('#pickup-status').textContent=`Holding ${item.name.toLowerCase()}.`;
      return;
    }
    const active=nearDoor(camera.position);
    if(active)active.b.interact(active.position);
  }
  const controls=attach(renderer.domElement,{onInteract:interact});
  controls.setLook(showRiver?Math.PI:showHome?Math.PI:-Math.PI/2,showRiver?-.33:.015);
  bagButton.addEventListener('click',toggleBag);
  const canvas = renderer.domElement;
  const instructions = document.querySelector('#controls');
  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', e=>{
    if(e.button===2&&document.pointerLockElement===canvas)release(true);
  });
  canvas.addEventListener('click', () => {
    river.startAudio();
    canvas.focus({ preventScroll:true });
    if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) void controls.lock();
  });
  document.addEventListener('pointerlockchange', () => {
    controls.clear();
    instructions.textContent = document.pointerLockElement === canvas
      ? 'WASD walk · Shift run · E use · Q throw · Esc release cursor'
      : 'WASD walk · Click to capture mouse · E use';
  });
  use.addEventListener('click',interact);
  const drawMap=startMap(lots);
  const toggleMap=()=>{map.hidden=!map.hidden;mapButton.setAttribute('aria-expanded',String(!map.hidden));};
  mapButton.addEventListener('click',toggleMap);
  addEventListener('keydown',e=>{
    if(e.repeat)return;
    if(e.code==='KeyM')toggleMap();
    if(e.code==='KeyI')toggleBag();
    if(e.code==='KeyQ')release(true);
  });
  function resize(){
    renderer.setSize(innerWidth,innerHeight);
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize',resize);
  resize();

  const indoorLamps=[new T.PointLight('#f5e4c8',0,7),new T.PointLight('#f5e4c8',0,7)];
  scene.add(...indoorLamps);
  let insideLast, roomLast, doorLast, lastCount=-1;
  const clock=new T.Clock();
  renderer.setAnimationLoop(()=>{
    const dt=Math.min(clock.getDelta(),.08), input=controls.input;
    const p=camera.position, speed=(input.run?5.4:3.3)*dt/Math.max(1,Math.hypot(input.x,input.z));
    move(p,input.x*speed,input.z*speed);
    river.update(dt,p,handling);
    handling.update(dt);
    p.y=T.MathUtils.damp(p.y,p.floorY+1.67,18,dt);
    camera.rotation.set(input.pitch,input.yaw,0);
    const inside=buildings.find(b=>Math.abs(b.lot.x-p.x)<b.lot.width/2-.14&&Math.abs(b.lot.z-p.z)<b.lot.depth/2-.19);
    const pLocal=inside?local(inside,p.x,p.z):null;
    const room=inside?.roomAt?.(pLocal.x,pLocal.z,p.floorY);
    if(inside!==insideLast||room!==roomLast){
      if(insideLast?.mirror)insideLast.mirror.visible=false;
      insideLast=inside;roomLast=room;
      if(inside)visited.add(inside.lot.id);
      if(inside?.mirror)inside.mirror.visible=room==='Bathroom';
      const circuit=room==='Dining room'?'Living room':room;
      const lightsOn=inside?.lightsOn?.get(circuit)!==false;
      const nearbyLights=inside?.lot.residential?[...inside.lightPositions].sort((a,b)=>
        Math.hypot(a.x-pLocal.x,a.z-pLocal.z)-Math.hypot(b.x-pLocal.x,b.z-pLocal.z)):inside?.lightPositions;
      indoorLamps.forEach((light,i)=>{
        const pos=room==='Upstairs'?new T.Vector3(i?2.8:-2.4,5.31,i?2.0:-2.1):nearbyLights?.[i]??new T.Vector3(i?2:-2,2.73,i?1.9:-1.7);
        light.intensity=inside&&lightsOn?(inside.lot.kind==='mill'?8:15):0;
        if(inside)light.position.copy(inside.root.localToWorld(pos.clone()));
      });
      status.textContent=inside?`${inside.lot.name} · ${room??inside.lot.address}`:'Grand Avenue · Greywater';
    }
    if(visited.size!==lastCount){lastCount=visited.size;progress.textContent=`${lastCount} / ${lots.length} buildings entered`;}
    const active=nearDoor(p);
    const item=pickedItem();
    const aimed=aimedSwitch();
    const label=aimedRelay()?`Turn bridge relay ${river.online?'off':'on'} [E]`:aimed?`Turn ${aimed.home.lightsOn.get(aimed.control.name)?'off':'on'} ${aimed.control.name.toLowerCase()} light [E]`
      :handling.held?'Drop [E] · Throw [Q]':item?`Pick up ${item.name.toLowerCase()} [E]`:active?`${active.door.angle?'Close':'Open'} ${active.door.id??active.b.lot.name} [E]`:'';
    if(label!==doorLast){
      use.hidden=!label;
      use.textContent=label;
      doorLast=label;
    }
    if(!map.hidden)drawMap(p,visited);
    sky.position.copy(camera.position);
    renderer.render(scene,camera);
  });
  status.textContent='Grand Avenue · Greywater';
  document.querySelector('#loading').hidden=true;
  // Dev verification uses the exact colliders and door handlers used by the player.
  if(new URLSearchParams(location.search).has('check')) window.greywater={buildings,move,nearDoor,heightAt,blocked,camera,renderer,cars,inventory,controls,handling,indoorLamps,river};
}

start().catch(error=>{
  status.textContent=error.message;
  document.querySelector('#loading').hidden=true;
  console.error(error);
});
