import { duplexPlan } from './duplex-plan.js';
import { ageUpholstery, dressHomeWindow, dressReferenceInterior } from './reference-interiors.js';
import { shatteredPane } from './reference-decay.js';
import { cutSlab } from './outskirts-stairs.js';
import { entryDoor, structureKit, wallOpening } from './outskirts-structure.js';
import { sign } from './buildings.js';
import { duplexSiding } from './duplex-siding.js';
import { fixtureIdentity } from '../../parts/abandoned-interior.js';
import { dressDuplexEntry } from './duplex-entry.js';
import { duplexServices } from './duplex-services.js';

const movable=new Set(['book','mug','tableLamp','kettle','stool','crt']);

export function buildDuplex(lot,palette,furnish,finishes) {
  const plan=duplexPlan(lot), kit=structureKit(lot.name);
  const {root,box}=kit;
  const {width:w,depth:d,hand,unit}=lot;
  const {entryX,stair,hallWall,handIn}=plan;
  const x0=-w/2, x1=w/2, front=-d/2, back=d/2, rect={x0,x1,z0:front,z1:back};
  const partyX=-hand*w/2, outerX=-partyX, roomX=handIn*hallWall;
  const {plaster,trim,wood,doorWood,concrete,dark}=palette;
  const outer=plaster;
  const siding=duplexSiding(kit,finishes.siding,palette,lot.seed,unit);
  const service=duplexServices(kit,palette,furnish,lot,plan);
  const objects=[],propBodies=[];
  const stairPath=[{x:stair.x,z:stair.z0-.36,y:0},{x:stair.x,z:stair.z1+.36,y:3}];
  dressDuplexEntry(kit,lot,plan,finishes,palette);
  for (let floor=0;floor<2;floor++) {
    const y=floor*3, interior=plan.levels[floor], height=2.98;
    for (const piece of floor ? cutSlab(rect,stair.bounds) : [rect]) kit.slab(wood,piece,y);
    box(plaster,partyX+hand*.088,y+height/2,0,.176,height,d,'wall');
    const frontWindow=[-handIn*.81,1.75,.83,2.39];
    const fronts=(floor?[frontWindow]:[frontWindow,[entryX,1.08,0,2.18]]).sort((a,b)=>a[0]-b[0]);
    wallOpening(kit,outer,'x',front,x0,x1,y,height,fronts);
    const rearWindowX=handIn*.86;
    const backs=[[rearWindowX,1.07,1.17,2.33]];
    wallOpening(kit,outer,'x',back,x0,x1,y,height,backs);
    const rearSash=floor?[3.83,1.12,1.35,2.37]:[2.41,1.36,1.13,2.37];
    const sideOpenings=[[-2.54,1.36,.87,2.37],rearSash];
    wallOpening(kit,outer,'z',outerX,front,back,y,height,sideOpenings);
    for (const [axis,n,wall,openings,lo,hi] of [
      ['x',-1,front,fronts,x0,x1],['x',1,back,backs,x0,x1],['z',hand,outerX,sideOpenings,front,back],
    ]) {
      siding.cladding(axis,n,wall,openings,y,lo,hi);
      for (const opening of openings) siding.casing(axis,n,wall,opening,y);
      service.baseboard(axis,-n,wall,lo,hi,y,openings);
    }
    service.baseboard('z',hand,partyX,front,back,y,[],.176);
    for (const [z,width,low,high] of sideOpenings) {
      box(trim,outerX,y+low,z,.27,.059,width+.13);
      box(palette.glass,outerX,y+(low+high)/2,z,.043,high-low,width,'wall');
    }
    box(palette.glass,rearWindowX,y+1.75,back,1.07,1.16,.04,'wall');
    box(trim,rearWindowX,y+1.16,back,1.17,.057,.21);
    if (unit==='A' || floor===1) {
      box(null,frontWindow[0],y+1.61,front,1.75,1.56,.035,'window-opening');
      shatteredPane(root,frontWindow[0],y+1.61,front,1.75,1.56,0,lot.seed+floor);
    } else box(palette.glass,frontWindow[0],y+1.61,front,1.75,1.56,.035,'wall');
    box(trim,frontWindow[0],y+.815,front,1.90,.064,.28);
    box(trim,frontWindow[0],y+1.61,front,.046,1.56,.07);
    dressHomeWindow(kit,palette,finishes.curtains[floor],frontWindow[0],y,front+.15,1.75);
    const hallOpenings=floor?[[2.36,1.04,0,2.14]]:[[-3.75,1.22,0,2.16],[3.94,1.02,0,2.15]];
    wallOpening(kit,plaster,'z',roomX,front,floor?2.94:back,y,2.87,hallOpenings,.12);
    for (const facing of [-1,1]) service.baseboard('z',facing,roomX,front,floor?2.94:back,y,hallOpenings,.059);
    const roomLeft=Math.min(outerX,roomX), roomRight=Math.max(outerX,roomX);
    const crossOpenings=floor?[]:[[handIn*plan.kitchenDoor,1.25,0,2.13]];
    wallOpening(kit,plaster,'x',floor?2.94:.20,roomLeft,roomRight,y,2.87,crossOpenings,.12);
    for (const facing of [-1,1]) service.baseboard('x',facing,floor?2.94:.20,roomLeft,roomRight,y,crossOpenings,.059);
    if (floor) {
      wallOpening(kit,plaster,'z',handIn*-.40,2.94,back,y,2.87,[[3.74,1.05,0,2.15]],.12);
      box(palette.dark,stair.x,y+.46,stair.z0-.04,stair.width,.92,.08,'wall');
    }
    dressReferenceInterior(interior,{
      root,y,palette,finishes,seed:lot.seed+floor*37,
      box:(x,y,z,w,h,d,mat,solid)=>kit.box(mat,x,y,z,w,h,d,solid?'wall':undefined),
      prop(id,x,y,z,w,d,yaw,solid,path) {
        if (movable.has(id)) {
          const [room,...slot]=path.split('/');
          objects.push({id:fixtureIdentity(lot.parentId,unit,room,slot.join('/')),slot:slot.join('/'),
            kind:id,model:id,x,y:y+.008,z,width:w,depth:d,yaw});
          return 0;
        }
        const placement=furnish(id,root,x,y,z,w,d,yaw,true);
        const {height}=placement;
        if (id==='sofa'||id==='armchair') ageUpholstery(placement.root,interior.worn);
        const isTable=['coffeeTable','table','sideTable'].includes(id);
        if (solid) box(null,x,y+height/2,z,w,height,d,isTable?'player-only':'wall');
        if (!isTable) return height;
        propBodies.push(placement.root);
        return {height,root:placement.root};
      },
    });
    const [lightX,lightZ]=interior.rooms[0].focus;
    box(dark,lightX,y+2.83,lightZ,.26,.11,.24);
    if (unit==='B' || floor===1) kit.light(palette,lightX,y+2.78,lightZ);
  }
  const brickSkin=palette.masonry.brown;
  box(brickSkin,partyX+hand*.26,6.42,2,.52,.95,.75);
  box(dark,partyX+hand*.26,6.92,2,.60,.12,.85);
  box(outer,0,5.96,0,w,.18,d,'wall');
  for (const side of [-1,1]) {
    const span=d/2+.23,rise=1.4;
    box(dark,hand*.11,6+rise/2,side*span/2,w+.22,.15,Math.hypot(span,rise),undefined,side*Math.atan2(rise,span));
  }
  siding.gable(hand,outerX,d,1.4);
  const downspout=outerX-hand*.22;
  box(palette.hardware,downspout,5.92,front-.20,.105,.11,.19);
  box(palette.steel,downspout,unit==='A'?4.95:3.49,front-.18,.062,unit==='A'?1.84:4.79,.069);
  if (unit==='A') box(palette.steel,downspout,.12,front-.49,.067,.079,.87,undefined,.13);
  box(concrete,entryX,-.048,front-.35,1.26,.11,.96);
  const marker=sign(`${lot.address}${unit}`,.58,.20,'#49453c');
  marker.rotation.y=Math.PI;
  marker.position.set(entryX,2.35,front-.108);
  root.add(marker);
  const door=entryDoor(kit,palette,front,1.08,entryX,true,hand);
  siding.finish();
  kit.finish();
  return {
    ...kit,entryX,doorBody:door.leaf,interiorPlans:plan.levels,stairs:[stairPath],devices:service.devices,propBodies,
    decks:[{y:0,label:`Unit ${unit} · Ground floor`},{y:3,label:`Unit ${unit} · Upper floor`}],
    objects:[...objects,...plan.levels.flatMap((interior,floor)=>interior.objects.map(object=>({...object,y:floor*3+.18})))],
    get doorOpen(){return door.doorOpen;},set doorOpen(value){door.doorOpen=value;},
    blocked:door.blocked,
    nearbyDoor:p=>Math.abs(p.x-entryX)<.74 && door.nearbyDoor(p),
    interact:door.interact,
  };
}
