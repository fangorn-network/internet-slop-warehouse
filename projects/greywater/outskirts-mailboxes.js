import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material } from './buildings.js';
import { failedRoad, SIDEWALK_Z } from './outskirts-roads.js';

const paints=['#424644','#69736b','#80796b','#4c555d'].map(color=>material(color,.74,{metalness:.28}));
const hardware=material('#878679',.65,{metalness:.38});
const flagPaint=material('#894437',.75);
const postWood=material('#66594b',.95);
const box=(w,h,d,x,y,z)=>new T.BoxGeometry(w,h,d).translate(x,y,z);
const arch=new T.Shape();
arch.moveTo(-.119,0);
arch.lineTo(.119,0);
arch.lineTo(.119,.122);
arch.absarc(0,.122,.119,0,Math.PI,false);
arch.lineTo(-.119,0);

function stamped(depth,z,scale=1) {
  return new T.ExtrudeGeometry(arch,{
    depth,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:1,curveSegments:8,
  }).scale(scale,scale,1).translate(0,1.043,z);
}
const body=stamped(.458,-.230);
const door=stamped(.018,-.261,1.025);
const post=mergeGeometries([
  box(.091,1.145,.091,0,.546,.033),
  box(.108,.055,.428,0,1.021,-.027),
]);
const fittings=mergeGeometries([
  box(.113,.020,.017,0,1.054,-.275),
  box(.080,.016,.032,0,1.238,-.270),
  box(.016,.048,.019,.024,1.221,-.270),
  box(.015,.048,.019,-.024,1.221,-.270),
]);
const flag=mergeGeometries([
  box(.012,.019,.120,.125,1.126,-.019),
  box(.013,.050,.057,.125,1.143,-.067),
]);
for (const resource of [...paints,hardware,flagPaint,postWood,body,door,post,fittings,flag]) {
  resource.userData.shared=true;
}

export function dressMailboxes(data,root,obstacles,ground,road) {
  if (data.colonia) return;
  for (const lot of data.lots) {
    if (lot.infill || lot.fireScar || lot.landmark || !['cottage','duplex'].includes(lot.kind)) continue;
    const direction=lot.x<data.ox?-1:1;
    if (!(data.terrain.mask & (direction<0?8:2))) continue;
    const z=data.oz+lot.side*(SIDEWALK_Z+.24);
    for (const offset of lot.kind==='duplex'?[2.55,3.26]:[2.48]) {
      const x=lot.x+direction*offset;
      if (data.terrain.washout && failedRoad(data.terrain.washout,x,z)) continue;
      if (obstacles.some(p=>Math.abs(p.x-x)<(p.w??p.radius*2)*.5+.27 &&
                            Math.abs(p.z-z)<(p.d??p.radius*2)*.5+.28)) continue;
      const y=ground(x,z);
      const walk=road(x,z-.46*lot.side);
      if (!Number.isFinite(walk) || Math.abs(y-walk)>.28) continue;
      const mailbox=new T.Group();
      mailbox.name=`Curbside mailbox · ${lot.address}`;
      mailbox.rotation.y=lot.side<0?Math.PI:0;
      mailbox.position.set(x,y,z);
      const paint=paints[(lot.seed+Math.round(offset))>>>0 & 3];
      mailbox.add(new T.Mesh(post,postWood),new T.Mesh(body,paint),new T.Mesh(door,paint),
        new T.Mesh(fittings,hardware),new T.Mesh(flag,flagPaint));
      root.add(mailbox);
      obstacles.push({x,z,y:data.terrain.base+y,radius:.15});
    }
  }
}
