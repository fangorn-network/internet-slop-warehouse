import * as THREE from 'three';
import { setFixture } from './road-fixtures.js';

const junctionMasts = [
  { base:[-109,-18], arm:[-101,-7.2], from:[-170,-8.4] },
  { base:[-96,-21], arm:[-96.8,-8.8], from:[-55,-9.3] },
  { base:[-96.05,16.60], arm:[-102.2,8.3], from:[-150,10.1] },
  { base:[-114,17], arm:[-114.8,6.6], from:[-105,56] },
];

export function assembleSignals(parts, kit, ground) {
  const anchors = [];
  for (const mast of junctionMasts) {
    const [x,z]=mast.base, [hx,hz]=mast.arm;
    const dx=hx-x, dz=hz-z, length=Math.hypot(dx,dz);
    const yaw=Math.atan2(-dz,dx);
    const aim=Math.atan2(mast.from[0]-hx,mast.from[1]-hz);
    const floor=ground(x,z);
    setFixture(parts,kit.mast,x,floor,z,yaw);
    // The Blender arm is authored 11 m long (build-street-kit.py ARM); stretch it to the surveyed reach.
    setFixture(parts,kit.arm,x,floor+5.49,z,yaw,length/11,1,1);
    setFixture(parts,kit.head,hx,floor+5.06,hz,aim);
    setFixture(parts,kit.head,x+dx/length*.19,floor+3.10,z+dz/length*.19,aim,0.78,0.78,0.78);
    anchors.push({x,z,radius:0.33});
  }
  for (const [x,z,yaw] of [[-110.3,-19.25,-0.42],[-96.92,19.57,-2.63]]) {
    setFixture(parts,kit.cabinet,x,ground(x,z),z,yaw);
    anchors.push({x,z,radius:0.49});
  }
  return anchors;
}

export function addPedestrianSignal(parts, kit, model, x, z, yaw) {
  setFixture(parts,kit.pedestrian,x,model.groundFoot(x,z),z,yaw);
  return {x,z,radius:0.24};
}

export function addDrain(parts, kit, x,y,z,yaw=0) {
  setFixture(parts,kit.grate,x,y,z,yaw);
}

export function addParkWayfinding(parts, kit, ground, x,z,yaw) {
  setFixture(parts,kit.wayfinding,x,ground(x,z),z,yaw);

}


export function railSection(parts, kit, x, y, z, endX, endY, endZ) {
  const from=new THREE.Vector3(x,y,z), to=new THREE.Vector3(endX,endY,endZ);
  const lead=to.sub(from);
  const transform=new THREE.Matrix4().compose(from,
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),lead.clone().normalize()),
    new THREE.Vector3(lead.length(),1,1));
  for (const {geometry,material} of kit.rail) parts.queue(geometry.clone(),material,transform);
}
