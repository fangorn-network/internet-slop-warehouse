import * as T from 'three';
import { material, sign } from './buildings.js';
import { finishTowerRoof } from './outskirts-tower.js';
import { cutSlab, stairOpening, switchback } from './outskirts-stairs.js';
import { referenceInterior } from './reference-interior-plan.js';
import { dressHomeWindow, dressReferenceInterior } from './reference-interiors.js';
import { shatteredPane } from './reference-decay.js';

export const STOREY = 3;
const boxGeometry = new T.BoxGeometry(1,1,1);
boxGeometry.userData.shared = true;

export function structureKit(name) {
  const root = new T.Group();
  root.name = name;
  const batches = new Map(), solids = [], floors = [], lightPositions = [];
  function box(mat,x,y,z,w,h,d,shape,angle=0) {
    if (Math.min(w,h,d)<=0) return;
    if (mat) {
      if (!batches.has(mat)) batches.set(mat,[]);
      batches.get(mat).push([x,y,z,w,h,d,angle]);
    }
    if (shape) {
      const bounds = {x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0:y-h/2,y1:y+h/2,floor:shape==='floor'};
      if (shape==='window-opening') bounds.windowOpening=true;
      if (shape==='player-only') bounds.playerOnly=true;
      solids.push(bounds);
      if (bounds.floor) floors.push(bounds);
    }
  }
  function slab(mat,rect,y,thickness=.16) {
    const {x0,x1,z0,z1} = rect;
    box(mat,(x0+x1)/2,y-thickness/2,(z0+z1)/2,x1-x0,thickness,z1-z0,'floor');
  }
  function rail(mat,x,y,z,run,rise=0) {
    if (!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push([x,y,z,.07,.07,Math.hypot(run,rise),-Math.atan2(rise,run)]);
    for (const offset of [-.38,0,.38]) {
      box(mat,x,y-.4+rise*offset,z+run*offset,.046,.84,.046);
    }
  }
  function board(text,x,y,z,yaw=0,{width=1.65,height=.28,color='#354341',subtitle}={}) {
    const face = sign(text,width,height,color,{subtitle,font:'bold 66px Arial'});
    face.position.set(x,y,z);
    face.rotation.y = yaw;
    root.add(face);
  }
  function light(palette,x,y,z) {
    box(palette.dark,x,y,z,.96,.07,.27);
    box(palette.warm,x,y-.043,z,.88,.035,.22);
    lightPositions.push({x,y:y-.32,z});
  }
  function finish() {
    const transform = new T.Object3D();
    for (const [mat,boxes] of batches) {
      const mesh = new T.InstancedMesh(boxGeometry,mat,boxes.length);
      for (const [i,[x,y,z,w,h,d,angle]] of boxes.entries()) {
        transform.position.set(x,y,z);
        transform.rotation.x = angle;
        transform.scale.set(w,h,d);
        transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
      }
      root.add(mesh);
    }
    batches.clear();
  }
  return {root,solids,floors,lightPositions,box,slab,rail,board,light,finish};
}

export function wallOpening(kit,mat,axis,at,lo,hi,y,height,openings=[],thickness=.18) {
  function segment(start,end,bottom,top) {
    const center = (start+end)/2, span = end-start;
    kit.box(mat,axis==='x'?center:at,y+(bottom+top)/2,axis==='x'?at:center,
      axis==='x'?span:thickness,top-bottom,axis==='x'?thickness:span,'wall');
  }
  let edge = lo;
  for (const [center,width,bottom,top] of openings) {
    const start = center-width/2, end = center+width/2;
    segment(edge,start,0,height);
    segment(start,end,0,bottom);
    segment(start,end,top,height);
    edge = end;
  }
  segment(edge,hi,0,height);
}

export function entryDoor(kit,palette,z,width=1.48,x=0,wooden=false,swing=1) {
  const hinge = x-(width/2-.023)*swing, length = width-.046;
  const pivot = new T.Group();
  pivot.position.set(hinge,0,z);
  pivot.scale.x=swing;
  kit.root.add(pivot);
  for (const [mat,x,y,w,h] of [
    [wooden?palette.doorWood:palette.doorGlass,length/2,1.22,length-.14,1.82],
    [palette.serviceDoor,length/2,.16,length,.32],
    [palette.aluminum,length/2,2.18,length,.09],
    [palette.aluminum,.035,1.17,.07,2.12],
    [palette.aluminum,length-.035,1.17,.07,2.12],
    [palette.hardware,length-.17,1.03,.037,.28],
  ]) {
    const mesh = new T.Mesh(boxGeometry,mat);
    mesh.position.set(x,y,mat===palette.hardware?-.055:0);
    mesh.scale.set(w,h,.055);
    pivot.add(mesh);
  }
  let open = false;
  const distance = (x,at,angle) => {
    const dx = (x-hinge)*swing, dz = at-z, cos = Math.cos(angle), sin = Math.sin(angle);
    const along = Math.max(0,Math.min(length,dx*cos+dz*sin));
    return Math.hypot(dx-along*cos,dz-along*sin);
  };
  function set(value) {
    open = value;
    pivot.rotation.y = open ? -swing*Math.PI/2 : 0;
  }
  const nearbyDoor = p => Math.abs(p.y??0)<.33 && distance(p.x,p.z,0)<1.36;
  return {
    leaf:pivot,
    get doorOpen(){return open;},
    set doorOpen(value){set(value);},
    nearbyDoor,
    blocked:(x,z)=>distance(x,z,open?Math.PI/2:0)<.28,
    interact(p) {
      if (!nearbyDoor(p)) return false;
      for (let i=0;i<=12;i++) if (distance(p.x,p.z,i*Math.PI/24)<.31) return false;
      set(!open);
      return true;
    },
  };
}

export function buildStack(lot,palette,furnish,{kind=lot.kind,basement,roof=lot.tower,referenceFinishes}={}) {
  const kit = structureKit(lot.name);
  const {width:w,depth:d,floors} = lot;
  const front = -d/2, back = d/2;
  const rect = {x0:-w/2,x1:w/2,z0:front,z1:back};
  const shaft = stairOpening(-w*.26,front+2.12);
  const low = basement ? -4 : 0;
  const highest = roof ? floors : floors-1;
  const stairs = [], rooms = [], decks = [], interiorPlans = [];
  const outer = lot.colonia || kind==='duplex' ? palette.siding[Math.floor(lot.tint*palette.siding.length)]
    : palette.masonry.brown;
  const window = material('#687f80',.26,{transparent:true,opacity:.40,depthWrite:false});
  const level = index => index*STOREY;
  const damaged = referenceFinishes && lot.civic==='duplex';
  for (let i=low;i<highest;i++) {
    stairs.push(switchback(kit,shaft,level(i),level(i+1),palette,{bottom:i===low,top:i+1===highest}));
  }

  for (let i=low;i<=highest;i++) {
    const y = level(i);
    // Keep the slab opening from the same rectangle as the flights and guards.
    const pieces = i===low ? [rect] : cutSlab(rect,shaft);
    for (const piece of pieces) kit.slab(i<0?palette.rubber:i===highest&&roof?palette.dark:palette.wood,piece,y);
    const onRoof = i===highest && roof;
    decks.push({y,label:i<0?(i===low?'B4 · Lost Property':`B${-i}`):onRoof?'Roof':`Floor ${i+1}`});
    const label = i<0 ? (i===low?'LOST PROPERTY':`B${-i} / SERVICE`) :
      onRoof?'ROOF':`FLOOR ${lot.tower && i>0 && (lot.seed+i)%4===0?i+2:i+1}`;
    kit.board(label,shaft.x,y+2.13,shaft.z-.12,Math.PI,{width:1.48});
    if (onRoof) {
      finishTowerRoof(kit,rect,y,outer,palette);
      continue;
    }

    const glassOpenings = axis => [-axis*.35,axis*.35].map(x=>[x,axis*.18,.85,2.44]);
    const frontOpenings = glassOpenings(w);
    if (i===0) frontOpenings.splice(1,0,[0,1.48,0,2.24]);
    const backOpenings = lot.tower && i>=0 ? [[0,1.62,0,2.24]] : [];
    wallOpening(kit,outer,'x',front,rect.x0,rect.x1,y,STOREY,i<0?[]:frontOpenings);
    wallOpening(kit,outer,'x',back,rect.x0,rect.x1,y,STOREY,backOpenings);
    for (const x of [rect.x0,rect.x1]) {
      const openings = i===low && basement && x<0 ? [[front+1.1,1.65,0,2.24]] : i<0 ? [] : glassOpenings(d);
      wallOpening(kit,outer,'z',x,front,back,y,STOREY,openings);
      for (const [z,span,bottom] of openings) {
        if (!bottom) continue;
        if (damaged && x>0 && z<0 && i>0) {
          shatteredPane(kit.root,x,y+1.645,z,span,1.59,Math.PI/2,lot.seed+i);
          kit.box(null,x,y+1.645,z,.035,1.59,span,'wall');
        } else kit.box(window,x,y+1.645,z,.035,1.59,span,'wall');
        kit.box(palette.trim,x,y+.81,z,.24,.08,span+.1);
      }
    }
    for (const [x,span,bottom] of frontOpenings) {
      if (bottom===0) continue;
      if (damaged && x>0) {
        shatteredPane(kit.root,x,y+1.645,front,span,1.59,0,lot.seed+i);
        kit.box(null,x,y+1.645,front,span,1.59,.035,'wall');
      } else kit.box(window,x,y+1.645,front,span,1.59,.035,'wall');
      kit.box(palette.trim,x,y+.81,front,span+.1,.08,.24);
      kit.box(palette.trim,x,y+1.57,front,.055,1.57,.08);
    }
    kit.box(palette.trim,0,y+2.83,front-.11,w,.12,.12);
    kit.light(palette,0,y+2.75,front+1.10);
    if (i>=0) {
      const partition = w*.13, roomZ = Math.min(back-1.45,1.05);
      wallOpening(kit,palette.plaster,'z',partition,front,back,y,2.85,[[roomZ,1.36,0,2.26]]);
      kit.board(lot.civic==='duplex'?(i===0?'LIVING ROOM':'BEDROOM'):i===0?'RECEPTION':kind==='duplex'?'SITTING ROOM':'OFFICE',partition-.11,y+2.27,roomZ,-Math.PI/2);
      const deskX = w*.32, deskZ = front+1.26;
      const plan = referenceFinishes && lot.civic==='duplex' ? referenceInterior(lot,i) : null;
      if (plan) {
        interiorPlans.push(plan);
        dressReferenceInterior(plan,{
          root:kit.root,y,palette,finishes:referenceFinishes,seed:lot.seed,
          box:(x,y,z,w,h,d,mat,solid)=>kit.box(mat,x,y,z,w,h,d,solid?'wall':undefined),
          prop(id,x,y,z,w,d,yaw,solid) {
            const height=furnish(id,kit.root,x,y,z,w,d,yaw);
            if (solid) kit.box(null,x,y+height/2,z,w,height,d,'wall');
            return height;
          },
        });
        for (const {id,focus:[x,z]} of plan.rooms) {
          kit.box(palette.dark,x,y+2.804,z,.18,.14,.16);
          if (id==='living') kit.light(palette,x,y+2.73,z);
          else kit.box(palette.dark,x,y+2.73,z,.96,.081,.27);
        }
        const fabric=referenceFinishes.curtains[Number(plan.worn)];
        dressHomeWindow(kit,palette,fabric,w*.35,y,front+.16,w*.18);
        dressHomeWindow(kit,palette,fabric,w/2-.16,y,-d*.35,d*.18,true);
      } else if (lot.civic==='duplex') {
        const fit = (id,x,z,width,depth,height) => {
          furnish(id,kit.root,x,y,z,width,depth);
          kit.box(null,x,y+height/2,z,width,height,depth,'wall');
        };
        if (i===0) {
          fit('sofa',deskX,deskZ,1.90,.83,.81);
          fit('table',w*.38,back-1.68,1.43,.92,.74);
          fit('stool',w*.26,back-1.72,.38,.41,.49);
          kit.box(palette.rubber,deskX,y+.012,(deskZ+roomZ)/2,2.43,.02,1.62);
        } else {
          fit('bed',deskX,front+1.53,1.64,2.21,.66);
          fit('cabinet',w*.35,back-.63,1.57,.55,1.10);
          kit.box(palette.green,deskX,y+.012,roomZ,2.25,.02,1.36);
        }
      } else {
        furnish(kind==='duplex'?'sofa':'table',kit.root,deskX,y,deskZ,1.7,.73);
        kit.box(null,deskX,y+.35,deskZ,1.7,.70,.73,'wall');
      }
      rooms.push({x:deskX,z:roomZ,y});
      if (!plan) kit.light(palette,deskX,y+2.75,roomZ);
    }
  }
  if (!roof) {
    const top = level(highest+1);
    kit.box(lot.colonia?palette.clay:palette.trim,0,top-.09,0,w+.28,.18,d+.28,'wall');
  }
  if (kind==='duplex' && !lot.colonia && !roof) {
    const rise = 1.48, span = d/2+.28, roofY = level(highest+1);
    for (const side of [-1,1]) {
      kit.box(palette.dark,0,roofY+rise/2,side*span/2,w+.45,.17,Math.hypot(span,rise),undefined,
        side*Math.atan2(rise,span));
    }
    for (const x of [rect.x0,rect.x1]) for (let i=0;i<8;i++) {
      kit.box(outer,x,roofY+(i+.5)*rise/8,0,.16,rise/8,d*(1-i/8));
    }
  }
  const lowerRooms = basement?.(kit,level(low),rect);
  kit.board(lot.name.toUpperCase(),0,2.58,front-.12,Math.PI,{width:Math.min(5.4,w-.6),height:.38});
  const door = entryDoor(kit,palette,front);
  kit.finish();
  return {
    ...kit,stairs,decks,rooms,rect,interiorPlans,lowerRooms,groundCuts:basement?[shaft]:[],liftDecks:roof?decks:undefined,
    get doorOpen(){return door.doorOpen;},set doorOpen(value){door.doorOpen=value;},
    nearbyDoor:door.nearbyDoor,blocked:door.blocked,interact:door.interact,
  };
}
