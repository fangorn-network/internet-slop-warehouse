import * as THREE from 'three';
import { verge } from '../../../parts/midwest-town/verge.js';
import { setFixture, setRoadLamp } from './road-fixtures.js';
import { addParkWayfinding } from './street-assembly.js';

export const parkMouth = [-93.4, 14.66];
export const parkTactileDepth = 0.63;
export const parkFork = [-84.28, 20.88];
export const parkApproach = [parkMouth, [parkMouth[0],parkMouth[1]+parkTactileDepth], [parkMouth[0],16.22], [-89.49,18.43], parkFork];
export const parkBranch = [parkFork, [-82.9,24.3], [-80.5,29.9], [-76.2,38.9], [-72.0,43.5]];

export function inPark(x,z) {
  const roadEdge=-104 + Math.max(0,z-20)*0.31;
  return z>15 && x>roadEdge+3.2 && x<5.0;
}

export function parkCurbDomes(parts, material, slab, width) {
  const points = [], uvs = [];
  const x0=slab[0][0], z0=slab[0][1];
  const point=(x,z,offset)=>{
    const end=slab.findIndex(([,pz])=>pz>=z);
    const a=slab[Math.max(0,end-1)], b=slab[Math.max(1,end)];
    const y=THREE.MathUtils.lerp(a[2],b[2],(z-a[1])/(b[1]-a[1])) + offset;
    return [x,y,z];
  };
  for(let x=x0-width/2+0.07;x<x0+width/2-0.055;x+=0.061) {
    for(let z=z0+0.063;z<z0+parkTactileDepth-0.047;z+=0.061) {
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4, b=(i+1)*Math.PI/4;
        const at=(angle,r,h)=>point(x+Math.cos(angle)*r,z+Math.sin(angle)*r,h);
        const ra=at(a,0.014,0), rb=at(b,0.014,0);
        const ta=at(a,0.0077,0.0055), tb=at(b,0.0077,0.0055);
        for (const vertex of [rb,ra,ta,rb,ta,tb,tb,ta,point(x,z,0.0055)]) {
          points.push(...vertex);
          uvs.push(vertex[0]*0.31,vertex[2]*0.31);
        }
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.computeVertexNormals();
  parts.queue(geometry,material);
}

export function parkPortal(model, parts, m, fixtures) {
  const {box,beam}=parts;
  const obstacles=[];
  const base=model.terrain;
  const solid=(x,z,radius)=>obstacles.push({x,z,radius});
  // The South sidewalk continues along the causeway. The curb leaves the side street
  // and the tactile opening unobstructed.
  const holes=[[-113.2,-96.34],[parkMouth[0]-1.04,parkMouth[0]+1.04]];
  const routes=[];
  for(const [start,end] of [[-145,holes[0][0]],[holes[0][1],holes[1][0]],[holes[1][1],-32]]) {
    for(let x=start;x<end;x+=1.06) {
      const next=Math.min(x+1.045,end);
      const z=model.roadSouth(x), tz=model.roadSouth(next);
      const taper=px=>THREE.MathUtils.smoothstep(Math.min(...holes.flat().map(edge=>Math.abs(edge-px))),.0,.68);
      beam([x,model.ramp(x)+0.045*taper(x),z+0.071],[next,model.ramp(next)+0.045*taper(next),tz+0.071],
        0.096,0.154,m.wall);
      routes.push({line:[[x,z+0.38],[next,tz+0.38]],density:2.3,radius:.33});
    }
  }

  const fence=[[-77.9,17.1],[-73.4,16.76],[-68.8,16.49]];
  for(const [x,z] of fence) {
    const y=base(x,z);
    box(x,y+0.56,z,0.066,1.12,0.073,m.iron);
    solid(x,z,0.20);
  }
  for(let i=1;i<fence.length;i++) {
    const a=fence[i-1], b=fence[i];
    const at=(t,h)=>{
      const x=THREE.MathUtils.lerp(a[0],b[0],t), z=THREE.MathUtils.lerp(a[1],b[1],t);
      return [x,base(x,z)+h,z];
    };
    for(const h of [0.16,1.04]) beam(at(0,h),at(1,h),0.035,0.041,m.iron);
    for(let j=0;j<38;j++) for(const dir of [-1,1]) {
      const from=j/38, to=from+dir*0.115;
      const end=THREE.MathUtils.clamp(to,0,1);
      const proportion=1-Math.abs(end-to)/0.115;
      if(proportion>0.001) beam(at(from,0.17),at(end,0.17+proportion*0.86),0.0045,0.0045,m.iron);
    }
  }
  const signX=-90.05,signZ=17.55;
  addParkWayfinding(parts,fixtures.street,model.groundFoot,signX,signZ,Math.PI);
  solid(signX,signZ,0.18);

  const bx=-92.17,bz=22.55;
  setFixture(parts,fixtures.street.bench,bx,model.groundFoot(bx,bz),bz,Math.PI);
  for (const dx of [-0.65,0,0.65]) solid(bx+dx,bz,0.30);
  setRoadLamp(parts,fixtures.lamp,-95.7,model.groundFoot(-95.7,20.1),20.1,-1,7.2);

  routes.push({line:[[-94.3,17.8],[-90.8,20.7],[-87.2,22.3]],radius:0.48,density:3});
  routes.push({line:[[-90.6,17.7],[-87.6,19.3],[-84.4,19.5],[-79.9,20.7]],radius:0.44,density:3});
  routes.push({line:[[-92.8,16.6],[-93.6,17.4],[-96.8,18.1]],radius:1.3,density:4});
  verge(routes,base,parts,m);
  for(let j=1;j<fence.length;j++) {
    const [x,z]=fence[j-1], [tx,tz]=fence[j];
    for(let k=0;k<9;k++) {
      const t=k/9;
      const px=THREE.MathUtils.lerp(x,tx,t), pz=THREE.MathUtils.lerp(z,tz,t);
      solid(px,pz,0.32);
    }
  }
  return obstacles;
}
