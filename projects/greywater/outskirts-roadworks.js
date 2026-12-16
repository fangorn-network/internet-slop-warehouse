import * as T from 'three';
import { attach as strata, ROCKS } from '../../parts/strata-cliff.js';
import { rng } from '../../parts/worldgen.js';
import { material, sign } from './buildings.js';
import { BLOCK } from './infinite-plan.js';

const concrete = material('#77736a');
const asphalt = material('#383735',.98);
const timber = material('#756855',.91);
const iron = material('#66564b',.79);
const board = material('#9c7746',.83);
const stripe = material('#b58e41',.81);
for (const mat of [concrete,asphalt,timber,iron,board,stripe]) mat.userData.shared = true;
const box = new T.BoxGeometry();
box.userData.shared = true;

function piece(parent,mat,x,y,z,w,h,d,roll=0,yaw=0) {
  const mesh = new T.Mesh(box,mat);
  mesh.scale.set(w,h,d);
  mesh.position.set(x,y,z);
  mesh.rotation.set(0,yaw,roll);
  parent.add(mesh);
  return mesh;
}

function postSign(parent,text,x,y,z,look) {
  piece(parent,iron,x,y+.78,z,.075,1.56,.075);
  const notice = sign(text,1.70,.34,'#5e4d36',{double:true,font:'bold 66px Arial'});
  notice.position.set(x,y+1.44,z);
  notice.rotation.y = look;
  parent.add(notice);
}

// The rendered deck follows the grade at both ends rather than sitting on
// horizontal step blocks that can intersect the asphalt.
export function deckSlab(parent,mat,alongX,a,b,side0,side1,low,high,depth=.32) {
  const point = (along,across,y)=>alongX?[along,y,across]:[across,y,along];
  const top = [point(a,side0,low),point(b,side0,high),point(a,side1,low),point(b,side1,high)];
  const corners = [...top,...top.map(([x,y,z])=>[x,y-depth,z])];
  const indices = alongX?[0,2,1,1,2,3,0,1,4,1,5,4,2,6,3,3,6,7,0,4,2,2,4,6,1,3,5,3,7,5]:
    [0,1,2,1,3,2,0,4,1,1,4,5,2,3,6,3,7,6,0,2,4,2,6,4,1,5,3,3,5,7];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners.flat(),3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry,mat);
  parent.add(mesh);
  return mesh;
}

export function damagedCrossing(root,land,grid,block,obstacles) {
  const damage = block.washout;
  if (!damage) return;
  const seamLeft=block.ox-BLOCK/2, seamRight=block.ox+BLOCK/2;
  const inBlock = x=>x>=seamLeft && x<seamRight;
  for (const [end,direction,detourX] of [[damage.left,-1,damage.west],[damage.right,1,damage.east]]) {
    if (inBlock(end)) {
      const lip = end+direction*2.1, y = land.throughGrade(lip);
      obstacles.push({x:lip,z:0,w:.38,d:10.5,bridge:true});
      for (const z of [-4.7,-1.56,1.56,4.7]) piece(root,iron,lip,y+.45,z,.11,1.02,.11);
      piece(root,board,lip,y+.81,0,.11,.23,10);
      for (let i=-4;i<=4;i++) piece(root,stripe,lip+.004,y+.81,i*1.03,.115,.234,.57);
      postSign(root,'ROAD WASHED OUT',lip,land.throughGrade(lip),-4.75,Math.PI/2);
      const rand = rng(Math.round(end*100));
      // Detached slabs have fallen below the deck. The broken ends and void
      // are real openings in the street mesh, with no driveable surface over them.
      for (let i=0;i<6;i++) {
        const x = end-direction*(1.45+rand()*4.6), z = (rand()-.5)*9;
        const floor = grid.at(x,z);
        const y = Math.max(floor+.42,land.throughGrade(end)-2.5-rand()*4);
        piece(root,asphalt,x,y,z,.9+rand()*2.8,.31,.52+rand()*1.7,(rand()-.5)*.9,(rand()-.5)*.8);
      }
      const broken = end-direction*1.8;
      piece(root,iron,broken,y-1.5,-2.4,.15,.15,3.2,-direction*.38);
    }
    if (inBlock(detourX)) postSign(root,direction<0?'FOOTBRIDGE →':'← FOOTBRIDGE',detourX,land.throughGrade(detourX),4.5,direction*Math.PI/2);
  }

  for (const rect of damage.walkways) {
    const x0 = Math.max(seamLeft,rect.x0), x1 = Math.min(seamRight,rect.x1);
    if (x0>=x1) continue;
    for (let x=x0;x<x1-.001;x+=1.85) {
      const next = Math.min(x+1.85,x1);
      deckSlab(root,timber,true,x,next,rect.z0,rect.z1,land.throughGrade(x)+.015,land.throughGrade(next)+.015,.19);
    }
  }
  const x0 = Math.max(seamLeft,damage.west+damage.width), x1 = Math.min(seamRight,damage.east-damage.width);
  for (let x=x0;x<x1-.001;x+=1.95) {
    const next=Math.min(x+1.95,x1), center=(x+next)/2, width=next-x;
    const from=land.throughGrade(x), to=land.throughGrade(next), top=(from+to)/2;
    const z=damage.south;
    for (const side of [-1,1]) {
      const railZ=z+side*(damage.width-.065);
      const pitch=Math.atan2(to-from,width);
      piece(root,iron,center,top+.90,railZ,Math.hypot(width,to-from)+.02,.105,.095,pitch);
      piece(root,iron,center,top+.45,railZ,Math.hypot(width,to-from)+.02,.069,.072,pitch);
      piece(root,timber,center,top+.47,railZ,.087,.94,.10);
      obstacles.push({x:center,z:railZ,w:width+.05,d:.15,bridge:true,deck:true});
    }
    const bottom=grid.at(center,z);
    if (top>bottom+.35 && Math.floor((center+500)/6)!==Math.floor((x+500)/6)) {
      for (const side of [-1,1]) piece(root,iron,center,(top+bottom)/2,z+side*.92,.29,top-bottom,.29);
    }
  }
}

export function erodedCut(root,land,grid,cut,scan,texture,obstacles) {
  if (!cut) return;
  const height = cut.height, width = cut.width;
  const rocks = {
    ...ROCKS,
    sandstone:{...ROCKS.sandstone,color:0x7b776d},
    limestone:{...ROCKS.limestone,color:0x979187},
    redbed:{...ROCKS.redbed,color:0x756459},
    siltstone:{...ROCKS.siltstone,color:0x716d63},
    shale:{...ROCKS.shale,color:0x515555},
  };
  const face = new T.MeshStandardMaterial({vertexColors:true,map:texture,roughness:.98,emissive:'#272b2a',emissiveIntensity:.21});
  const cliff = strata(root,{
    width,height,seed:cut.seed,cell:.25,dip:.049,warp:.23,erode:115,maxTalus:42,cap:2.4,rocks,soil:0x746e62,
    material:face,talusMaterial:scan.mat,
  });
  cliff.group.name = 'Eroded shale road cut';
  cliff.group.position.set(cut.x,land.throughGrade(cut.x)-.40,cut.z);
  const rubble = cliff.state.talus.slice(-42);
  const matrix = new T.Object3D(), tint = new T.Color('#dedcd5');
  cliff.talus.geometry.dispose();
  cliff.talus.geometry = scan.geometry;
  rubble.forEach(({to,size,rot},i)=>{
    const x = to[0]-width/2, z = Math.min(4.2,Math.max(.25,to[2]));
    const y = grid.at(cut.x+x,cut.z+z)-cliff.group.position.y;
    matrix.position.set(x,y-.08,z);
    matrix.rotation.set(Math.sin(rot[0])*.38,rot[1],Math.sin(rot[2])*.37);
    matrix.scale.setScalar(Math.min(1.04,size*.68));
    matrix.updateMatrix();
    cliff.talus.setMatrixAt(i,matrix.matrix);
    cliff.talus.setColorAt(i,tint);
  });
  cliff.talus.instanceMatrix.needsUpdate = true;
  if (cliff.talus.instanceColor) cliff.talus.instanceColor.needsUpdate = true;
  obstacles.push({x:cut.x,z:cut.z-.55,w:width-.6,d:.65,cut:true,height});
  const geometry = cliff.mesh.geometry, vertices = geometry.attributes.position;
  const uvs = new Float32Array(vertices.count*2);
  // Compress deep recesses into a road cut and set its crest into the bank.
  for (let i=0;i<vertices.count;i++) {
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    const ramp = Math.min(1,(width/2-Math.abs(x))/2.18);
    const grade = land.throughGrade(cut.x+x)-land.throughGrade(cut.x);
    const faceZ = z*.54-y*.12-(1-ramp)*.65;
    vertices.setXYZ(i,x,y*Math.max(.2,ramp)+grade,faceZ);
    uvs[2*i] = (x+faceZ*.21)*.47;
    uvs[2*i+1] = (y-faceZ*.34)*.47;
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
  vertices.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

export { concrete as bridgeConcrete };
