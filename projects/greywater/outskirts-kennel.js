import * as T from 'three';
import { entryDoor, structureKit, wallOpening } from './outskirts-structure.js';
import { radioModel } from './outskirts-radio.js';

export const kennelLot={x:-18,z:64+8.35+3.4,front:64+8.35};
export const kennelDog={x:kennelLot.x+2.15,z:kennelLot.z+1.65};
const gateWidth=1.12;

export function buildKennel(lot,palette,journey) {
  const kit=structureKit(lot.name), w=lot.width, d=lot.depth;
  const front=-d/2, back=d/2, left=-w/2, right=w/2, roof=2.86;
  const rect={x0:left,x1:right,z0:front,z1:back};
  const concrete=palette.concrete, painted=palette.masonry.cream, steel=palette.aluminum;
  kit.slab(concrete,rect,0);
  wallOpening(kit,painted,'x',front,left,right,0,roof,[[-2.87,1.16,1.42,2.28],[0,1.46,0,2.23],[2.87,1.16,1.42,2.28]]);
  for (const x of [-2.87,2.87]) {
    kit.box(palette.doorGlass,x,1.85,front,1.16,.86,.05,'wall');
    for (const dx of [-.60,0,.60]) kit.box(steel,x+dx,1.85,front-.049,.042,.89,.05);
  }
  wallOpening(kit,painted,'x',back,left,right,0,roof);
  for (const x of [left,right]) wallOpening(kit,painted,'z',x,front,back,0,roof);
  kit.box(palette.dark,0,2.90,0,w+.19,.21,d+.19,'wall');
  kit.box(palette.steel,0,2.72,front-.16,w+.22,.085,.29);
  kit.board('COUNTY ANIMAL CONTROL',0,2.49,front-.125,Math.PI,{width:3.73,height:.31});
  kit.board('INTAKE / HOLDING',2.20,2.28,.28,Math.PI,{width:1.64,height:.20});
  const door=entryDoor(kit,palette,front,1.46);
  const gateX=2.18, gateZ=.38;
  const kennelMin=.62, kennelMax=3.74;
  function fence(x,z,w,h,d) {
    kit.box(steel,x,h/2,z,w,h,d,'wall');
  }
  for (const x of [kennelMin,kennelMax]) {
    kit.box(null,x,.94,(gateZ+back)/2,.055,1.88,back-gateZ,'wall');
    for (let z=gateZ;z<back;z+=.148) kit.box(steel,x,.92,z,.019,1.84,.019);
    for (const y of [.06,.92,1.86]) kit.box(steel,x,y,(gateZ+back)/2,.038,.032,back-gateZ);
  }
  const gateLeft=gateX-gateWidth/2, gateRight=gateX+gateWidth/2;
  for (const edge of [[kennelMin,gateLeft],[gateRight,kennelMax]]) {
    const [a,b]=edge;
    kit.box(null,(a+b)/2,.94,gateZ,b-a,1.88,.04,'wall');
    for (let x=a;x<=b;x+=.135) kit.box(steel,x,.94,gateZ,.020,1.88,.020);
    for (const y of [.065,.93,1.86]) kit.box(steel,(a+b)/2,y,gateZ,b-a,.032,.037);
  }
  for (const x of [kennelMin,gateLeft,gateRight,kennelMax]) fence(x,gateZ,.047,1.94,.047);
  const gate=new T.Group(), box=new T.BoxGeometry();
  box.userData.shared=true;
  gate.position.set(gateLeft,0,gateZ);
  kit.root.add(gate);
  function gateBar(x,y,z,w,h,d,mat=steel) {
    const mesh=new T.Mesh(box,mat);
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    gate.add(mesh);
    return mesh;
  }
  for (const y of [.067,.92,1.83]) gateBar(gateWidth*.5,y,0,gateWidth,.032,.036);
  for (let x=.038;x<gateWidth;x+=.12) gateBar(x,.95,0,.024,1.81,.025);
  gateBar(gateWidth-.025,1.11,-.022,.13,.048,.061,palette.hardware);
  const sync=()=>{gate.rotation.y=journey.marks.dogFreed?Math.PI*.51:0;};
  sync();
  for (const z of [-.67,1.25]) {
    kit.box(palette.steel,-2.56,.51,z,1.43,1.02,.66,'wall');
    kit.box(palette.hardware,-2.56,1.036,z,1.54,.072,.75);
    for (const x of [-2.99,-2.52,-2.06]) kit.box(steel,x,.79,z-.345,.20,.025,.042);
  }
  kit.box(palette.rubber,2.23,.044,2.32,1.35,.088,.69);
  const bowl=new T.Mesh(new T.CylinderGeometry(.115,.080,.052,20),steel);
  bowl.position.set(2.97,.028,2.67);
  kit.root.add(bowl);
  const radio=radioModel().root;
  radio.rotation.set(-Math.PI/2,0,-.23);
  radio.position.set(-2.43,1.100,-.67);
  radio.visible=!journey.pack.includes('radio');
  kit.root.add(radio);
  kit.board('BASE 4 / COUNTY VHF',-2.58,1.20,-1.10,0,{width:.69,height:.11});
  kit.finish();
  return {
    ...kit,rect,rooms:[{x:0,y:0,z:-1}],radio,sync,
    radioAt:{x:-2.43,z:-.67},gateAt:{x:gateX,z:gateZ},
    get doorOpen(){return door.doorOpen;},
    set doorOpen(value){door.doorOpen=value;},
    nearbyDoor:door.nearbyDoor,
    interact:door.interact,
    blocked(x,z) {
      return door.blocked(x,z)||(!journey.marks.dogFreed &&
        Math.abs(z-gateZ)<.23&&Math.abs(x-gateX)<gateWidth/2);
    },
  };
}
