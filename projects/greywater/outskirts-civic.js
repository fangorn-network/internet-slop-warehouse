import * as T from 'three';
import { metricUV } from '../mercy-moving/materials.js';
import { entryDoor, structureKit, wallOpening } from './outskirts-structure.js';

export function buildCivic(lot,palette,furnish,towerModel) {
  const kit = structureKit(lot.name);
  const w=lot.width, d=lot.depth;
  const front=-d/2, back=d/2;
  const rect={x0:-w/2,x1:w/2,z0:front,z1:back};
  function plaque(text,x,y,z,yaw=0,options) {
    kit.board(text,x,y,z,yaw,options);
  }
  function piece(mat,x,y,z,width,height,depth,solid=true) {
    kit.box(mat,x,y,z,width,height,depth,solid?'wall':undefined);
  }
  function furniture(id,x,z,width,depth,rotation=0,height=.72) {
    furnish(id,kit.root,x,0,z,width,depth,rotation);
    piece(null,x,height/2,z,width,height,depth);
  }
  function finishFloor(mat,x,z,width,depth) {
    const geometry=metricUV(new T.PlaneGeometry(width,depth).rotateX(-Math.PI/2),mat);
    const mesh=new T.Mesh(geometry,mat);
    mesh.position.set(x,.012,z);
    kit.root.add(mesh);
  }
  function bench(x,z) {
    piece(palette.wood,x,.47,z,1.65,.085,.40,false);
    piece(palette.wood,x,.76,z+.19,1.65,.29,.08,false);
    for (const dx of [-.64,.64]) {
      piece(palette.steel,x+dx,.22,z,.075,.45,.37);
      piece(palette.steel,x+dx,.56,z+.156,.064,.38,.063,false);
    }
  }
  kit.slab(lot.civic==='park'?null:palette.concrete,rect,0);
  let tower, door, rooms = [];

  if (lot.civic==='waterTower') {
    const tank = towerModel.clone();
    tank.name='Riveted municipal water tower';
    tank.position.set(0,0,.55);
    kit.root.add(tank);
    for (const x of [-1.83,1.83]) for (const z of [-1.29,2.39]) {
      piece(null,x,1,z,.76,2,.76);
    }
    piece(null,0,1,.55,.44,2,.44);
    for (const x of [-2.12,-.25]) piece(palette.steel,x,.51,front+.47,.068,1.02,.068);
    plaque(lot.name.toUpperCase(),-1.18,1.06,front+.42,Math.PI,{width:2.0,subtitle:'MUNICIPAL WATER SUPPLY'});
    tower = {id:lot.id,name:lot.name,x:0,z:front+.72};
  } else if (lot.civic==='park') {
    kit.slab(palette.concrete,{x0:-1.1,x1:1.1,z0:front,z1:back},.045,.06);
    kit.slab(palette.concrete,{x0:-w*.40,x1:w*.40,z0:-.79,z1:.79},.045,.06);
    for (const x of [-w*.31,w*.31]) {
      for (const z of [-d*.28,d*.28]) {
        for (const dz of [-.29,.29]) {
          piece(palette.masonry.brown,x,.175,z+dz,2.46,.35,.14);
          piece(palette.concrete,x,.357,z+dz,2.50,.072,.17,false);
        }
        for (const dx of [-1.16,1.16]) piece(palette.masonry.brown,x+dx,.175,z,.14,.35,.52);
        piece(palette.wood,x,.27,z,2.17,.041,.45,false);
      }
      bench(x,0);
    }
    for (const x of [-1.9,1.9]) {
      piece(palette.steel,x,.90,back-1.67,.075,1.8,.075);
      piece(palette.steel,x,.90,back-.54,.075,1.8,.075);
    }
    piece(palette.steel,0,1.79,back-1.10,3.86,.077,.075,false);
    for (const x of [-.69,.69]) {
      for (const dx of [-.22,.22]) piece(palette.hardware,x+dx,1.11,back-1.10,.025,1.33,.023,false);
      piece(palette.dark,x,.46,back-1.10,.52,.07,.24,false);
    }
    piece(palette.steel,-2.83,.54,front+.75,.077,1.08,.079);
    plaque(lot.name.toUpperCase(),-2.83,1.19,front+.75,Math.PI,{width:2.2,subtitle:'TOWN PARK'});
  } else {
    door=entryDoor(kit,palette,front,1.62);
    const brick=palette.masonry.ochre;
    const windows=[[-w*.32,2.66,1.04,2.57],[w*.32,2.66,1.04,2.57]];
    const frontDoors=[windows[0],[0,1.62,0,2.29],windows[1]];
    const rearDoors=[windows[0],[0,1.65,0,2.29],windows[1]];
    const ceiling=3.28;
    wallOpening(kit,brick,'x',front,rect.x0,rect.x1,0,ceiling,frontDoors);
    wallOpening(kit,brick,'x',back,rect.x0,rect.x1,0,ceiling,rearDoors);
    for (const z of [front,back]) for (const [x,span,low,high] of windows) {
      piece(palette.doorGlass,x,(low+high)/2,z,span,high-low,.055);
      for (const dx of [-.44,.44]) piece(palette.aluminum,x+dx,1.8,z, .074,1.62,.085,false);
      piece(palette.trim,x,1.02,z,span+.15,.075,.32,false);
    }
    for (const x of [rect.x0,rect.x1]) wallOpening(kit,brick,'z',x,front,back,0,ceiling);
    piece(palette.dark,0,ceiling+.08,0,w+.22,.18,d+.22);
    piece(palette.trim,0,2.92,front-.085,w,.11,.18,false);
    plaque(lot.name.toUpperCase(),0,2.68,front-.13,Math.PI,{width:5.3,height:.48});
    plaque('SCHOOL OFFICE',0,2.43,front+.44,0,{width:1.77});
    for (const side of [-1,1]) {
      const partition=side*2.15, roomX=side*6;
      finishFloor(palette.wood,side*(w/2+2.15)/2,0,w/2-2.35,d-.2);
      wallOpening(kit,palette.plaster,'z',partition,front,back,0,ceiling,[[-2.25,1.42,0,2.23],[2.33,1.42,0,2.23]]);
      plaque(side<0?'CLASSROOM 1':'CLASSROOM 2',partition-side*.12,2.26,-2.25,-side*Math.PI/2,{width:1.62});
      plaque(side<0?'READING CORNER':'ART SUPPLIES',partition-side*.12,2.26,2.33,-side*Math.PI/2,{width:1.62});
      piece(palette.green,roomX,1.76,front+.16,4.18,1.1,.11,false);
      piece(palette.trim,roomX,1.18,front+.26,4.35,.085,.17,false);
      for (const x of [roomX-1.44,roomX+1.44]) for (const z of [-2.57,-.35,1.87]) {
        piece(palette.wood,x,.72,z,.91,.075,.55);
        piece(palette.steel,x,.34,z,.65,.63,.48,false);
        piece(palette.aluminum,x,.38,z+.55,.47,.68,.34);
      }
      furniture('cabinet',roomX,back-.6,2.04,.55);
      for (const z of [front+.145,back-.145]) {
        piece(palette.trim,side*(w/2+2.15)/2,.068,z,w/2-2.27,.123,.034,false);
      }
      piece(palette.trim,side*(w/2-.11),.068,0,.038,.123,d-.22,false);
      const turn=-side*Math.PI/2;
      furnish('outlet',kit.root,side*(w/2-.115),.275,back-1.33,.022,.078,turn);
      piece(palette.hardware,side*(w/2-.124),2.31,back-.87,.026,.15,.40,false);
      for (let slat=0;slat<5;slat++) {
        piece(palette.dark,side*(w/2-.141),2.26+slat*.026,back-.87,.017,.009,.35,false);
      }
      for (const z of [front+.27,back-.27]) {
        piece(palette.hardware,roomX+.41,.026,z,.43,.019,.15,false);
        for (let slat=0;slat<8;slat++) {
          piece(palette.dark,roomX+.25+slat*.046,.037,z,.014,.007,.105,false);
        }
      }
      plaque(side<0?'LIBRARY DAY · FRIDAY':'ART CLUB · TUESDAY',roomX,2.50,back-.14,Math.PI,{width:2.1,color:'#545b4c'});
      kit.light(palette,roomX,3.09,-1.36);
      kit.light(palette,roomX,3.09,2.16);
      rooms.push({x:roomX,z:-2.25,y:0});
    }
    for (let i=0;i<7;i++) {
      const z=-2.95+i*.50;
      piece(palette.steel,-1.64,.87,z,.37,1.72,.43);
      piece(palette.aluminum,-1.44,1.00,z,.031,.06,.15,false);
    }
    kit.light(palette,.34,3.10,0);
    plaque('PLAY YARD',0,2.54,back-.1,Math.PI,{width:1.4});
  }
  kit.finish();
  return {
    ...kit,rect,tower,rooms,
    get doorOpen(){return door?.doorOpen??false;},
    set doorOpen(value){if (door) door.doorOpen=value;},
    nearbyDoor:p=>door?.nearbyDoor(p),
    blocked:(x,z)=>door?.blocked(x,z),
    interact:p=>door?.interact(p),
  };
}
