import { rng } from '../../parts/worldgen.js';
import { cutSlab, stairOpening, switchback } from './outskirts-stairs.js';
import { entryDoor, STOREY, structureKit, wallOpening } from './outskirts-structure.js';

const districtTitles = {
  mall:['GREYWATER GALLERIA','ARCADE · FOOD COURT'],
  pool:['GREYWATER AQUATIC CENTER','PUBLIC SWIM · SERVICE DECK'],
  civic:['MUNICIPAL SERVICES','PERMITS · RECORDS · HEARINGS'],
};

function shutter(kit,palette,mat,x,z,y,width,name) {
  kit.box(mat,x,y+1.12,z,width,2.24,.11,'wall');
  for (let h=.15;h<2.24;h+=.16) kit.box(palette.dark,x,y+h,z-.062,width,.023,.026);
  kit.board(name,x,y+2.50,z-.10,Math.PI,{width:width-.15});
}

export function buildDistrictKit(lot,palette,furnish,hotel,hotelFurnish) {
  const kit = structureKit(lot.name);
  const random = rng(lot.seed);
  const {landmark:type,width:w,depth:d} = lot;
  const front = -d/2, back = d/2;
  const rect = {x0:-w/2,x1:w/2,z0:front,z1:back};
  const levels = lot.floors;
  const floor = type==='pool'?hotel.tile:palette.concrete;
  const outer = type==='pool'?hotel.facing:type==='civic'?palette.masonry.ochre:palette.masonry.cream;
  const stair = levels>1 ? stairOpening(-w*.345,front+2.08) : undefined;
  const voidAt = {x0:-5.10,x1:4.55,z0:-2.24,z1:2.17};
  const groundCuts = [], stairs = [], decks = [], rooms = [], annexes = [];

  for (let level=0;level<levels;level++) {
    const y = level*STOREY;
    decks.push({y,label:`Floor ${level+1} · ${level?(type==='mall'?'Mezzanine':'Hearings'):(type==='pool'?'Deck':type==='mall'?'Arcade':'Permits')}`});
    const frontOpenings = [[-w*.28,2.45,1.01,2.41],[0,1.48,0,2.24],[w*.28,2.45,1.01,2.41]];
    if (level) frontOpenings.splice(1,1);
    wallOpening(kit,outer,'x',front,rect.x0,rect.x1,y,STOREY,frontOpenings);
    wallOpening(kit,outer,'x',back,rect.x0,rect.x1,y,STOREY,level?[]:[[0,1.8,0,2.30]]);
    for (const [x,width,bottom,top] of frontOpenings) {
      if (!bottom) continue;
      kit.box(palette.glass,x,y+(bottom+top)/2,front,width,top-bottom,.06,'wall');
      kit.box(palette.aluminum,x,y+(bottom+top)/2,front-.048,.06,top-bottom,.07);
    }
    for (const x of [rect.x0,rect.x1]) {
      wallOpening(kit,outer,'z',x,front,back,y,STOREY);
      kit.box(palette.trim,x,y+.15,0,.21,.30,d);
    }
    for (const x of [-w*.30,0,w*.3]) {
      for (const z of [front+1.1,back-1.2]) kit.light(palette,x,y+2.73,z);
    }
  }
  kit.box(palette.dark,0,levels*STOREY-.09,0,w+.26,.18,d+.3,'wall');
  const [title,subtitle] = districtTitles[type];
  kit.board(title,0,2.68,front-.11,Math.PI,{width:6.8,height:.47,subtitle});
  kit.board('PUBLIC WAY',0,2.47,back-.10,Math.PI,{width:1.7});
  kit.board('PUBLIC WAY',0,2.47,back+.10,0,{width:1.7});
  const door = entryDoor(kit,palette,front);

  if (stair) {
    stairs.push(switchback(kit,stair,0,STOREY,palette,{bottom:true,top:true}));
    kit.board(type==='mall'?'FOOD COURT ↑':'HEARINGS ↑',stair.x,2.08,stair.z-.12,Math.PI,{width:2.28});
    const slabs = cutSlab(rect,stair).flatMap(piece=>type==='mall' ? cutSlab(piece,voidAt) : [piece]);
    for (const piece of slabs) kit.slab(floor,piece,STOREY);
  }

  function fixture(id,at,y,w,d,angle=0,assets=furnish,height=.85) {
    const rotated = Math.abs(Math.sin(angle))>.5;
    const width = rotated?d:w, depth = rotated?w:d;
    assets(id,kit.root,at.x,y,at.z,width,depth,angle);
    kit.box(null,at.x,y+height/2,at.z,width,height,depth,'wall');
  }

  if (type==='mall') {
    const stores = ['SOUND WORLD','FILM IN ONE HOUR','CRESCENT SHOES','CUT & CURL'];
    const offset = random()<.5?0:2;
    for (const [i,x] of [-7.6,-3.8,3.8,7.6].entries()) {
      shutter(kit,palette,palette.steel,x,4.62,0,3.28,stores[(i+offset)%stores.length]);
      kit.box(palette.dark,x,.12,-.12,1.74,.24,.46);
    }
    const {x0,x1,z0,z1} = voidAt;
    for (const x of [x0,x1]) {
      kit.rail(palette.aluminum,x,STOREY+.97,(z0+z1)/2,z1-z0);
      kit.box(null,x,STOREY+.48,(z0+z1)/2,.085,.96,z1-z0,'wall');
    }
    for (const z of [z0,z1]) {
      kit.box(palette.aluminum,(x0+x1)/2,STOREY+.97,z,x1-x0,.075,.085);
      for (let i=0;i<=12;i++) kit.box(palette.aluminum,x0+(x1-x0)*i/12,STOREY+.46,z,.045,.92,.06);
      kit.box(null,(x0+x1)/2,STOREY+.48,z,x1-x0,.96,.085,'wall');
    }
    for (const x of [-7.70,-3.78,3.78,7.70]) {
      if (x<-6) continue;
      fixture('table',{x,z:3.70},STOREY,1.22,.66);
      fixture('stool',{x:x-.62,z:3.08},STOREY,.36,.36,0,furnish,.48);
    }
    const counterX = 7.48, menu = random()<.5?'MONDAY MEATLOAF':'TUESDAY TUNA MELT';
    kit.box(palette.red,counterX,STOREY+.52,-.45,3.75,1.04,.74,'wall');
    for (const dx of [-1.22,-.42,.36,1.18]) {
      kit.box(palette.trim,counterX+dx,STOREY+1.065,-.44,.52,.045,.38);
      kit.box(palette.rubber,counterX+dx,STOREY+1.108,-.45,.34,.054,.25);
    }
    kit.board('YESTERDAY’S LUNCH',counterX,STOREY+2.27,-.7,0,{width:3.25,height:.52,subtitle:menu});
    kit.light(palette,counterX,STOREY+2.74,1);
    rooms.push({x:6.3,z:2.89,y:STOREY});
  }

  if (type==='civic') {
    const permits = ['BUILDING PERMITS','OCCUPANCY','RIGHT OF WAY'];
    for (const [pos,name] of permits.entries()) {
      const x = 3+pos*2.82;
      kit.box(palette.wood,x,.52,-2.76,2.53,1.04,.68,'wall');
      kit.box(palette.doorGlass,x,1.84,-2.93,2.53,.87,.06,'wall');
      kit.board(name,x,2.40,-3.04,Math.PI,{width:2.52});
    }
    const reverse = random()<.5;
    for (let level=0;level<2;level++) {
      const y = level*STOREY;
      const roomX = (level?3.75:4.18)+(random()-.5)*.54;
      wallOpening(kit,palette.plaster,'z',roomX,front+3.7,back,y,2.85,
        [[.02,1.45,0,2.22],[3.55,1.42,0,2.22]]);
      wallOpening(kit,palette.plaster,'x',1.82,roomX,w/2,y,2.85,[[7.6,1.36,0,2.22]]);
      const serviceX = -4.46;
      wallOpening(kit,palette.plaster,'z',serviceX,.74,back,y,2.85,[[2.17,1.5,0,2.22],[4.69,1.45,0,2.22]]);
      wallOpening(kit,palette.plaster,'x',3.56,rect.x0,serviceX,y,2.85,[[-7.66,1.45,0,2.22]]);
      kit.board(level?'STAFF ONLY':'PERMIT ARCHIVE',serviceX+.12,y+2.24,2.17,Math.PI/2,{width:1.72});
      kit.board(level?'PUBLIC GALLERY':'DUPLICATES',serviceX+.12,y+2.24,4.69,Math.PI/2,{width:1.72});
      kit.board(level?'HEARING ROOM 2':'RECORDS A–M',roomX-.12,y+2.22,.02,-Math.PI/2,{width:1.7});
      kit.board(level?'HEARING ROOM 2':'RECORDS N–Z',roomX-.12,y+2.22,3.55,-Math.PI/2,{width:1.7});
      kit.board(reverse?'EXIT →  /  PERMITS ←':'EXIT ←  /  PERMITS →',.4,y+2.35,2.4,Math.PI,{width:2.75});
      kit.board(reverse?'← EXIT  /  PERMITS →':'→ EXIT  /  PERMITS ←',.4,y+2.35,2.44,0,{width:2.75});
      for (const x of [6.85,9.38]) {
        for (const z of [-.82,3.35]) fixture(level?'table':'shelf',{x,z},y,1.62,.61,Math.PI/2);
      }
      rooms.push({x:6.03,z:.02,y},{x:6.03,z:3.55,y});
      fixture(level?'stool':'shelf',{x:-9.15,z:2.41},y,1.60,.61,Math.PI/2);
      kit.light(palette,-7.70,y+2.73,4.23);
      annexes.push({x:-7.66,z:2.17,y},{x:-7.66,z:4.69,y});
      kit.light(palette,7.25,y+2.73,0);
    }
    kit.board('STAIR B  /  NO STAIR A',stair.x,STOREY+2.02,stair.z-.14,Math.PI,{width:2.25});
  }

  if (type==='pool') {
    for (const side of [-1,1]) {
      const x = side*(5.42+random()*.45), width = 4.55, z0 = -2.52, z1 = 3.34;
      const basin = {x0:x-width/2,x1:x+width/2,z0,z1};
      groundCuts.push(basin);
      kit.slab(hotel.tile,basin,-.64,.20);
      for (const edge of [basin.x0,basin.x1]) {
        kit.box(hotel.tile,edge,-.33,(z0+z1)/2,.13,.66,z1-z0,'wall');
        kit.rail(hotel.steel,edge,.91,(z0+z1)/2,z1-z0);
        kit.box(null,edge,.43,(z0+z1)/2,.08,.86,z1-z0,'wall');
      }
      kit.box(hotel.tile,x,-.33,z1,width,.66,.13,'wall');
      const wing = (width-1.52)/2;
      for (const dx of [-1,1]) {
        kit.box(hotel.tile,x+dx*(.76+wing/2),-.32,z0,wing,.64,.14,'wall');
        kit.box(hotel.steel,x+dx*(.76+wing/2),.47,z0,wing,.94,.08,'wall');
        hotelFurnish('pool-rail',kit.root,x+dx*.73,0,z0+.04,.25,1.16,Math.PI);
        kit.box(null,x+dx*.73,.44,z0+.30,.07,.88,.96,'wall');
      }
      for (let i=0;i<3;i++) {
        kit.slab(hotel.tile,{x0:x-.76,x1:x+.76,z0:z0+i*.28,z1:z0+(i+1)*.28},-.16*(i+1));
      }
      if (side>0) kit.box(hotel.water,x,-.33,(z0+z1)/2,width-.13,.014,z1-z0-.14);
      kit.board(side>0?'SHALLOW POOL':'BASIN DRAINED',x,2.12,back-.12,Math.PI,{width:2.4});
      fixture('pool-chaise',{x:x+side*3.16,z:-.62},0,.70,1.75,0,hotelFurnish,.67);
      fixture('pool-chaise',{x:x+side*3.16,z:2.13},0,.70,1.75,0,hotelFurnish,.67);
      rooms.push({x,z:1.25,y:-.64});
    }
    kit.board('MAINTENANCE WALK',0,2.48,3.48,Math.PI,{width:2.58});
  }

  for (const piece of groundCuts.reduce((pieces,hole)=>pieces.flatMap(piece=>cutSlab(piece,hole)),[rect])) {
    kit.slab(floor,piece,0);
  }
  kit.finish();
  return {
    ...kit,rect,groundCuts,decks,stairs,rooms,annexes,
    get doorOpen(){return door.doorOpen;},set doorOpen(value){door.doorOpen=value;},
    nearbyDoor:door.nearbyDoor,blocked:door.blocked,interact:door.interact,
  };
}
