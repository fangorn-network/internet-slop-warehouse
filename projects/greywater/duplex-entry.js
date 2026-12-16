import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { metricUV } from '../mercy-moving/materials.js';
import { rng } from '../../parts/worldgen.js';

export function dressDuplexEntry(kit,lot,plan,finishes,palette) {
  const {entryX,stair,handIn,hallWall}=plan;
  const edge=lot.width/2, front=-lot.depth/2;
  const left=Math.min(handIn*hallWall,handIn*edge), right=Math.max(handIn*hallWall,handIn*edge);
  const width=right-left, center=(left+right)/2;
  const {root,box}=kit;
  const batches=new Map();
  function surface(mat,x,y,z,w,h,d) {
    const geo=metricUV(new T.BoxGeometry(w,h,d),mat).translate(x,y,z);
    if (!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push(geo);
  }
  const stoneEnd=stair.z0-.09;
  const stoneFront=front-.07;
  surface(finishes.tile,center,.011,(stoneEnd+stoneFront)/2,width-.10,.022,stoneEnd-stoneFront);
  for (const sign of [-1,1]) {
    const x=center+sign*(width/2-.08);
    surface(palette.doorWood,x,.016,(stoneEnd+stoneFront)/2,.032,.019,stoneEnd-stoneFront);
  }
  // Low threshold and a thin woven mat remain below the first step.
  box(palette.aluminum,entryX,.014,front,1.055,.024,.21);
  const matStart=front+.37;
  surface(palette.rubber,entryX,.025,matStart+.26,.71,.015,.52);
  for (let row=0;row<9;row++) {
    box(palette.doorWood,entryX,.035,matStart+.030+row*.055,.66,.009,.013);
  }
  box(palette.trim,handIn*(edge-.112),.067,(front+stair.z0)/2,.047,.11,stair.z0-front-.17);
  const back=stair.z1+1.0;
  surface(finishes.oak,center,3.010,(back+stair.z1)/2,width-.14,.02,back-stair.z1);
  box(palette.wood,entryX,3.019,stair.z1,stair.width,.035,.095);
  const flight=17,rise=3/flight,tread=stair.run/flight;
  const random=rng(lot.seed+82);
  for (let i=0;i<flight;i++) {
    const top=(i+1)*rise, z=stair.z0+(i+.5)*tread;
    box(null,stair.x,top/2,z,stair.width,top,tread,'floor');
    surface(finishes.oak,stair.x,top-.027,z-.009,stair.width,.054,tread+.024);
    box(palette.trim,stair.x,top-rise/2-.015,z-tread/2+.018,stair.width,rise-.052,.038);
    const wear=.18+random()*.31;
    box(palette.doorWood,stair.x+(.5-random())*.19,top-.023,z-tread/2-.019,wear,.014,.019);
  }
  // Painted stringers close the edges at the walls, with brackets below the rail.
  for (const side of [-1,1]) {
    box(palette.trim,stair.x+side*(stair.width/2+.007),1.465,(stair.z0+stair.z1)/2,
      .039,.22,Math.hypot(stair.run,3),undefined,-Math.atan2(3,stair.run));
  }
  const railX=handIn*(edge-.166), railZ=(stair.z0+stair.z1)/2;
  const rail=new T.Mesh(new T.CylinderGeometry(.026,.029,Math.hypot(stair.run,3),12),palette.doorWood);
  rail.position.set(railX,2.41,railZ);
  rail.rotation.x=Math.atan2(stair.run,3);
  root.add(rail);
  for (const progress of [.09,.43,.76,.92]) {
    const z=stair.z0+stair.run*progress,y=.91+3*progress;
    box(palette.hardware,railX+handIn*.051,y-.042,z,.105,.034,.053);
  }
  for (const [mat,geometry] of batches) {
    const mesh=new T.Mesh(mergeGeometries(geometry),mat);
    mesh.name=mat===finishes.tile?'Entry tile and threshold':'Solid oak stair treads';
    mesh.receiveShadow=true;
    root.add(mesh);
    for (const piece of geometry) piece.dispose();
  }
}
