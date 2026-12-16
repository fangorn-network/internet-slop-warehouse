import * as T from 'three';
import { rng } from '../../parts/worldgen.js';
import { structureKit } from './outskirts-structure.js';

const chunk=new T.IcosahedronGeometry(1,1);
const points=chunk.attributes.position;
for (let i=0;i<points.count;i++) {
  const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
  const n=.79+.22*Math.cos(x*8.1+y*6.7+z*7.2);
  points.setXYZ(i,Math.sign(x)*Math.abs(x)**.65*n,y*n,Math.sign(z)*Math.abs(z)**.71*n);
}
chunk.computeVertexNormals();
chunk.userData.shared=true;
const plaster=new T.MeshStandardMaterial({roughness:1,flatShading:true});
plaster.userData.shared=true;

export function buildBurntLot(lot,palette) {
  const collapse=lot.fireScar==='collapse';
  const {root,box,finish}=structureKit(collapse?'Collapsed building':'Burned foundation');
  const {width:w,depth:d}=lot, random=rng(lot.seed+552);
  const {concrete,dark,rubber}=palette;
  const obstructions=[];
  const fragments=new T.InstancedMesh(chunk,plaster,92);
  fragments.castShadow=fragments.receiveShadow=true;
  const transform=new T.Object3D();
  const colors=[0x61584c,0x584d3d,0x776d5a,0x3d3a32,0x656258];
  let index=0;
  function pile(x,z,span,depth,height) {
    obstructions.push({x,z,span,depth});
    for (let i=0;i<46;i++) {
      const u=(random()-.5), v=(random()-.5);
      const top=height*(.22+random()*.54)*(1.2-Math.hypot(u,v));
      transform.position.set(x+u*span,top*.42,z+v*depth);
      transform.rotation.set(random()*.72,random()*Math.PI,random()*.82);
      transform.scale.set(.10+random()*.30,top*.70,.13+random()*.36);
      transform.updateMatrix();
      fragments.setMatrixAt(index,transform.matrix);
      fragments.setColorAt(index++,new T.Color(colors[i%colors.length]).multiplyScalar(.66+random()*.42));
    }
  }
  box(concrete,0,-.073,0,w,.12,d);
  const masonry=palette.masonry.brown;
  box(masonry,-w/2+.25,.26,-.81,.32,.52,d*.63);
  box(masonry,w/2-.23,.38,d*.19,.39,.76,d*.51);
  box(masonry,-w*.32,.15,d/2-.23,w*.34,.30,.31);
  if (collapse) {
    // Different heights and a gap in the rear wall leave the fallen roofline legible.
    for (let i=0;i<11;i++) {
      const h=.64+(.5+.5*Math.cos(i*.67))*1.18+random()*.35;
      const span=w*.81/11, x=-w*.41+(i+.5)*span, z=d*.42;
      if(i===5 || i===6) continue;
      box(masonry,x,h/2,z,span+.018,h,.28);
      obstructions.push({x,z,span,depth:.32});
    }
    for (let i=0;i<5;i++) {
      const h=2.45-i*.26+random()*.15, z=d*(.35-i*.115);
      box(masonry,-w*.43,h/2,z,.31,h,d*.116);
      obstructions.push({x:-w*.43,z,span:.31,depth:d*.116});
    }
    for(const side of [-1,1]) {
      const x=w*side*.26, z=-d*.32;
      box(masonry,x,.86,z,.63,1.72,.37);
      obstructions.push({x,z,span:.63,depth:.37});
    }
    for (let i=0;i<4;i++) box(dark,-w*.19+i*w*.04,.49+i*.1,d*.23,1.72,.05,1.5,.15,i*.19);
  } else {
    const x=-w*.35,z=d*.31;
    box(masonry,x,1.12,z,.55,2.24,.61);
    obstructions.push({x,z,span:.55,depth:.61});
  }
  pile(-w*.22,-d*.12,w*.43,d*.49,collapse?1.38:1.02);
  pile(w*.24,d*.18,w*.35,d*.50,collapse?1.16:.77);
  root.add(fragments);
  for (let i=0;i<10;i++) {
    box(dark,(random()-.5)*(w-.79),.21+random()*.35,(random()-.5)*(d-.72),
      .09+random()*.11,.14,.77+random()*1.43,undefined,random()*1.33-.19);
  }
  for (let i=0;i<76;i++) {
    const x=(random()-.5)*(w+.13),z=(random()-.5)*(d+.13);
    box(i%5===0?concrete:rubber,x,.013,z,.06+random()*.37,.018+random()*.085,.08+random()*.43);
  }
  finish();
  return {
    root,exposed:true,lightPositions:[],nearbyDoor:()=>false,heightAt:()=>0,
    blocked:(x,z)=>obstructions.some(pile=>
      Math.abs(x-pile.x)<pile.span*.53 && Math.abs(z-pile.z)<pile.depth*.53),
  };
}
