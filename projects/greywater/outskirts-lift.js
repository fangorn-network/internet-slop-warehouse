import * as T from 'three';
import { sign } from './buildings.js';

export function addLift(lot,decks,kit,palette,saved) {
  const back = lot.depth/2;
  const fore = back+.015, aft = back+2.25, center = (fore+aft)/2;
  const top = decks.at(-1).y+2.44;
  const cab = new T.Group();
  kit.root.add(cab);
  function box(w,h,d,x,y,z,mat,parent=kit.root) {
    const mesh = new T.Mesh(new T.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  const metal = palette.aluminum, dark = palette.dark, lamp = palette.warm;
  for (const side of [-1,1]) {
    kit.box(palette.steel,side*.98,top/2,center,.16,top,aft-fore+.14,'wall');
    box(.09,2.27,aft-fore,side*.86,1.14,center,metal,cab);
    box(.10,.058,1.48,side*.78,.94,center+.12,dark,cab);
  }
  kit.box(palette.steel,0,top/2,aft,2.09,top,.17,'wall');
  kit.box(palette.steel,0,top,center,2.09,.17,aft-fore+.16,'wall');
  box(1.72,.12,aft-fore,0,-.06,center,dark,cab);
  box(1.75,.09,aft-fore,0,2.29,center,metal,cab);
  box(1.75,2.27,.07,0,1.13,aft-.13,metal,cab);
  box(1.22,.029,.32,0,2.247,center,lamp,cab);

  function doorPair(y,parent) {
    return [-1,1].map(side=>box(.77,2.20,.072,side*.387,y+1.10,fore,metal,parent));
  }
  let floor = saved?.floor ?? 0, direction = saved?.direction ?? 1;
  let open = saved?.open ?? false, amount = open?1:0, trip;
  cab.position.y = decks[floor].y;
  const doors = decks.map(deck=>doorPair(deck.y,kit.root)), cabDoors = doorPair(0,cab);
  const display = decks.map(({label},i)=>{
    const panel = sign(label.toUpperCase(),1.15,.29,'#394747');
    panel.position.set(0,1.87,aft-.176);
    panel.rotation.y = Math.PI;
    panel.visible = i===floor;
    cab.add(panel);
    return panel;
  });
  for (const {y} of decks) {
    const board = sign('ELEVATOR',1.18,.27,'#414847');
    board.position.set(0,y+2.36,fore-.12);
    board.rotation.y = Math.PI;
    kit.root.add(board);
    box(.12,.28,.072,.91,y+1.14,fore-.12,dark);
    box(.065,.065,.077,.91,y+1.14,fore-.16,lamp);
  }
  const contains = p=>Math.abs(p.x)<.64 && p.z>fore+.34 && p.z<aft-.29;
  const landing = p=>Math.abs(p.x)<1.24 && p.z>fore-1.36 && p.z<=fore+.34;
  const atLevel = y=>decks.findIndex(deck=>Math.abs(deck.y-y)<.04);
  function update(dt) {
    amount = T.MathUtils.clamp(amount+(open?1:-1)*dt*2.65,0,1);
    if (trip && amount===0) {
      trip.time += dt;
      const progress = T.MathUtils.clamp(trip.time/trip.duration,0,1);
      const t = T.MathUtils.smoothstep(progress,0,1);
      cab.position.y = T.MathUtils.lerp(decks[trip.from].y,decks[trip.to].y,t);
      if (progress===1) {
        display[floor].visible = false;
        floor = trip.to;
        display[floor].visible = true;
        trip = undefined;
        open = true;
      }
    }
    for (const [level,pair] of doors.entries()) pair.forEach((door,i)=>{
      door.position.x = (i===0?-1:1)*(.387+(floor===level&&!trip?amount:0)*.79);
    });
    cabDoors.forEach((door,i)=>{door.position.x=(i===0?-1:1)*(.387+amount*.79);});
  }

  update(0);
  return {
    contains,landing,atLevel,update,fore,aft,decks,
    get floor(){return floor;},
    get height(){return cab.position.y;},
    get moving(){return Boolean(trip);},
    snapshot:()=>({floor:trip?.to ?? floor,direction,open:open || Boolean(trip)}),
    next(level) {
      if (level===0) return 1;
      if (level===decks.length-1) return level-1;
      return level+direction;
    },
    canPass(level){return !trip && floor===level && amount>.83;},
    support(p) {
      if (p.z<back-.06 || p.z>=aft-.26 || Math.abs(p.x)>=.64 || !this.canPass(atLevel(p.y))) return [];
      return [{x0:-.64,x1:.64,z0:back-.06,z1:aft-.26,y1:decks[floor].y}];
    },
    blocked(p) {
      if (Math.abs(p.x)>1.1 || p.z<fore-.27 || p.z>aft+.25) return false;
      return !this.canPass(atLevel(p.y)) || p.z>=aft-.26 || Math.abs(p.x)>=.64;
    },
    call(level,passenger=false) {
      if (trip) return;
      if (level===floor) open = true;
      else {
        if (passenger) direction = Math.sign(level-floor);
        open = false;
        trip = {from:floor,to:level,time:0,duration:.65+Math.abs(decks[level].y-decks[floor].y)*.11};
      }
    },
  };
}
