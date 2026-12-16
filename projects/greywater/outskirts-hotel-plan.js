import { collapse, flood, hash } from '../../parts/worldgen.js';

export const SIZE = 4;
export const BAY = 4.8;
export const HOTEL_WIDTH = SIZE*BAY;
export const ENTRY_X = -BAY/2;
const doors = mask => Array.from({length:4},(_,side)=>mask&(1<<side)?'o':'x');
const archetypes = {hall:3,suite:3,ice:1.15,market:1.05,breakfast:1.45,pool:.6};
const tiles = Object.entries(archetypes).flatMap(([kind,weight])=>
  Array.from({length:15},(_,i)=>{
    const mask = i+1;
    const junction = doors(mask).filter(socket=>socket==='o').length;
    return {id:`${kind}/${mask}`,kind,mask,sockets:doors(mask),weight:weight*(kind==='hall'?junction:5-junction)};
  }));
tiles.push({id:'lobby',kind:'lobby',mask:14,sockets:doors(14),weight:.001});
const byId = new Map(tiles.map(tile=>[tile.id,tile]));
const fixed = [{x:1,y:0,id:'lobby'},{x:3,y:3,id:'pool/9'}];

export function planHotel(seed) {
  for (let attempt=0;attempt<20;attempt++) {
    // The street door is separate from interior sockets. North is the street
    // in the little hotel grid, and the lobby joins its neighbors on three sides.
    const result = collapse({
      width:SIZE,height:SIZE,seed:hash(seed,attempt),tiles,fixed,
      edge:(tile,side)=>tile.sockets[side]==='x',
    });
    if (flood(result,tiles,{from:1,passable:socket=>socket==='o'}).coverage===1) {
      return result.cells.map(id=>byId.get(id));
    }
  }
  // A fully joined grid is the bounded fallback for an unlucky seed.
  return Array.from({length:SIZE*SIZE},(_,i)=>{
    if (i===1) return byId.get('lobby');
    const x = i%SIZE, z = Math.floor(i/SIZE);
    const mask = (z>0?1:0)|(x<SIZE-1?2:0)|(z<SIZE-1?4:0)|(x>0?8:0);
    const kinds = Object.keys(archetypes);
    return byId.get(i===SIZE*SIZE-1?'pool/9':`${kinds[hash(seed,i)%kinds.length]}/${mask}`);
  });
}
