import { collapse, rng } from './worldgen.js';

// Stage inputs describe the room's history. Values are scenario parameters, independent
// of the player's present-day exposure and of the renderer.
export function carpetHistory({width,depth,seed,breach,fire,traffic}) {
  const random=rng(seed);
  return {
    width,depth,seed,
    base:[128,111,82],
    fire:{...fire,ragged:random()*.31},
    traffic:{...traffic,edge:.44+random()*.18},
    damp:{...breach,spread:.62+random()*.32},
  };
}

export function fixtureIdentity(lotId,unit,room,slot) {
  return [lotId,unit,room,slot].join('/');
}

// Furniture and finish selections must be reproducible when zones stream in and out.
export function roomPersonality(seed,unit,households) {
  const tiles=households.map(entry=>({
    id:entry.id,neighbors:households.filter(other=>other!==entry).map(other=>other.id),
  }));
  const {cells}=collapse({width:2,height:1,seed,tiles});
  return households.find(entry=>cells[unit]===entry.id);
}
