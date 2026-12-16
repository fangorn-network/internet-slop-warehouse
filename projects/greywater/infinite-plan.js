import { collapse, hash, noise2, rng } from '../../parts/worldgen.js';
import { ENTRY_X, HOTEL_WIDTH } from './outskirts-hotel-plan.js';

export const BLOCK = 64;
export const chunkAt = n => Math.floor((n+BLOCK/2)/BLOCK);
export const chunkKey = (x,z) => `${x},${z}`;
export const depthAt = distance => [48, 132, 240, 380].filter(mark => distance >= mark).length;
export const blockDepth = (x,z) => depthAt(BLOCK*Math.hypot(x,z));

const kinds = {
  cottage: {group:'homes', name:'House', width:9.65, depth:8.4, weight:4},
  duplex: {group:'homes', name:'Duplex', width:10.6, depth:9.1, weight:2},
  clinic: {group:'main', name:'Clinic', width:10.65, depth:10.2, weight:1},
  market: {group:'main', name:'Grocery', width:10.8, depth:10.7, weight:2},
  diner: {group:'main', name:'Lunch Counter', width:10.65, depth:10.2, weight:2},
  hardware: {group:'main', name:'Hardware', width:10.75, depth:10.2, weight:1},
  garage: {group:'works', name:'Motor Service', width:10.8, depth:11.1, weight:3},
  utility: {group:'works', name:'Relay Station', width:10.4, depth:9.9, weight:2},
};

export const profiles = {
  still:{name:'Quiet district', color:'#87968b', mark:'Q', homes:2.6, main:1, works:.5, mixed:1.1, fog:.022, light:'#bdab83'},
  hurry:{name:'Commercial streets', color:'#bdad82', mark:'S', homes:.5, main:2.65, works:1.2, mixed:2.4, fog:.028, light:'#c2d2ba'},
  service:{name:'Service streets', color:'#9baca5', mark:'W', homes:.9, main:1.15, works:2.8, mixed:1.6, fog:.027, light:'#baccc1'},
  echo:{name:'Echo district', color:'#d5a69a', mark:'E', homes:.94, main:1.1, works:1.18, mixed:2, fog:.036, light:'#ccad9c'},
};

export const destinations = {
  inn:{name:'Heartland Inn Express', color:'#dfaa65', mark:'H'},
  audit:{name:'Night Audit', color:'#c78b85', mark:'A'},
  ciudad:{name:'Ciudad Amurallada', color:'#73d3bf', mark:'C'},
  mall:{name:'Dead Mall', relay:'Commercial', color:'#e3b07b', mark:'M', depth:1},
  pool:{name:'Pool Complex', relay:'Pool', color:'#7abecf', mark:'P', depth:2},
  civic:{name:'Municipal Maze', relay:'Civic', color:'#c0a5d6', mark:'V', depth:3},
};
export const relaySettings = ['mall','pool','civic'];

function landmarkAt(seed,cx,cz,depth,omitInn=false) {
  const sector = Math.floor((cx+cz+hash(seed,19)%4)/4);
  if (depth>=3 && ((sector%4)+4)%4===2) return 'ciudad';
  if (depth<2 || (cx+cz+hash(seed,226)%3)%3!==0) return null;
  const options = depth===2 ? ['inn'] : ['inn','audit'];
  const offset = Math.floor((cx+cz)/3)+cx*2-cz;
  const landmark=options[((offset%options.length)+options.length)%options.length];
  return omitInn && landmark==='inn' ? null : landmark;
}

export function relayFailure(seed,x,z,district,depth=blockDepth(x,z),omitInn=false) {
  if (depth<destinations[district].depth) return 'this district is unavailable at that distance';
  const landmark = landmarkAt(seed,x,z,depth,omitInn);
  return landmark ? `${destinations[landmark].name} already anchors that block` : null;
}

export function travelProfile({road=0,inside=0,vertical=0}={}) {
  if (vertical>=2 && vertical>road && vertical>inside) return 'echo';
  if (road>=2 && road>inside) return 'hurry';
  return inside>=2 ? 'service' : 'still';
}

export function recordTravel(travel,dt,{road=0,inside=0,climb=0,returning=0,visit=0}={}) {
  const decay = Math.exp(-dt/22);
  travel.road = Math.min(18,travel.road*decay+road*.27);
  travel.inside = Math.min(18,travel.inside*decay+inside*.42+visit*.75);
  travel.vertical = Math.min(18,travel.vertical*decay+climb*1.4+returning*.34);
}

export const influenceBand = travel => ['road','inside','vertical'].map(key=>Math.floor(travel[key]/3));

function chooseDistrict(seed,cx,cz,depth,influence,revision) {
  const [road,inside,vertical] = influence;
  const candidates = [[null,depth<2?12:8],['mall',2+road*2.8],['pool',2+inside*2.8],['civic',2+vertical*2.8]]
    .filter(([type])=>!type || depth>=destinations[type].depth);
  let pick = rng(hash(seed,cx,cz,revision,734))()*candidates.reduce((sum,[,weight])=>sum+weight,0);
  for (const [type,weight] of candidates) {
    pick-=weight;
    if (pick<0) return type;
  }
  return candidates.at(-1)[0];
}

const tilesByProfile = new Map();
function frontageTiles(profile,destination) {
  const key = `${profile}/${destination}`;
  if (!tilesByProfile.has(key)) {
    const p = profiles[profile];
    const tiles = Object.entries(kinds).flatMap(([kind,data])=>{
      const group = data.group;
      const socket = group[0];
      const boost = destination==='mall' && group==='main' || destination==='pool' && group==='works' ? 2.1 : 1;
      const weight = data.weight*p[group]*boost;
      return [
        {id:kind,kind,sockets:['s',socket,'c',socket],weight},
        {id:`${kind}-attached`,kind,sockets:['s','x','c','x'],weight:weight*p.mixed},
        {id:`${kind}-wing`,kind,sockets:['c','r','b','r'],weight:weight*.74},
      ];
    });
    tiles.push({id:'court',kind:null,sockets:['c','r','b','r'],weight:1});
    tilesByProfile.set(key,tiles);
  }
  return tilesByProfile.get(key);
}

function upperCount(lot,depth,tall) {
  if (lot.landmark) return ['civic','mall'].includes(lot.landmark) ? 2 : 1;
  if (tall) return [1,3,4+lot.seed%3,7+lot.seed%3,13][depth];
  if (lot.colonia) return lot.infill ? 1 : 2+(lot.seed%3===0?1:0);
  return lot.kind==='duplex' ? 2 : 1;
}

export function planDistrict(seed,cx,cz,profile='still',revision=0,depth=blockDepth(cx,cz),influence=[0,0,0],override,town,omitInn=false) {
  const annex=omitInn && cx===0 && cz===1;
  const destination = town ? null : annex?'audit':landmarkAt(seed,cx,cz,depth,omitInn) ?? override ?? chooseDistrict(seed,cx,cz,depth,influence,revision);
  const colonia = destination==='ciudad';
  const code = hash(seed,cx,cz,revision,Object.keys(profiles).indexOf(profile),Object.keys(destinations).indexOf(destination));
  const random = rng(code), ox=cx*BLOCK, oz=cz*BLOCK;
  const lots = [], paths = [];
  const tiles = frontageTiles(profile,destination);
  const kindsAt = new Map(tiles.map(tile=>[tile.id,tile.kind]));
  const deep = depth>=2;

  function path(x1,z1,x2,z2,width=1.8) {
    paths.push({x1:ox+x1,z1:oz+z1,x2:ox+x2,z2:oz+z2,width});
  }

  for (let quadrant=0;quadrant<4;quadrant++) {
    const dx = quadrant%2 ? 1 : -1;
    const side = quadrant<2 ? -1 : 1;
    const civic = town?.parcels[quadrant];
    const land = quadrant===0 && !colonia ? destination : null;
    const courtSlot = hash(code,quadrant,92)%2;
    const ids = collapse({
      width:2,height:2,seed:hash(code,quadrant),tiles,
      fixed:[{x:courtSlot,y:1,id:'court'}],
      edge:(tile,dir)=>dir===0 ? tile.sockets[0]==='s' : dir===2 ? tile.sockets[2]==='b' : true,
    }).cells;

    function add(slot,x,front,kind,{landmark,infill=false,tall=false,width,lotDepth}={}) {
      const id = `${cx},${cz}/${quadrant}-${slot}`;
      const echo = !civic && profile==='echo' && !colonia && quadrant%2===1 && slot===0;
      const lotSeed = hash(code,echo?1:quadrant,slot);
      if (echo) kind = 'cottage';
      if (omitInn && !colonia && infill && kind==='duplex') kind='cottage';
      if (omitInn && !colonia && !infill && !tall && kind==='duplex') lotDepth??=9.9;
      const form = kinds[kind];
      const lot = {
        id,kind,name:landmark?destinations[landmark].name:colonia?
          ['Casa del Viento','La Esquina','Casa del Olvido','Patio del Rosario'][(quadrant+slot)%4]:
          echo?'Hollow House':form.name,
        address:String(100+hash(cx,cz,echo?1:quadrant,slot)%899),x:ox+dx*x,z:oz+side*(front+(lotDepth??form.depth)/2),
        side,width:width??form.width,depth:lotDepth??form.depth,entryX:landmark==='inn'?ENTRY_X:0,
        seed:lotSeed,tint:echo?.3:random(),landmark,infill,colonia,echo,tower:tall,
      };
      lot.floors = upperCount(lot,depth,tall);
      lots.push(lot);
      const entry = lot.x-ox+lot.entryX*side;
      path(entry,side*(infill?20:5.55),entry,side*front,landmark?2.5:1.65);
      return lot;
    }

    const front = 7.2;
    if (annex && quadrant===2) {
      const lot=add(0,18,8.35,'utility',{width:9.4,lotDepth:6.8});
      Object.assign(lot,{name:'County Animal Control',civic:'kennel'});
      continue;
    }
    if (civic) {
      const kind = ['market','duplex'].includes(civic.kind) ? civic.kind : 'utility';
      const lot = add(0,17.8,8.45,kind,{width:civic.width,lotDepth:civic.depth});
      Object.assign(lot,{name:civic.name,civic:civic.kind,echo:false});
      if (civic.kind==='duplex') lot.seed=hash(seed,cx,cz,quadrant,213);
      if (civic.kind==='school') {
        path(dx*5.55,side*23.8,dx*17.8,side*23.8,2.05);
        path(dx*17.8,side*(8.45+lot.depth),dx*17.8,side*23.8,1.65);
      }
      if (depth>=2 && civic.depth<12) {
        add(2,12,22.5,'cottage',{infill:true,width:7.8,lotDepth:6.2});
        const rear=add(3,24,22.5,'cottage',{infill:true,width:7.8,lotDepth:6.2});
        if (civic.kind==='duplex') rear.fireScar=true;
        path(dx*5.55,side*20,dx*27.5,side*20,1.85);
      }
      continue;
    }
    if (land) {
      const width = land==='inn' ? HOTEL_WIDTH : 22;
      const lotDepth = land==='inn' ? HOTEL_WIDTH : 11.8;
      const lot = add(0,18,front,'utility',{landmark:land,width,lotDepth});
      if (annex) lot.name='Relay Annex';
      if (relaySettings.includes(land)) {
        path(dx*18,side*(front+lotDepth),dx*18,side*20);
        lot.secondExit = {x:lot.x,z:oz+side*(front+lotDepth)};
      }
    } else if (deep) {
      const attached = ids[0].endsWith('-attached');
      const centers = attached ? [12.7,23.3] : [12,24];
      for (let slot=0;slot<2;slot++) {
        const kind = colonia ? (slot?'duplex':'cottage') : kindsAt.get(ids[slot]);
        const floorKind = quadrant===2 && slot===0 && !colonia ? 'utility' : kind;
        add(slot,centers[slot],front,floorKind,{
          tall:quadrant===2 && slot===0 && !colonia,
          width:attached ? 10.58 : kinds[floorKind].width,
        });
      }
      if (!attached) path(dx*18,side*5.55,dx*18,side*20,1.32);
    } else {
      const kind = quadrant===0 ? 'duplex' : kindsAt.get(ids[0]);
      add(0,17,8.5,kind,{tall:depth===1 && quadrant===2});
    }

    if ((deep && land!=='inn') || relaySettings.includes(land)) {
      path(dx*5.55,side*20,dx*28.7,side*20,2.1);
      if (deep) {
        const rear = 1-courtSlot;
        const kind = colonia ? 'cottage' : kindsAt.get(ids[2+rear]) ?? 'cottage';
        add(2+rear,rear?24:12,21.55,kind,{infill:true,width:7.8,lotDepth:6.2});
      }
    }
  }

  if (omitInn && !town && !colonia && !annex) {
    const impact=noise2(cx/3.8,cz/3.8,hash(seed,605));
    const nearCrossing=cx===1 && cz===0;
    let remaining=nearCrossing?1:impact>.64?2:1;
    for (const lot of lots) {
      if (!remaining || lot.civic || lot.landmark || lot.echo || lot.tower || lot.floors!==1) continue;
      const roll=hash(seed,cx,cz,...lot.id.split('/')[1].split('-').map(Number),448)%100;
      if (nearCrossing ? !['garage','hardware','utility','diner','clinic'].includes(lot.kind) : !['cottage','garage','utility'].includes(lot.kind) ||
        roll>100*Math.max(.025,impact-.47)) continue;
      lot.fireScar=nearCrossing||lot.kind==='garage'||roll%2===0?'collapse':'burnt';
      remaining--;
    }
  }
  return {cx,cz,ox,oz,code,profile,revision,depth,destination,lots,paths,colonia};
}
