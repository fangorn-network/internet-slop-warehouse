import * as T from 'three';
import { rng } from '../../parts/worldgen.js';
import { poleSign } from '../roadside-inn/fixtures.js';
import { corridorTrim } from '../roadside-inn/world/corridor-trim.js';
import { material, sign } from './buildings.js';
import { BAY, ENTRY_X, HOTEL_WIDTH, SIZE, planHotel } from './outskirts-hotel-plan.js';

const half = HOTEL_WIDTH/2, ceiling = 3.02, aperture = 1.48;
const directions = [[0,-1],[1,0],[0,1],[-1,0]];

export async function hotelFinishes() {
  const loader = new T.TextureLoader();
  const textures = await Promise.all([
    '../../parts/acg/acg-lobby-carpet-color.jpg',
    '../../parts/haven/ph-hotel-pool-tile-color.jpg',
    '../../parts/haven/ph-hotel-pool-tile-normal.jpg',
  ].map(path=>loader.loadAsync(new URL(path,import.meta.url).href)));
  const [carpet,tile,tileNormal] = textures;
  for (const map of textures) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.userData.shared = true;
  }
  carpet.repeat.set(2,2);
  tile.repeat.set(3,3);
  tileNormal.repeat.copy(tile.repeat);
  carpet.colorSpace = tile.colorSpace = T.SRGBColorSpace;
  const water = material('#70c3ba',.23,{metalness:.21,normalMap:tileNormal.clone(),normalScale:new T.Vector2(.3,.3)});
  water.normalMap.userData.shared = true;
  const mats = {
    carpet:material('#a9b4c8',.95,{map:carpet}), tile:material('#d0e6e1',.76,{map:tile,normalMap:tileNormal}), water,
    wall:material('#c4b6a2'), navy:material('#253654'), facing:material('#9d8572'),
    ceiling:material('#d6c9b2'), lamp:material('#f4e8cc',.52,{emissive:'#ede2ac',emissiveIntensity:.64}),
    brown:material('#7f6655'), steel:material('#535c5d',.48,{metalness:.4}),
    door:material('#637a75',.24,{metalness:.2}), frame:material('#303e43',.56),
  };
  for (const mat of Object.values(mats)) mat.userData.shared = true;
  return mats;
}

export function buildHotel(lot, mats, furnish) {
  const plan = planHotel(lot.seed), random = rng(lot.seed);
  const root = new T.Group();
  const collisions = [], openings = [], lightPositions = [];
  const geometry = new T.BoxGeometry();
  const batches = new Map();
  const block = (x,z,w,d)=>collisions.push({x,z,w,d});
  function box(mat,x,y,z,w,h,d,solid=false) {
    if (!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push({x,y,z,w,h,d});
    if (solid) block(x,z,w,d);
  }
  function fixture(id,x,z,w,d,yaw=0,solid=true) {
    furnish(id,root,x,.022,z,w,d,yaw);
    if (solid) block(x,z,w*.88,d*.88);
  }
  function placard(text,x,y,z,yaw,{width=1.72,height=.31,subtitle}={}) {
    const mesh = sign(text,width,height,'#293b55',{subtitle,ink:'#e8dfc8',font:'bold 61px Arial'});
    mesh.position.set(x,y,z);
    mesh.rotation.y = yaw;
    root.add(mesh);
  }
  function wall(x,z,side,open,entry=false,exterior=false) {
    const alongX = side%2===0;
    const [dx,dz] = directions[side];
    const width = entry ? 1.79 : aperture;
    const wallMat = exterior ? mats.facing : mats.wall;
    function segment(offset,y,span,height,solid) {
      const cx = x+(alongX?offset:0), cz = z+(alongX?0:offset);
      box(wallMat,cx,y,cz,alongX?span:.17,height,alongX?.17:span,solid);
      if (!solid) return;
      for (const side of exterior?[-1]:[-1,1]) {
        const sx = cx+side*dx*.087, sz = cz+side*dz*.087;
        box(mats.brown,sx,.04,sz,alongX?span:.032,.08,alongX?.032:span);
        box(mats.navy,sx,1.02,sz,alongX?span:.021,.042,alongX?.021:span);
      }
    }
    if (open) {
      const wing = (BAY-width)/2;
      segment(-BAY/2+wing/2,ceiling/2,wing,ceiling,true);
      segment(BAY/2-wing/2,ceiling/2,wing,ceiling,true);
      segment(0,(ceiling+2.27)/2,width,ceiling-2.27,false);
      openings.push({face:new T.Vector3(x-dx*.09,0,z-dz*.09),yaw:Math.atan2(-dx,-dz),width,height:2.27});
    } else segment(0,ceiling/2,BAY,ceiling,true);
  }

  for (const [i,room] of plan.entries()) {
    const col = i%SIZE, row = Math.floor(i/SIZE);
    const x = col*BAY-half+BAY/2, z = row*BAY-half+BAY/2;
    box(room.kind==='pool'?mats.tile:mats.carpet,x,-.025,z,BAY,.09,BAY);
    box(mats.ceiling,x,ceiling+.074,z,BAY,.15,BAY);
    box(mats.lamp,x,ceiling-.035,z,1.12,.06,.46);
    const light = new T.Vector3(x,ceiling-.24,z);
    light.pool = room.kind==='pool';
    lightPositions.push(light);
    directions.forEach(([dx,dz],side)=>{
      if (side===0&&row>0 || side===3&&col>0) return;
      const entry = i===1&&side===0;
      const exterior = side===0||side===3||side===1&&col===SIZE-1||side===2&&row===SIZE-1;
      wall(x+dx*BAY/2,z+dz*BAY/2,side,entry||Boolean(room.mask&(1<<side)),entry,exterior);
    });
    const corner = (dx,dz)=>[x+dx*1.43,z+dz*1.43];
    if (room.kind==='lobby') {
      fixture('checkin-pod',...corner(1,1),1.52,.85);
      fixture('lobby-sofa-2-mobile',...corner(-1,1),1.66,.76);
      fixture('luggage-cart-brass-mobile',...corner(1,-1),.76,.68);
      placard('HEARTLAND INN',x,2.55,z-BAY/2-.115,Math.PI,{width:3.8,height:.54,subtitle:'EXPRESS'});
      for (let slat=0;slat<12;slat++) box(mats.brown,x+.94+slat*.092,1.48,z+2.25,.045,2.58,.085);
      placard('WELCOME BACK',x,2.54,z+BAY/2-.12,Math.PI,{subtitle:'FIRST-TIME GUESTS INCLUDED'});
      placard('CHECK-OUT IS AT 11',x+1.49,1.89,z+2.17,Math.PI,{width:1.35,subtitle:'AM OR PM AT OUR DISCRETION'});
    } else if (room.kind==='pool') {
      const px = x+.87,pz = z+.84;
      box(mats.tile,px,.18,pz,1.87,.36,1.87,true);
      box(mats.water,px,.368,pz,1.57,.017,1.57);
      for (const side of [-1,1]) {
        box(mats.ceiling,px+side*.875,.386,pz,.135,.074,1.89);
        box(mats.ceiling,px,.386,pz+side*.875,1.89,.074,.135);
      }
      fixture('pool-rail',px-.83,pz+.53,.43,.58,0,false);
      fixture('pool-chaise',...corner(-1,1),.72,1.41);
      placard('POOL HOURS',x,2.55,z+BAY/2-.115,Math.PI,{subtitle:'YESTERDAY 6 AM – 10 PM'});
    } else if (room.kind==='suite') {
      fixture('king-bed',...corner(1,1),1.48,1.71,Math.PI);
      fixture('nightstand',...corner(-1,1),.59,.53);
      placard(`ROOM ${[212,212,108,212][Math.floor(random()*4)]}`,x,2.49,z+BAY/2-.11,Math.PI);
    } else if (room.kind==='ice') {
      fixture('ice-machine',...corner(-1,1),.78,.76);
      fixture('snack-vending-mobile',...corner(1,1),.91,.77);
      placard('ICE & ICE',x,2.49,z+BAY/2-.11,Math.PI,{subtitle:'PLEASE TAKE ONLY WHAT YOU REMEMBER'});
    } else if (room.kind==='market') {
      fixture('market-shelf',...corner(1,1),1.10,.65,Math.PI);
      fixture('market-cooler-mobile',...corner(-1,1),.92,.75,Math.PI);
      placard('GRAB & GO',x,2.49,z+BAY/2-.11,Math.PI,{subtitle:'PLEASE STAY'});
    } else if (room.kind==='breakfast') {
      fixture('breakfast-bar',...corner(1,1),1.67,.83,Math.PI);
      placard('HOT BREAKFAST',x,2.49,z+BAY/2-.11,Math.PI,{subtitle:'WAFFLE IRON UNDER REVIEW'});
    }
  }

  const marquee = poleSign('Heartland Inn\nEXPRESS');
  marquee.scale.setScalar(.49);
  marquee.position.set(half-2.0,2.8,-half-1.15);
  marquee.traverse(mesh=>{
    if (mesh.isMesh && !mesh.material.map) mesh.material.userData.shared = true;
  });
  root.add(marquee);
  for (const dx of [-.59,.59]) block(half-2.0+dx,-half-1.15,.25,.25);
  box(mats.navy,0,3.19,-half,HOTEL_WIDTH+.36,.29,.28);
  box(mats.steel,ENTRY_X,2.73,-half-.78,3.68,.16,1.68);
  box(mats.lamp,ENTRY_X,2.635,-half-.77,2.19,.027,.09);
  const transform = new T.Object3D();
  for (const [mat,parts] of batches) {
    const batch = new T.InstancedMesh(geometry,mat,parts.length);
    for (const [i,part] of parts.entries()) {
      transform.position.set(part.x,part.y,part.z);
      transform.scale.set(part.w,part.h,part.d);
      transform.updateMatrix();
      batch.setMatrixAt(i,transform.matrix);
    }
    root.add(batch);
  }
  root.add(corridorTrim([],openings));
  const doors = [-1,1].map(side=>{
    const leaf = new T.Group();
    const glass = new T.Mesh(new T.BoxGeometry(.81,2.13,.055),mats.door);
    const mullion = new T.Mesh(new T.BoxGeometry(.054,2.16,.085),mats.frame);
    mullion.position.x = -side*.405;
    leaf.add(glass,mullion);
    leaf.position.set(ENTRY_X,1.093,-half+.015);
    root.add(leaf);
    return leaf;
  });
  let doorOpen = false;
  function placeDoors() {
    doors.forEach((door,i)=>{door.position.x=ENTRY_X+(i===0?-1:1)*(doorOpen?.91:.414);});
  }
  placeDoors();
  return {
    root,lightPositions,plan,
    get doorOpen(){return doorOpen;},
    set doorOpen(value){doorOpen=value;placeDoors();},
    nearbyDoor:p=>Math.hypot(p.x-ENTRY_X,p.z+half)<1.43,
    interact(p) {
      if (doorOpen && Math.abs(p.z+half)<.4) return false;
      this.doorOpen = !doorOpen;
      return true;
    },
    blocked(x,z) {
      if (!doorOpen && Math.abs(x-ENTRY_X)<1.06&&Math.abs(z+half)<.32) return true;
      return collisions.some(c=>Math.abs(x-c.x)<c.w/2+.24&&Math.abs(z-c.z)<c.d/2+.24);
    },
  };
}
