import { hash, noise2, rng } from '../../parts/worldgen.js';
import { BLOCK, chunkAt, chunkKey } from './infinite-plan.js';
import { detourDistance, failedRoad, makeWashout, roadCrossfall, roadProfile, overlapsWashout, ROAD_CLEARANCE } from './outskirts-roads.js';
export { onRoad } from './outskirts-roads.js';

export const WATERLINE = -3.2;
export const WADE_DEPTH = .94;
export const DIRECTIONS = [[0,-1],[1,0],[0,1],[-1,0]];
const HALF = BLOCK/2;
const LAKE_GRID = 256;
const RIVER_GAP = 362;
const MIX = (a,b,t)=>a+(b-a)*t;
const smooth = (lo,hi,n)=>{
  const t = Math.max(0,Math.min(1,(n-lo)/(hi-lo)));
  return t*t*(3-2*t);
};

export const landTypes = {
  hills:{name:'Windbreak Hills', color:'#8b987b', mark:'^'},
  ridge:{name:'Shale Ridge', color:'#b4a9a1', mark:'▲'},
  river:{name:'Greywater Channel', color:'#688e94', mark:'≈'},
  lake:{name:'Stillwater Basin', color:'#789da4', mark:'●'},
  marsh:{name:'Flooded Flats', color:'#8b9b82', mark:'~'},
  scrub:{name:'Abandoned Fields', color:'#96937b', mark:'·'},
  siltbank:{name:'Siltbank Crossing',color:'#b5b5a2',mark:'S'},
};

export function roadDirection(yaw) {
  const x = -Math.sin(yaw), z = -Math.cos(yaw);
  if (Math.abs(x)>Math.abs(z)) return x>0?1:3;
  return z<0?0:2;
}

export function createLandscape(seed,{flat=false,survey}={}) {
  const surveyed=(cx,cz)=>survey && cx*BLOCK>=survey.x0 && cx*BLOCK<survey.x1 && cz*BLOCK>=survey.z0 && cz*BLOCK<survey.z1;
  const rollSeed = hash(seed,103), ridgeSeed = hash(seed,105), textureSeed = hash(seed,108);
  const settlementSeed = hash(seed,319);
  const lakes = new Map(), riverParams = new Map(), settlement = new Map(), blocks = new Map();
  const seeded = rng(hash(seed,201));
  const basin = {x:-49+seeded()*105,z:155+seeded()*30,rx:34+seeded()*16,rz:29+seeded()*12,angle:seeded()*Math.PI,depth:3.25};
  // Each sample uses only nearby watershed cells. Buffers stay bounded even on a long walk.
  function memo(map,key,make) {
    if (map.has(key)) return map.get(key);
    if (map.size>=256) map.delete(map.keys().next().value);
    const value = make();
    map.set(key,value);
    return value;
  }
  function lakeAt(x,z) {
    return memo(lakes,chunkKey(x,z),()=>{
      const random = rng(hash(seed,x,z,531));
      if (random()>.49) return null;
      const lake = {
        x:(x+.17+random()*.66)*LAKE_GRID,z:(z+.17+random()*.66)*LAKE_GRID,
        rx:24+random()*29,rz:18+random()*30,angle:random()*Math.PI,depth:1.7+random()*2.3,
      };
      return Math.hypot(lake.x,lake.z)<254 ? null : lake;
    });
  }
  function bank(z,index) {
    const river = memo(riverParams,index,()=>{
      const random = rng(hash(seed,index,923));
      return {shift:(random()-.5)*41,phase:random()*Math.PI*2,width:8+random()*6};
    });
    return {
      x:(index+.5)*RIVER_GAP+river.shift+Math.sin(z/89+river.phase)*27+Math.sin(z/39+river.phase)*8,
      width:river.width+Math.sin(z/27+river.phase)*2.15,
    };
  }
  function terrain(x,z) {
    if (flat) return {y:0,water:null};
    const index = Math.floor(x/RIVER_GAP);
    const channels = [bank(z,index-1),bank(z,index),bank(z,index+1)];
    const setback = Math.min(...channels.map(river=>Math.abs(x-river.x)-river.width));
    // The floodplain opens into low terraces before it climbs to the broad
    // interfluves. Long hills follow the drainage instead of ringing each town.
    const low = 1.1+4.2*(noise2(x/210,z/300,rollSeed)-.5);
    const terrace = smooth(10,69,setback)*3.6;
    const breadth = smooth(45,152,setback);
    const swell = noise2((x+z*.27)/157,z/315,ridgeSeed);
    const ridge = breadth*(3.5+swell*7+smooth(.35,.8,swell)*15);
    const variation = (noise2((x-z*.17)/48,z/74,textureSeed)-.5)*(1+breadth*2.1);
    const dry = MIX(0,Math.max(WATERLINE+.85,low+terrace+ridge+variation),
      smooth(44,156,Math.hypot(x,z)));
    let basinY = dry, water = null, waterBed = Infinity;
    function carve(ratio,setback,apron,depth,type) {
      if (setback>=apron) return;
      const bed = ratio<1 ? WATERLINE-depth*(1-ratio**2) : WATERLINE+Math.min(2.5,setback*.115);
      const surface = MIX(bed,dry,smooth(0,apron,setback));
      if (surface<basinY) basinY = surface;
      if (ratio<1 && bed<waterBed) {
        waterBed = bed;
        water = type;
      }
    }
    // Meanders never terminate at a block edge. Lakes use rotated, uneven shorelines.
    for (const river of channels) {
      const delta = Math.abs(x-river.x);
      carve(delta/river.width,delta-river.width,39,2.95,'river');
    }
    function cutLake(lake) {
      if (!lake || Math.abs(x-lake.x)>154 || Math.abs(z-lake.z)>154) return;
      const dx = x-lake.x, dz = z-lake.z, cos = Math.cos(lake.angle), sin = Math.sin(lake.angle);
      const edge = Math.hypot((dx*cos+dz*sin)/lake.rx,(dz*cos-dx*sin)/lake.rz);
      const ratio=Math.max(0,edge+(noise2(x/29,z/29,textureSeed)-.5)*.13);
      const setback=ratio<1 ? -1 : Math.hypot(dx,dz)*(1-1/ratio);
      carve(ratio,setback,84,lake.depth,'lake');
    }
    cutLake(basin);
    const ix = Math.floor(x/LAKE_GRID), iz = Math.floor(z/LAKE_GRID);
    for (let dz=-1;dz<=1;dz++) for (let dx=-1;dx<=1;dx++) cutLake(lakeAt(ix+dx,iz+dz));
    return {y:basinY,water};
  }

  const washout = flat ? null : makeWashout(bank(0,-1).x,hash(seed,1624));
  const cutSeed = hash(seed,19237);
  const cutX = -109+(cutSeed%3)-1;
  const cutting = flat ? null : {x:cutX,z:-11.2,width:20.8,height:3.5,seed:cutSeed,cx:-2,cz:0};

  const towns = new Map();
  if (!flat) {
    const east = {id:'greywater',name:'Greywater',cx:0,cz:0,parcels:{
      1:{kind:'market',name:'Meyer’s Corner Grocery',width:11.5,depth:10.7},
      2:{kind:'park',name:'Foundry Park',width:19.4,depth:13.8},
      3:{kind:'waterTower',name:'Greywater Water Tower',width:11.5,depth:11},
    }};
    let cx = Math.floor((washout.west-43)/BLOCK);
    for (let step=0;step<5;step++,cx--) {
      const dry = [-24,0,24].every(dx=>[-21,0,21].every(dz=>terrain(cx*BLOCK+dx,dz).y>WATERLINE+1.1));
      if (dry) break;
    }
    const name = ['Westbank','Alder Ferry','Birch Crossing','Stonebank'][hash(seed,811)%4];
    const west = {id:'westbank',name,cx,cz:0,parcels:{
      0:{kind:'school',name:`${name} Elementary`,width:21.2,depth:13.1},
      1:{kind:'park',name:'Memorial Green',width:18.2,depth:13.2},
      2:{kind:'duplex',name:'Millworkers’ Duplex',width:12.8,depth:9.9},
      3:{kind:'waterTower',name:`${name} Water Tower`,width:11.5,depth:11},
    }};
    for (const town of [east,west]) towns.set(chunkKey(town.cx,town.cz),town);
  }

  const inns = [[0,-3],[0,-4],[0,-2],[0,-5]];
  const innCell=flat?null:inns.find(([cx,cz])=>[-25,0,25].every(dx=>[-23,0,23].every(dz=>terrain(cx*BLOCK+dx,cz*BLOCK+dz).y>WATERLINE+1.5)))??inns[0];
  const isInn=(cx,cz)=>innCell?.[0]===cx && innCell?.[1]===cz;

  function developed(cx,cz) {
    if (isInn(cx,cz) || surveyed(cx,cz)) return false;
    if (flat || towns.has(chunkKey(cx,cz)) || Math.max(Math.abs(cx),Math.abs(cz))<=1) return true;
    if ((cx===cutting.cx && cz===cutting.cz) || overlapsWashout(washout,{ox:cx*BLOCK,cz})) return false;
    return memo(settlement,chunkKey(cx,cz),()=>{
      const spine = Math.min(Math.abs(cx-Math.round(cx/4)*4),Math.abs(cz-Math.round(cz/4)*4));
      if (spine>1 || noise2(cx/4.2,cz/4.2,settlementSeed)<.41) return false;
      let lo = Infinity, hi = -Infinity;
      for (const dz of [-30,-15,0,15,30]) for (const dx of [-30,-15,0,15,30]) {
        const {y} = terrain(cx*BLOCK+dx,cz*BLOCK+dz);
        if (y<WATERLINE+1.55) return false;
        lo = Math.min(lo,y);
        hi = Math.max(hi,y);
      }
      return hi-lo<9 && hi<21;
    });
  }

  const rollOrigin = noise2(0,0,rollSeed), ridgeOrigin = noise2(0,0,ridgeSeed);
  function datum(x,z) {
    if (flat) return 0;
    // A regional roadbed changes level much more slowly than the surrounding
    // hills. The first town rises gently from its original street datum.
    const rise = 5.2*(1-Math.exp(-(x*x+z*z)/(110*110)));
    const roll = 7*(noise2(x/420,z/420,rollSeed)-rollOrigin);
    const basin = 7*(noise2(x/560,z/560,ridgeSeed)-ridgeOrigin);
    return Math.max(WATERLINE+1.3,rise+roll+basin);
  }
  function describe(cx,cz) {
    return memo(blocks,chunkKey(cx,cz),()=>{
      const urban = developed(cx,cz), ox = cx*BLOCK, oz = cz*BLOCK;
      if (surveyed(cx,cz)) return {cx,cz,ox,oz,urban:false,mask:0,type:'siltbank',base:datum(ox,oz),waterCells:[],surveyed:true};
      let mask = 0;
      const inn=isInn(cx,cz);
      for (const [i,[dx,dz]] of DIRECTIONS.entries()) {
        if (surveyed(cx+dx,cz+dz)) {
          if (!dz && cz===0) mask|=1<<i;
          continue;
        }
        if (inn || isInn(cx+dx,cz+dz)) {
          if ((inn && i===2) || (!inn && i===0)) mask|=1<<i;
          continue;
        }
        const spine = dx ? cz%4===0 : cx%4===0;
        if (spine || urban || developed(cx+dx,cz+dz)) mask |= 1<<i;
      }
      let river = 0, lake = 0, wet = 0, min = Infinity, max = -Infinity;
      const waterCells = [];
      for (let row=0;row<8;row++) for (let col=0;col<8;col++) {
        const sample = terrain(ox-28+8*col,oz-28+8*row);
        min = Math.min(min,sample.y);
        max = Math.max(max,sample.y);
        if (sample.water) {
          if (sample.water==='river') river++;
          else lake++;
          waterCells.push(row*8+col);
        }
        if (sample.y<WATERLINE+1.65) wet++;
      }
      const type = river>=3 && river>=lake?'river':lake>=3?'lake':wet>=6?'marsh':max>17?'ridge':max-min>3.8?'hills':'scrub';
      return {
        cx,cz,ox,oz,urban,mask,type,inn,base:datum(ox,oz),waterCells,town:towns.get(chunkKey(cx,cz)),
        washout:overlapsWashout(washout,{ox,cz}) ? washout : null,
        cutting:cutting?.cx===cx && cutting.cz===cz ? cutting : null,
      };
    });
  }

  const grade = (block,x,z)=>roadProfile(block,x,z,datum);
  const throughGrade = x=>grade(describe(chunkAt(x),0),x,0);

  function height(block,x,z) {
    if (flat) return 0;
    const localX = x-block.ox, localZ = z-block.oz;
    const edge = HALF-Math.max(Math.abs(localX),Math.abs(localZ));
    const natural = terrain(x,z);
    const cross = roadCrossfall(block.mask,localX,localZ);
    const road = grade(block,x,z);
    const gradeBehindCurb = road-ROAD_CLEARANCE;
    const difference = Math.abs(gradeBehindCurb-natural.y);
    const shoulder = Math.min(17,5+difference*1.65);
    const roadWeight = 1-smooth(.4,shoulder,cross);
    // An engineered bank keeps dry slopes below the pavement. Riverbeds
    // remain open where the arterial has a bridge or has washed out.
    const bankWeight = smooth(WATERLINE+.05,WATERLINE+.85,natural.y);
    let verge = failedRoad(block.washout,x,z) ? natural.y :
      MIX(natural.y,gradeBehindCurb,roadWeight*bankWeight);
    const edgeOfDetour = detourDistance(block.washout,x,z);
    if (edgeOfDetour<3) {
      const deck = throughGrade(x)-.14;
      verge = MIX(Math.min(verge,deck),verge,smooth(.8,3,edgeOfDetour));
    }
    if (block.inn) {
      const pad = MIX(block.base,gradeBehindCurb,1-smooth(0,1.48,cross));
      return MIX(verge,pad,smooth(0,5,edge));
    }
    if (block.urban) {
      const pad = MIX(block.base,gradeBehindCurb,1-smooth(0,1.48,cross));
      return MIX(verge,pad,smooth(0,3.2,edge));
    }
    if (block.cutting) {
      const cut = block.cutting;
      const faceSpan = (1-smooth(cut.width*.43,cut.width*.64,Math.abs(x-cut.x)))*smooth(0,3,edge);
      const section = smooth(6,8.3,-z)*(1-smooth(21,28.5,-z));
      if (faceSpan*section>0) {
        const toe = throughGrade(x)-.10;
        const crest = toe+(cut.height-.34)*smooth(2.0,3.75,cut.z-z);
        return MIX(verge,crest,faceSpan*section);
      }
    }
    return verge;
  }
  return {flat,terrain,developed,describe,grade,throughGrade,height,washout,cutting,towns,innCell,survey};
}

export const GROUND_STEP = 2;
const ROW = BLOCK/GROUND_STEP+1;

export function terrainGrid(block,land) {
  const x0 = block.ox-HALF, z0 = block.oz-HALF;
  const heights = new Float32Array(ROW*ROW);
  for (let j=0;j<ROW;j++) for (let i=0;i<ROW;i++) {
    heights[j*ROW+i] = land.height(block,x0+i*GROUND_STEP,z0+j*GROUND_STEP);
  }
  function at(x,z) {
    const u = Math.min(ROW-1,Math.max(0,(x-x0)/GROUND_STEP));
    const v = Math.min(ROW-1,Math.max(0,(z-z0)/GROUND_STEP));
    const i = Math.min(ROW-2,Math.floor(u)), j = Math.min(ROW-2,Math.floor(v));
    const a = u-i, b = v-j, k = j*ROW+i;
    const nw = heights[k], ne = heights[k+1], sw = heights[k+ROW], se = heights[k+ROW+1];
    return a+b<=1 ? nw+(ne-nw)*a+(sw-nw)*b : se+(sw-se)*(1-a)+(ne-se)*(1-b);
  }
  return {x0,z0,at};
}
