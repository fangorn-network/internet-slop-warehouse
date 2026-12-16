import { rng } from '../../parts/worldgen.js';
import { BLOCK } from './infinite-plan.js';

const HALF = BLOCK/2;
const HUB = 8;
export const SIDEWALK_X = 7.5;
export const SIDEWALK_Z = 5.65;
export const ROAD_CLEARANCE = .065;

export function roadAxis(mask,x,z,margin=0) {
  const vertical = Math.abs(x)<=SIDEWALK_X+margin && Boolean(mask&(z<0?1:4));
  const horizontal = Math.abs(z)<=SIDEWALK_Z+margin && Boolean(mask&(x<0?8:2));
  if (vertical && horizontal) return Math.abs(z)>Math.abs(x) ? 'z' : 'x';
  if (vertical) return 'z';
  if (horizontal) return 'x';
  if (mask && Math.abs(x)<=SIDEWALK_X+margin && Math.abs(z)<=SIDEWALK_Z+margin) return 'hub';
}

export function onRoad(mask,x,z,margin=0) {
  return Boolean(roadAxis(mask,x,z,margin));
}

// Integrate a grade that eases out of a level junction, then stays constant to
// the seam. The matching half-span beyond the seam has the same pitch.
function progress(distance) {
  const run = Math.max(0,distance-HUB);
  const eased = run<6 ? run*run/12 : run-3;
  return eased/(HALF-HUB-3)/2;
}

export function roadProfile(block,x,z,datum) {
  const localX = x-block.ox, localZ = z-block.oz;
  const axis = roadAxis(block.mask,localX,localZ,18);
  const along = axis==='z' ? localZ : localX;
  if (!axis) return datum(x,z);
  if (axis==='hub' || Math.abs(along)<=HUB) return block.base;
  const step = Math.sign(along)*BLOCK;
  const neighbor = datum(block.ox+(axis==='x'?step:0),block.oz+(axis==='z'?step:0));
  if (Math.abs(along)===HALF) return (block.base+neighbor)*.5;
  return block.base+(neighbor-block.base)*progress(Math.abs(along));
}

export function roadCrossfall(mask,x,z) {
  const axis = roadAxis(mask,x,z,18);
  if (axis==='x') return Math.abs(z)-SIDEWALK_Z;
  if (axis==='z') return Math.abs(x)-SIDEWALK_X;
  if (axis==='hub') return Math.max(Math.abs(x)-SIDEWALK_X,Math.abs(z)-SIDEWALK_Z);
  return Infinity;
}

export function makeWashout(x,seed) {
  const left = x-8.8, right = x+8.8, south = 15.6;
  const west = left-11, east = right+11;
  const width = 1.28, random = rng(seed);
  const cuts = [-6.25,-3.8,-1.25,0,1.9,3.45,6.25].map(z=>({z,shift:z===0?0:(random()-.5)*2.35}));
  return {
    x,left,right,west,east,south,width,cuts,
    walkways:[
      {x0:west-width,x1:west+width,z0:-.4,z1:south},
      {x0:west-width,x1:east+width,z0:south-width,z1:south+width},
      {x0:east-width,x1:east+width,z0:-.4,z1:south},
    ],
  };
}

export function fractureShift(a,b,z) {
  return a.shift+(b.shift-a.shift)*(z-a.z)/(b.z-a.z);
}

export function failedRoad(washout,x,z) {
  if (!washout || Math.abs(z)>=6.25) return false;
  const next = washout.cuts.findIndex(cut=>cut.z>z);
  const across = x-fractureShift(washout.cuts[next-1],washout.cuts[next],z);
  return across>washout.left && across<washout.right;
}

export function detourDistance(washout,x,z) {
  if (!washout) return Infinity;
  let distance = Infinity;
  for (const r of washout.walkways) {
    const dx=Math.max(r.x0-x,x-r.x1,0), dz=Math.max(r.z0-z,z-r.z1,0);
    distance=Math.min(distance,Math.hypot(dx,dz));
  }
  return distance;
}

export function hasDetour(washout,x,z) {
  return detourDistance(washout,x,z)===0;
}

export function overlapsWashout(washout,block) {
  return washout && block.cz===0 && block.ox+HALF>=washout.west-5 && block.ox-HALF<=washout.east+5;
}
