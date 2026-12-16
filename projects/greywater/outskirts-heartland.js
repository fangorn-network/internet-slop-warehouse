import * as T from 'three';
import { loadLibrary } from '../roadside-inn/assets.js';
import { buildWorld, FLOOR2 } from '../roadside-inn/world.js';
import { material, sign } from './buildings.js';

const silent = new Proxy({}, {get:()=>()=>{}});
let library;

export function warmHeartland() {
  library ??= loadLibrary(()=>{},{skies:false,people:false,embedded:true}).then(lib=>{
    for (const entry of lib.models.values()) entry.scene.traverse(mesh=>{
      if (!mesh.isMesh) return;
      mesh.geometry.userData.shared=true;
      for (const mat of [mesh.material].flat()) {
        mat.userData.shared=true;
        if (mat.map) mat.map.userData.shared=true;
      }
    });
    for (const maps of Object.values(lib.maps)) for (const map of Object.values(maps)) map.userData.shared=true;
    return lib;
  }).catch(error=>{library=undefined;throw error;});
  return library;
}

function slab(root,mat,x,z,width,depth,y=.018) {
  const mesh=new T.Mesh(new T.PlaneGeometry(width,depth).rotateX(-Math.PI/2),mat);
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}

export function makeHeartland(lib,terrain,callbacks,guest) {
  const root=new T.Group();
  root.name='Heartland Inn Express';
  const bag=new Set();
  const game={
    tvs:[], traffic:[], flags:guest, sound:silent,
    has:id=>id==='key card'?Boolean(guest.key):bag.has(id),
    take:id=>bag.delete(id),
    give:id=>bag.add(id),
    say:callbacks.say,
    event(id) {
      if (id==='sleep') callbacks.sleep();
    },
    vend() { callbacks.say('The vending machine hums quietly.'); },
    checkIn() {
      guest.key=true;
      callbacks.say('A key card is waiting in the tray. Room 212, second floor.');
      callbacks.changed();
    },
  };
  const world=buildWorld(root,lib,game,{outside:false,people:false,station:false});
  const local={x:0,y:0,z:0,pos:new T.Vector3()};
  const origin={x:terrain.ox-3,y:terrain.base,z:terrain.oz-16};
  const localPoint=(x,z,y)=>({x:x-origin.x,z:z-origin.z,y:y-origin.y});
  const bounds={x0:-24.5,x1:30.5,z0:-9.5,z1:9.5};
  const onApron = p=>Math.abs(p.x-3)<=25.75 && p.z>=14.2 && p.z<=33.80;
  const inside = p=>p.x>=bounds.x0 && p.x<=bounds.x1 && p.z>=bounds.z0 && p.z<=bounds.z1 && p.y<6.4;
  const asphalt=lib.surface('asphalt',{repeat:[4.7,2.1],color:'#5b5a53'});
  const paint=material('#b4ae96');
  slab(root,asphalt,3,24.0,51.5,19.6);
  slab(root,asphalt,3,12.15,38,5.5,.014);
  for (let x=-19;x<26;x+=3.2) {
    slab(root,paint,x,24.8,.044,4.48,.034);
  }

  const poleMat=material('#424a44',.73);
  for (const x of [-14.4,21.9]) {
    const pole=new T.Mesh(new T.CylinderGeometry(.075,.12,5.8,9),poleMat);
    pole.position.set(x,2.9,22.4);
    root.add(pole);
    const light = new T.PointLight('#e5c790',36,22,1.35);
    light.position.set(x,5.62,22.4);
    root.add(light);
    const cap=new T.Mesh(new T.BoxGeometry(.74,.17,.43),poleMat);
    cap.position.set(x,5.77,22.4);
    root.add(cap);
  }
  const vacancy=sign('HEARTLAND INN',3.35,1.08,'#224966',{double:true,subtitle:'VACANCY · BREAKFAST'});
  vacancy.position.set(21.6,3.25,24.1);
  root.add(vacancy);
  const post=new T.Mesh(new T.CylinderGeometry(.078,.1,3.1,8),poleMat);
  post.position.set(21.6,1.55,24.1);
  root.add(post);

  function fixture(x,y,z,label,use,r=1.6) {
    return {pos:new T.Vector3(x,y,z),label:()=>label,use,r};
  }
  const own=[
    fixture(-7.65,1.05,-2.21,'Take the key to Room 212',()=>game.checkIn()),
    fixture(3.4,1.04,-7.91,'Refill bottles',callbacks.fill),
    fixture(-2.25,1.0,-7.74,'Have breakfast',callbacks.eat),
    fixture(4.20,.88,6.5,'Warm up in the lounge',callbacks.warm),
  ];
  const labels=new Set(['Tap key card','Room 212','Close door','Door','Open door',
    'Lie down','Call elevator','Pool door (tap key)','Pool door']);
  const supported=world.interact.filter(item=>item.pos);
  root.position.set(origin.x,origin.y,origin.z);

  function floors(p) {
    if (p.z<bounds.z0-.22 || p.z>bounds.z1+.22 || p.x<bounds.x0-.22 || p.x>bounds.x1+.22) return [];
    return world.surfaces.filter(s=>p.x>=s.x0 && p.x<=s.x1 && p.z>=s.z0 && p.z<=s.z1)
      .map(s=>typeof s.y==='function'?s.y(p.x,p.z):s.y);
  }
  function solids(p) {
    if (p.z<bounds.z0-.4 || p.z>bounds.z1+.4 || p.x<bounds.x0-.4 || p.x>bounds.x1+.4) return [];
    return world.colliders.filter(s=>!s.on || s.on());
  }
  function nearby(p) {
    let target, best=Infinity;
    Object.assign(local,p);
    local.pos.set(p.x,p.y+1.65,p.z);
    for (const source of [own,supported]) for (const item of source) {
      const y=item.dynamicY?.()??item.pos.y;
      const d=Math.hypot(p.x-item.pos.x,p.y+1.0-y,p.z-item.pos.z);
      if (d>=item.r || d>=best) continue;
      if (source===supported && !labels.has(item.label())) continue;
      if (item.when && !item.when(local)) continue;
      target=item;
      best=d;
    }
    return target;
  }
  let clock=0, morning;
  const cab=world.elevator;
  function aboard(p) {
    return p.x>6.65 && p.x<8.85 && p.z>-4.40 && p.z<-1.07 && Math.abs(p.y-cab.y)<.24;
  }
  function update(dt,player,time) {
    clock+=dt;
    const {x,y,z}=localPoint(player.x,player.z,player.y);
    Object.assign(local,{x,y,z});
    local.pos.set(x,y+1,z);
    const riding=aboard(local);
    for (const updater of world.updaters) updater(dt,clock,local);
    if (riding) player.y=origin.y+cab.y;
    const newMorning=time>=6 && time<11;
    if (newMorning!==morning) {
      world.setTimeOfDay(newMorning?'day':'dusk');
      morning=newMorning;
    }
  }

  function lightAt(p) {
    const eye=new T.Vector3(p.x,p.y+1.65,p.z);
    let best, distance=Infinity;
    for (const light of world.lightAnchors) {
      if (light.intensity<=0 || (world.lightVisible && !world.lightVisible(light,eye))) continue;
      const d=light.pos.distanceToSquared(eye);
      if (d<distance) { best=light;distance=d; }
    }
    return best;
  }
  return {root,origin,inside,onApron,localPoint,floors,solids,nearby,update,lightAt,world,aboard,
    cab,
    floor:p=>p.y>FLOOR2-.1?'Second floor':'Lobby',
    arrival:{x:origin.x-2,z:origin.z+11.1,y:origin.y},
  };
}
