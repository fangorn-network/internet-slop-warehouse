import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeWater, mist, mistMaterial, textureLoader } from './river.js';

import { buildHouse } from '../../../parts/midwest-town/residential-kit.js';
import { contactShadow, houseFinishes } from '../../../parts/midwest-town/house-weathering.js';
import { roadAsphalt,trailAsphalt,brushedConcrete } from '../paving-textures.js';
import { joinedPaving } from './joined-paving.js';
import { facadeScans } from '../facade-textures.js';
import { daylight } from '../../../parts/midwest-town/dusty-daylight.js';
import { createRoadSurface } from './road-surface.js';
import { verge } from '../../../parts/midwest-town/verge.js';
import { parkApproach, parkBranch, parkMouth, parkTactileDepth, parkCurbDomes, parkPortal, inPark } from './park-portal.js';
import { placeNames } from './place-names.js';
import { parkFurniture, pedestrianCorners, picnicShelter } from './street-details.js';
import { loadRoadFixtures, scatterRoadDebris, setFallenLog, setRoadLamp, setFixture } from './road-fixtures.js';
import { addDrain, assembleSignals, railSection } from './street-assembly.js';
import { makePathBed, slabEdges } from './paving-support.js';
import { deckMesh, wornDeck } from './deck-condition.js';
import { microDetail } from './micro-detail.js';
import { look } from './look.js';
import { furnishSurveyHouse } from './house-interior.js';
import { weatheredPaving } from '../weathered-paving.js';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const riverLevel = 0.055;

function sampleTerrain(grid, x, z) {
  const u = clamp((x - grid.x) / grid.step, 0, grid.columns - 1.001);
  const v = clamp((z - grid.z) / grid.step, 0, grid.rows - 1.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  const n = j * grid.columns + i;
  const values = grid.centimetres;
  return lerp(lerp(values[n], values[n + 1], u - i),
    lerp(values[n + grid.columns], values[n + grid.columns + 1], u - i), v - j) * 0.01;
}

function nearest(x, z, line) {
  let hit = { d: Infinity };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length2 = dx * dx + dz * dz;
    if (!length2) continue;
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / length2, 0, 1);
    const d = (x - a[0] - t * dx) ** 2 + (z - a[1] - t * dz) ** 2;
    if (d < hit.d) hit = { d, t, i, y: lerp(a[2] ?? 0, b[2] ?? 0, t) };
  }
  return hit;
}

function subdivide(points, height, spacing = 2.0) {
  const output = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing));
    for (let j = 0; j < steps; j++) {
      const x = lerp(a[0], b[0], j / steps);
      const z = lerp(a[1], b[1], j / steps);
      output.push([x, z, height(x, z)]);
    }
  }
  const [x, z] = points.at(-1);
  output.push([x, z, height(x, z)]);
  return output;
}

function polygonContains(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

export function buildCrossingSurfaces(site, join) {
  const raw = (x, z) => sampleTerrain(site.elevation, x, z);
  const bridge = x => lerp(5.76, 7.34, clamp(x / site.bridgeSpan, 0, 1)) + 0.22 * Math.sin(Math.PI * clamp(x / site.bridgeSpan, 0, 1));
  // The surveyed DEM stops at x≈506; the terrain mesh is padded past it, so the road carries on into the fog.
  const roadStart=join?.bounds.x0 ?? -199;
  const roadEnd=join?.bounds.x1 ?? 590;
  const ramp = x => 4.08 + 1.68 * clamp((x + 103) / 103, 0, 1);
  const bankLine = subdivide(site.shoreTrail, raw, 2.25);
  const bridgeZ = x => {
    const hit = nearest(x, -9, site.bridgeWalk);
    const a = site.bridgeWalk[hit.i - 1];
    const b = site.bridgeWalk[hit.i];
    return lerp(a[1], b[1], hit.t);
  };
  const approach = subdivide([...site.approach].reverse(), x => ramp(x) + 0.105);
  const connector = subdivide(site.connector, (x, z) => {
    const left = Math.hypot(x + 45.9, z + 13.8);
    const start = Math.hypot(x + 5.6, z + 33.2);
    const f = start / Math.max(0.01, left + start);
    return lerp(nearest(-5.6, -33.2, bankLine).y, ramp(-45.9) + 0.105, f);
  }, 1.0);
  const deckLine = subdivide([...site.bridgeWalk].reverse(), x => bridge(x) + 0.105);
  const east = subdivide([...site.sidewalks[5]].reverse(), (x, z) => lerp(bridge(site.bridgeSpan) + 0.105,
    raw(x, z) + 0.09, clamp((x - site.bridgeSpan) / 22, 0, 1)));
  const paths = [{ line: bankLine, width: 2.35, style: 'trail' }, { line: connector, width: 2.1, style: 'connector' },
    { line: approach, width: 2.45, style: 'walk' }, { line: deckLine, width: 2.45, style: 'walk' },
    { line: east, width: 2.45, style: 'walk' }];
  paths.push({
    line: subdivide([[1.56, 62.5], [-4.2, 62.4], [-11.6, 60.9], [picnicShelter[0] + 2.9, picnicShelter[1]]],
      (x, z) => raw(x, z) + 0.01 * THREE.MathUtils.smoothstep(1.56 - x, 0, 2)),
    width: 1.24, style: 'trail',
  });
  const parkHeight = (x,z) => {
    const rampTop = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - parkMouth[0],z - parkMouth[1]), 0.2, 3.2);
    return lerp(raw(x,z) + 0.057, ramp(x) + 0.039, rampTop);
  };
  paths.push({ line:subdivide(parkApproach,parkHeight,0.50), width:2.05, style:'curb-cut' });
  paths.push({ line:subdivide(parkBranch,parkHeight,0.97), width:1.79, style:'walk' });
  for (const [index, line] of site.sidewalks.entries()) {
    if (index === 0 || index === 5) continue;
    paths.push({ line: subdivide(line, (x, z) => raw(x, z) + 0.065), width: 1.8, style: 'walk' });
  }
  const junctions=[];
  const asphaltPaths=new Set([0,5,7,9,10,11]);
  for (const index of asphaltPaths) paths[index].style='trail';
  function splice(branch,endpoint,through) {
    const {line,width}=paths[branch], target=paths[through];
    const [x,z]=line.at(endpoint);
    const hit=nearest(x,z,target.line);
    const a=target.line[hit.i-1], b=target.line[hit.i];
    const node=[lerp(a[0],b[0],hit.t),lerp(a[1],b[1],hit.t),hit.y];
    if (Math.hypot(node[0]-x,node[1]-z)>.05) {
      const first=line.at(endpoint);
      const link=subdivide([first,node],(xx,zz)=>{
        const d=Math.hypot(xx-x,zz-z)/Math.hypot(node[0]-x,node[1]-z);
        return lerp(first[2],node[2],d)+Math.sin(d*Math.PI)*(raw(xx,zz)-lerp(raw(x,z),raw(node[0],node[1]),d));
      },.45);
      if (endpoint===0) line.unshift(...link.slice(1).reverse());
      else line.push(...link.slice(1));
    } else line[endpoint<0?line.length-1:endpoint]=node;
    junctions.push({point:node,radius:Math.max(width,target.width)*.56,
      style:target.style==='trail'?'trail':'walk'});
  }
  splice(5,0,0);       // Picnic shelter and riverside
  splice(9,0,0);       // Park cross-path and riverside
  splice(7,0,9);       // Park fork
  splice(7,-1,10);     // Loop back north along the park paths
  splice(10,-1,9);    // Inland leg of the park loop
  splice(11,-1,1);    // North footpath and ramp
  splice(1,-1,0);     // Ramp foot and riverside
  splice(1,0,2);      // Ramp head and north sidewalk
  splice(8,0,2);      // North sidewalk turn
  const fork=paths[6].line.at(-1);
  fork[2]=nearest(fork[0],fork[1],paths[9].line).y;
  // Under the deck the trail runs over a cast concrete platform that widens toward the river; the fence
  // stands on its water edge (buildStructure). It is the last path so the indices above stay put.
  const platformShift = 0.85, platformWidth = 2.35 + platformShift * 2;
  const underDeck = bankLine.filter(([, z]) => z < 19.5 && z > -17.5);
  const towardWater = (line, i, offset) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = (b[1] - a[1]) / length, nz = -(b[0] - a[0]) / length;
    if (nx < 0) { nx = -nx; nz = -nz; }
    return [line[i][0] + nx * offset, line[i][1] + nz * offset];
  };
  const platform = underDeck.map((point, i) => [...towardWater(underDeck, i, platformShift), point[2] + 0.07]);
  paths.push({ line: platform, width: platformWidth, style: 'platform' });
  const underpassFence = underDeck.map((point, i) => [...towardWater(underDeck, i, platformShift + platformWidth / 2 - 0.16), point[2] + 0.07]);
  const roads = site.roads.map((line, i) => ({
    line: subdivide(line, (x, z) => i <= 3 ? ramp(x) + 0.02 : raw(x, z) + 0.035),
    width: i >= 6 && i <= 9 ? 9.6 : 7.5,
  }));
  const northWalk=[...paths[8].line.toReversed(),...approach.slice(1)];
  const roadNorth = x => {
    if(x<=-130) return -12.35;
    const i=northWalk.findIndex(point=>point[0]>=x);
    const b=northWalk[i<1?1:i],a=northWalk[i<1?0:i-1];
    const along=clamp((x-a[0])/(b[0]-a[0]),0,1);
    const width=lerp(.87,1.20,THREE.MathUtils.smoothstep(x,-102,-95));
    const curb=lerp(a[1],b[1],along)+width;
    return lerp(-12.35,curb,THREE.MathUtils.smoothstep(x,-130,-122));
  };
  const roadSouth = x => {
    if (x<-115) return 15.1;
    if (x<parkMouth[0]) return lerp(15.1,parkMouth[1],clamp((x+115)/(parkMouth[0]+115),0,1));
    return lerp(parkMouth[1],9.95,clamp((x-parkMouth[0])/61.4,0,1));
  };
  const eastRight=site.roads[4];
  function zAt(line,x) {
    const end=line.findIndex(point=>point[0]>=x);
    if(end===0) return line[0][1];
    if(end<0) return line.at(-1)[1];
    const a=line[end-1],b=line[end];
    return lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]));
  }
  const surveyedEdges=x=>{
    if(x<0) return [lerp(roadNorth(x),-9.95,THREE.MathUtils.smoothstep(x,-2,0)),
      x< -32 ? roadSouth(x) : 9.95];
    if(x<=site.bridgeSpan) return [-9.95,9.95];
    const blend=THREE.MathUtils.smoothstep(x,site.bridgeSpan,site.bridgeSpan+24);
    return [lerp(-9.95,zAt(east,x)+1.21,blend),lerp(9.95,zAt(eastRight,x)+4.2,blend)];
  };
  const seamWeight=x=>join ? 1-THREE.MathUtils.smoothstep(Math.min(x-roadStart,roadEnd-x),0,36) : 0;
  const roadEdges=x=>{
    const [a,b]=surveyedEdges(x);
    const blend=seamWeight(x);
    return [lerp(a,-5.1,blend),lerp(b,5.1,blend)];
  };
  const surveyedGrade=x=>{
    if(x<0) return ramp(x);
    if(x<=site.bridgeSpan) return bridge(x);
    const [north,south]=roadEdges(x);
    return lerp(bridge(site.bridgeSpan),raw(x,(north+south)/2),
      THREE.MathUtils.smoothstep(x,site.bridgeSpan,site.bridgeSpan+24));
  };
  const grade=x=>lerp(surveyedGrade(x),join?.grade(x<0 ? roadStart : roadEnd) ?? 0,seamWeight(x));
  const deckAt=(x,z)=>wornDeck(grade,x,z,(roadEdges(x)[0]+roadEdges(x)[1])/2);
  const onCorridor=(x,z,margin=0)=>{
    if(x<roadStart-margin || x>roadEnd+margin) return false;
    const [north,south]=roadEdges(x);
    return z>=north-margin && z<=south+margin;
  };
  const pathBed=makePathBed(paths,site.bridgeSpan);
  // East abutment: the bank is built up under the end of the deck as a 1:1.8 spill-through slope, the
  // same construction as the paved slope behind the west underpass.
  const deckNorth=x=>bridgeZ(clamp(x,0.5,site.bridgeSpan))-1.95;
  const deckSouth=9.75;
  const eastSpill=(x,z)=>{
    if(x<site.bridgeSpan-16 || x>site.bridgeSpan+2) return -Infinity;
    const beyond=Math.max(deckNorth(x)-z,z-deckSouth,0);
    return bridge(site.bridgeSpan)-1.2-Math.max(0,site.bridgeSpan-x)*0.55-beyond*0.5;
  };

  const terrain = (x, z) => {
    let natural = raw(x, z);
    if (x>=-199 && x<-32 && z>-24 && z<20) {
      const outside=Math.max(roadNorth(x)-z,z-roadSouth(x));
      const verge=THREE.MathUtils.smoothstep(outside,0.07,1.95);
      natural=lerp(Math.min(natural,ramp(x)-0.11),natural,verge);
    }
    // Approach embankments: where the ground falls away from a raised road, fill to the road edge and
    // let it fall off at 2:1, so no road or sidewalk slab is left standing on an exposed concrete edge.
    if (x>=-199 && x<-17 && z>-34 && z<30) {
      const [north,south]=roadEdges(x);
      const outside=Math.max(north-z,z-south,0);
      const fill=ramp(x)-0.13-Math.max(0,outside-0.4)*0.5;
      natural=Math.max(natural,lerp(fill,natural,THREE.MathUtils.smoothstep(x,-23,-17)));
    }
    if (x >= -35 && x <= site.bridgeSpan + 3 && Math.abs(z) < 14) {
      const top = x < 0 ? ramp(x) : bridge(x);
      const allowance = x < -17 ? 0.16 : 0.58;
      const bank = THREE.MathUtils.smoothstep(Math.abs(z),x<0?12.95:9.91,x<0?16.4:14);
      natural = lerp(Math.min(natural,top-allowance),natural,bank);
    }
    if(x>site.bridgeSpan && x<=roadEnd) {
      const [north,south]=roadEdges(x);
      const outside=Math.max(north-z,z-south);
      natural=lerp(Math.min(natural,grade(x)-0.15),natural,THREE.MathUtils.smoothstep(outside,.08,2.0));
      natural=Math.max(natural,grade(x)-0.17-Math.max(0,outside-0.4)*0.5);
    }
    natural=Math.max(natural,eastSpill(x,z));
    natural=pathBed(x,z,natural);
    if (!join) return natural;
    const {x0,x1,z0,z1}=join.bounds;
    const edge=Math.min(x-x0,x1-x,z-z0,z1-z);
    return edge<32 ? lerp(join.ground(x,z),natural,THREE.MathUtils.smoothstep(edge,0,32)) : natural;
  };
  const groundFoot = (x,z) => {
    const g=site.elevation;
    const x0=join?.bounds.x0 ?? g.x, z0=join?.bounds.z0 ?? g.z;
    const columns=join ? (join.bounds.x1-x0)/g.step+1 : g.columns;
    const rows=join ? (join.bounds.z1-z0)/g.step+1 : g.rows;
    const u=clamp((x-x0)/g.step,0,columns-1.001), v=clamp((z-z0)/g.step,0,rows-1.001);
    const c=Math.floor(u), r=Math.floor(v), a=u-c, b=v-r;
    const sx=x0+c*g.step, sz=z0+r*g.step;
    if (a+b<=1) {
      const y=terrain(sx,sz);
      return y+a*(terrain(sx+g.step,sz)-y)+b*(terrain(sx,sz+g.step)-y)-0.022;
    }
    const y=terrain(sx+g.step,sz+g.step);
    return y+(1-a)*(terrain(sx,sz+g.step)-y)+(1-b)*(terrain(sx+g.step,sz)-y)-0.022;
  };
  const level = (x, z, previous) => {
    const base = join ? groundFoot(x,z) : terrain(x, z);
    let best = Math.min(base, previous + 0.24);
    for (const path of paths) {
      const near = nearest(x, z, path.line);
      if (near.d < (path.width * 0.5 + 0.11) ** 2 && Math.abs(previous - near.y) < 0.46) {
        best = Math.max(best, near.y);
      }
    }
    for (const {point:[jx,jz,jy],radius} of junctions) {
      if (Math.abs(jy-previous)<.46 && (x-jx)**2+(z-jz)**2<radius**2) best=Math.max(best,jy);
    }
    for (const [i,road] of roads.entries()) {
      if(i<=5 || onCorridor(x,z)) continue;
      const near = nearest(x, z, road.line);
      if (near.d < (road.width * 0.5 + 0.02) ** 2 && Math.abs(previous - near.y) < 0.40) {
        best = Math.max(best, near.y);
      }
    }
    if(onCorridor(x,z) && Math.abs(deckAt(x,z)-previous)<0.47) {
      best=Math.max(best,deckAt(x,z));
    }
    return best;
  };
  return { terrain, groundFoot, bridge, bridgeZ, ramp, grade, deckAt, underpassFence, paths, junctions, roads, roadNorth, roadSouth, roadEdges, roadStart, roadEnd, onCorridor, level, deckNorth, deckSouth };
}

const haven = name => new URL(`../../../parts/haven/${name}`, import.meta.url);
// Fog means damp ground: darker albedo and lower roughness in broad world-space patches (strength: look.surface.damp).
const dampColor = `
  float dampMask = surfaceDamp * (0.62 + 0.38*sin(vMistWorld.x*0.31 + sin(vMistWorld.z*0.23)*2.1)*sin(vMistWorld.z*0.27));
  diffuseColor.rgb *= 1.0 - 0.26*dampMask;
`;
const dampRoughness = 'roughnessFactor *= 1.0 - 0.42*dampMask;';

const createMaterials = async () => {
  const load = textureLoader();
  const groundLoader = new THREE.TextureLoader();
  const [pavement, concrete, wood, asphalt, wornAsphalt, dirt, dirtNormal, dirtRoughness, bark, barkNormal, barkRoughness,
    slab] = await Promise.all([
    ...['wet-walk', 'bridge-parapet', 'trail-fence'].map(load),
    roadAsphalt(),trailAsphalt(),
    ...['diff','nor_gl','rough'].map(channel=>groundLoader.loadAsync(new URL(
      `../../../parts/midwest-town/dry-ground/${channel}.jpg`,import.meta.url))),
    ...['diff','nor_gl','rough'].map(channel=>groundLoader.loadAsync(new URL(
      `../../../parts/midwest-town/bark/${channel}.jpg`,import.meta.url))),
    // Brushed concrete supplies matched color, relief, and roughness.
    brushedConcrete(),
  ]);
  const {normalMap:slabNormal,roughnessMap:slabRoughness}=slab;
  dirt.colorSpace = bark.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [dirt,dirtNormal,dirtRoughness,bark,barkNormal,barkRoughness,slabNormal,slabRoughness]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  const micro = microDetail();
  // Scalar-roughness materials get the shared micro-roughness map (mean ≈ 0.81 at roughness 1) so no surface
  // has one uniform sheen. A material with its own roughnessMap keeps it, at roughness 1.
  const material = (color, map, surface = '', options = {}, { damp = false, roughness = 1, roughen = '' } = {}) => {
    const params = { color, roughness, roughnessMap: micro, ...options };
    if (map) params.map = map;
    return mistMaterial(new THREE.MeshStandardMaterial(params), surface + (damp ? dampColor : ''), roughen || (damp ? dampRoughness : ''));
  };
  return {
    dirt: material(0x524c42, dirt, `
      vec2 ground = vMistWorld.xz;
      float patches = 0.54 + 0.22*sin(ground.y*0.37+ground.x*0.14) + 0.20*sin(ground.x*0.18-ground.y*0.17);
      vec3 second = texture2D(map,mat2(0.84,-0.54,0.54,0.84)*ground*0.69).rgb;
      vec3 earth = mix(diffuseColor.rgb, second*vec3(0.18,0.16,0.14), 0.23+patches*0.32);
      float gray = dot(earth,vec3(0.213,0.715,0.072));
      earth = mix(earth, vec3(gray)*vec3(1.04,0.99,0.88),0.5);
      float cinder = smoothstep(0.53,0.82,patches+sin(ground.x*0.87-ground.y*0.73)*0.08);
      diffuseColor.rgb = mix(earth*(1.04-patches*0.20),earth*vec3(1.16,1.15,1.08), cinder*0.45);
      // The dry-ground scan leans violet under grey light; pull it toward olive-brown soil.
      diffuseColor.rgb *= vec3(0.97,1.0,0.86);
    `, { normalMap:dirtNormal, roughnessMap:dirtRoughness, normalScale:new THREE.Vector2(0.5,0.5), envMapIntensity:0.8 },
      // Damp soil darkens but stays matte; a glossy floor of dirt reads as plastic at grazing angles.
      { damp: true, roughen: 'roughnessFactor = max(roughnessFactor * (1.0 - 0.15*dampMask), 0.82);' }),
    asphalt,
    bark: material(0xa79e92,bark,`
      float grey=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey)*vec3(1.06,1.0,.93),.45);
    `,{normalMap:barkNormal,roughnessMap:barkRoughness,normalScale:new THREE.Vector2(.95,.95),envMapIntensity:.75}),
    walk: material(0xb6b0a5,slab.map,undefined,
      {...slab,normalScale:new THREE.Vector2(.88,.88),envMapIntensity:.60},
      {roughen:'roughnessFactor = max(roughnessFactor, .89);'}),
    trail: material(0xc6c0b3,wornAsphalt.map,undefined,{
      ...wornAsphalt,normalScale:new THREE.Vector2(.93,.93),envMapIntensity:.34,
    },{roughen:'roughnessFactor = max(roughnessFactor, .85);'}),
    wall: material(0x8f8a81, concrete, `
      vec3 p=vMistWorld;
      float weather=0.72+0.15*sin(p.x*0.28-p.z*0.45)*sin(p.y*0.85+p.z*1.17);
      float runoff=sin(p.x*22.1+p.z*24.8)*sin(p.x*9.4-p.z*7.8);
      diffuseColor.rgb*=weather+0.12*runoff;
    `, {bumpMap:concrete,bumpScale:0.036,roughnessMap:slabRoughness,envMapIntensity:0.85}),
    castWarning: weatheredPaving(material(0x7d725c,pavement, `
      vec3 p=vMistWorld;
      diffuseColor.rgb *= 0.89+0.10*sin(p.x*18.2+p.z*14.7)*cos(p.z*9.7);
    `, {bumpMap:pavement,bumpScale:0.018,envMapIntensity:0.73}, {damp:true,roughen:'roughnessFactor = 0.98;'})),
    dark: material(0x55554f, concrete),
    // The privacy fence is one slab; give it boards: per-board tone, dark gaps, and rougher, greyer weathered wood.
    wood: material(0xb3ab98, wood, `
      vec3 q = vMistWorld;
      float along = (q.x*0.998 + q.z*0.062) / 0.142;
      float board = floor(along), f = fract(along);
      float gap = smoothstep(0.0,0.06,f) * smoothstep(1.0,0.94,f);
      float tone = fract(sin(board*12.9898)*43758.5453);
      diffuseColor.rgb *= (0.82 + 0.26*tone) * mix(0.38, 1.0, gap);
    `, { envMapIntensity:0.7 }),
    iron: material(0x505554, undefined, undefined, { envMapIntensity:1 }, { roughness: 0.8 }),
    black: material(0x222624, undefined, undefined, { envMapIntensity:1 }, { roughness: 0.78 }),
    white: material(0xa9aaa2),
    tactile: material(0x8f5440),
    tactileHighlight: material(0x985c46),
    sign: material(0x416350, undefined, undefined, { envMapIntensity:0.9 }, { roughness: 0.85 }),
    grass: material(0x4a4134, undefined, undefined, {side:THREE.DoubleSide, envMapIntensity:0.6}),
    straw: material(0x6f685a, undefined, undefined, {side:THREE.DoubleSide, envMapIntensity:0.6}),
  };
};

function ribbon(line, width, softEdge = false, chipped=false,uvScale=.31) {
  const p = [], uv = [], indices = [], verge = [];
  const half=width/2;
  const across=softEdge ? [-half,-half+0.18,half-0.18,half] : [-half,half];
  for (const [i, [x, z, y]] of line.entries()) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (const offset of across) {
      const outer=chipped && softEdge && Math.abs(offset)===half;
      const chip=outer?.075*Math.max(0,Math.sin(x*2.9+z*4.7+offset*2.3))**2:0;
      const inset=offset-Math.sign(offset)*chip;
      const wx = x + (b[1] - a[1]) / span * inset;
      const wz = z - (b[0] - a[0]) / span * inset;
      p.push(wx,y-chip*.19,wz);
      uv.push(wx*uvScale,wz*uvScale);
      if (softEdge) verge.push(half-Math.abs(offset));
    }
    if (!i) continue;
    const offset=(i-1)*across.length;
    for (let j=0;j<across.length-1;j++) {
      const left=offset+j, next=left+across.length;
      indices.push(left,next+1,left+1,next+1,left,next);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (softEdge) mesh.setAttribute('pavingInset',new THREE.Float32BufferAttribute(verge,1));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

function featherPaving(material) {
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    compile(shader);
    shader.vertexShader='attribute float pavingInset; varying float edgeDistance;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nedgeDistance = pavingInset;');
    shader.fragmentShader='varying float edgeDistance;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float edgeNoise = sin(vMistWorld.x*18.0+sin(vMistWorld.z*23.0))*sin(vMistWorld.z*19.0)*0.041;
      float crumble = smoothstep(.33,.80,.5+.5*sin(vMistWorld.x*3.4+vMistWorld.z*4.9))*.065;
      float silt = 1.0-smoothstep(0.015,0.125,edgeDistance+edgeNoise-crumble);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.13,0.114,0.083),silt*0.29);
    `);
  };
}

function sceneBuilder(scene, materials, stream=false) {
  const instances = new Map();
  const sparse=new Map();
  function instance(geometry,material,transform) {
    const offset=transform.elements;
    const cell=Math.floor(offset[12]/108)+':'+Math.floor(offset[14]/108);
    const selections=sparse.get(geometry) ?? new Map();
    sparse.set(geometry,selections);
    const group=selections.get(cell) ?? {material,poses:[]};
    selections.set(cell,group);
    group.poses.push(transform.clone());
  }
  const queue = (geometry, material, matrix = new THREE.Matrix4()) => {
    const mesh = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(matrix);
    if ((material===materials.walk || material===materials.trail) && !mesh.hasAttribute('pavingInset')) {
      mesh.setAttribute('pavingInset',new THREE.Float32BufferAttribute(
        new Float32Array(mesh.getAttribute('position').count).fill(1),1));
    }
    let cell='';
    if (stream) {
      mesh.computeBoundingBox();
      const {min,max}=mesh.boundingBox;
      cell=`${Math.floor((min.x+max.x)/160)},${Math.floor((min.z+max.z)/160)}`;
    }
    if (!instances.has(cell)) instances.set(cell,new Map());
    const byMaterial=instances.get(cell);
    if (!byMaterial.has(material)) byMaterial.set(material,[]);
    byMaterial.get(material).push(mesh);
  };
  const orient = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const position = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3(1, 0, 0);
  const direction = new THREE.Vector3();
  const transform = new THREE.Matrix4();

  function box(x, y, z, w, h, d, mat, yaw = 0) {
    orient.setFromAxisAngle(yAxis, yaw);
    transform.compose(position.set(x, y, z), orient, size.set(1, 1, 1));
    return queue(new THREE.BoxGeometry(w, h, d), mat, transform);
  }
  function beam(a, b, h, w, mat) {
    direction.fromArray(b).sub(position.fromArray(a));
    const distance = direction.length();
    if (distance < 0.001) return;
    orient.setFromUnitVectors(xAxis, direction.multiplyScalar(1 / distance));
    position.fromArray(a).lerp(new THREE.Vector3(...b), 0.5);
    transform.compose(position, orient, size.set(1, 1, 1));
    queue(new THREE.BoxGeometry(distance, h, w), mat, transform);
  }
  function flush() {
    for (const [geometry,selections] of sparse) for (const {material,poses} of selections.values()) {
      const mesh=new THREE.InstancedMesh(geometry,material,poses.length);
      for (const [i,pose] of poses.entries()) mesh.setMatrixAt(i,pose);
      mesh.castShadow=mesh.receiveShadow=true;
      scene.add(mesh);
    }
    for (const byMaterial of instances.values()) for (const [mat,list] of byMaterial) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.castShadow = mat.isMeshStandardMaterial && mat !== materials.road && mat !== materials.trail &&
        mat !== materials.grass && mat !== materials.straw;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  return { box, beam, queue, instance, flush };
}

function buildTerrain(scene, site, model, mat, bounds) {
  const g = site.elevation;
  // Pad the surveyed grid so the land runs on into the fog; samples beyond it hold the edge heights.
  const pad = 45;
  const {x0,x1,z0,z1}=bounds ?? {x0:g.x-pad*g.step,x1:g.x+(g.columns-1+pad)*g.step,
    z0:g.z-pad*g.step,z1:g.z+(g.rows-1+pad)*g.step};
  const terrain = new THREE.PlaneGeometry(x1-x0,z1-z0,(x1-x0)/g.step,(z1-z0)/g.step);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate((x0+x1)/2,0,(z0+z1)/2);
  const p = terrain.getAttribute('position');
  const uv = terrain.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, model.terrain(x, z) - 0.022);
    uv.setXY(i, x * 0.26, z * 0.26);
  }
  terrain.computeVertexNormals();
  if (bounds) {
    // Keep a shared vertex grid and its continuous normals. Individual tiles
    // own only their index lists and culling bounds.
    const cols=(x1-x0)/g.step, rows=(z1-z0)/g.step, tileSize=40;
    const [position,normal,uv]=['position','normal','uv'].map(name=>terrain.getAttribute(name));
    for(let row=0;row<rows;row+=tileSize) for(let col=0;col<cols;col+=tileSize) {
      const lastRow=Math.min(rows,row+tileSize), lastCol=Math.min(cols,col+tileSize);
      const indices=[], box=new THREE.Box3();
      const vertex=new THREE.Vector3();
      for(let v=row;v<=lastRow;v++) for(let u=col;u<=lastCol;u++) {
        const i=v*(cols+1)+u;
        box.expandByPoint(vertex.fromBufferAttribute(position,i));
        if(v===lastRow || u===lastCol) continue;
        const below=i+cols+1;
        indices.push(i,below,i+1,below,below+1,i+1);
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',position).setAttribute('normal',normal).setAttribute('uv',uv);
      geometry.setIndex(indices);
      geometry.boundingBox=box;
      geometry.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
      const mesh=new THREE.Mesh(geometry,mat.dirt);
      mesh.receiveShadow=true;
      scene.add(mesh);
    }
    return;
  }
  const mesh = new THREE.Mesh(terrain, mat.dirt);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function buildStructure(site, model, parts, m, fixtures, stream=false) {
  const { box, beam, queue } = parts;
  const { bridge, bridgeZ, ramp } = model;
  const span = site.bridgeSpan;
  const blockers = [];
  function lineBeam(line, height, width, mat) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      beam([a[0], a[2], a[1]], [b[0], b[2], b[1]], height, width, mat);
    }
  }
  const upper = subdivide([[0, 0], [span, 0]], x => bridge(x), 6);
  const structuralStations=subdivide([[-17,0],[span,0]],x=>x<0?ramp(x):bridge(x),5);
  const top=x=>x<0?ramp(x):bridge(x);
  const nearEdge=x=>model.roadEdges(x)[0];
  const farEdge=x=>model.roadEdges(x)[1];
  const length=stream?80:model.roadEnd-model.roadStart;
  for(let x=model.roadStart;x<model.roadEnd;x+=length) {
    queue(deckMesh(x,Math.min(x+length,model.roadEnd),nearEdge,farEdge,model.deckAt),m.road);
  }
  // The deck slab ends at the parapets on both sides (it used to be a fixed-width sheet that left a ledge
  // outside the north rail), with a fascia down each edge hiding the girder ends.
  const band = (north, south, y, down) => {
    const p = [], uv = [], index = [];
    for (const [i, [x]] of structuralStations.entries()) {
      for (const z of [north(x), south(x)]) { p.push(x, y(x), z); uv.push(x * 0.31, z * 0.31); }
      if (!i) continue;
      const a = (i - 1) * 2;
      if (down) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  queue(band(model.deckNorth, () => model.deckSouth, x => top(x) - 0.19, false), m.wall);
  queue(band(x => model.deckNorth(x) + 0.3, () => model.deckSouth - 0.3, x => top(x) - 0.55, true), m.dark);
  lineBeam(structuralStations.map(([x]) => [x, model.deckNorth(x) + 0.1, top(x) - 0.62]), 0.86, 0.2, m.wall);
  lineBeam(structuralStations.map(([x]) => [x, model.deckSouth - 0.1, top(x) - 0.62]), 0.86, 0.2, m.wall);

  for (let offset = -10; offset <= 8; offset += 1.8) {
    const girders = upper.map(([x, , y]) => [x, offset, y - 0.70]);
    lineBeam(girders, 0.70, 0.28, m.dark);
  }

  // Exposed approach bearings and the first pier are visible from the river path.
  for (const x of [-8.7,3]) {
    const soffit=top(x)-.94;
    box(x,soffit-.27,-1.4,1.55,.56,21.3,m.wall);
    for(const z of [-9.05,-3.9,2.6,8.15]) {
      const footing=model.terrain(x,z)-.44, cap=soffit-.31;
      if (cap<=footing) continue;
      box(x,(cap+footing)/2,z,1.00,cap-footing,1.26,m.wall);
      box(x,cap-.12,z,1.17,.23,1.46,m.wall);
      blockers.push({line:[[x,z-.63,footing],[x,z+.63,footing]],radius:.53,lowest:-.2,highest:cap-footing});
    }
  }
  for (const x of [17, 72, 127, 184, 242, 299, 355, 401]) {
    const height = bridge(x) - 1.52;
    box(x, height, -1.65, 2.5, 0.75, 21.6, m.wall);
    for (const z of [-10.7, -4.9, 1.1, 7.5]) {
      box(x, (height - 0.65) / 2, z, 1.43, height + 0.45, 1.75, m.wall);
    }
  }
  for (let x = 2; x < span - 1; x += 3.40) {
    const y = bridge(x);
    setFixture(parts,fixtures.street.railPost,x,y+0.535,bridgeZ(x)-1.58);
    setFixture(parts,fixtures.street.railPost,x,y+0.535,9.39);
  }
  for (const wall of [
    { z: x => bridgeZ(x) - 1.58, offset: 0.25, h: 0.57, w: 0.42, mat: m.wall },
    { z: () => 9.39, offset: 0.25, h: 0.57, w: 0.41, mat: m.wall },
    { z: x => bridgeZ(x) + 1.37, offset: 0.17, h: 0.32, w: 0.23, mat: m.wall },
  ]) {
    const line = upper.map(([x]) => [x, wall.z(x), bridge(x) + wall.offset]);
    lineBeam(line, wall.h, wall.w, wall.mat);
    blockers.push({ line, radius: wall.w * 0.5 + 0.15, lowest: -0.38, highest: 0.68 });
  }
  for (let x=0;x<span;x+=3.4) {
    const end=Math.min(span,x+3.38);
    for (const rise of [0.76,1.13]) for (const side of [-1,1]) {
      const z=side<0?bridgeZ(x)-1.58:9.39;
      const endZ=side<0?bridgeZ(end)-1.58:9.39;
      railSection(parts,fixtures.street,x,bridge(x)+rise,z,end,bridge(end)+rise,endZ);
    }
  }
  for (let x = 0; x < span; x += 51) {
    box(x, bridge(x) + 0.026, 0, 0.12, 0.022, 18.1, m.black);
  }
  for (const [index, x] of [2, 43, 87, 131, 175, 219, 263, 307, 351, 397].entries()) {
    const side = index % 2 ? 1 : -1;
    const z = side < 0 ? bridgeZ(x) - 1.18 : 8.94;
    setRoadLamp(parts, fixtures.lamp, x, bridge(x)+(side<0?0.132:0.020), z, -side, 8.2);
  }

  // Wing walls carry each parapet a few metres onto the approach fill, flaring outward, so the barriers
  // end into the embankment instead of stopping in the air.
  for (const [start, direction] of [[0, -1], [span, 1]]) {
    for (const side of [-1, 1]) {
      const wing = [];
      for (let k = 0; k <= 7; k++) {
        const x = start + direction * k;
        const z = (side < 0 ? bridgeZ(clamp(start, 0.5, span)) - 1.58 : 9.39) + side * k * 0.13;
        wing.push([x, z, model.grade(x) + 0.25]);
      }
      for (let k = 1; k < wing.length; k++) {
        const [a, b] = [wing[k - 1], wing[k]];
        const top = Math.max(a[2], b[2]) + 0.57;
        const foot = Math.min(model.terrain(a[0], a[1]), model.terrain(b[0], b[1])) - 0.35;
        const drop = top - foot;
        beam([a[0], foot + drop / 2, a[1]], [b[0], foot + drop / 2, b[1]], drop, 0.42, m.wall);
      }
      setFixture(parts, fixtures.street.railPost, wing.at(-1)[0], wing.at(-1)[2] + 0.535, wing.at(-1)[1]);
      blockers.push({ line: wing, radius: 0.36, lowest: -0.6, highest: 1.2 });
    }
  }
  // East abutment: a cap beam carries the deck end, and the spill-through slope below it is paved like the west one.
  box(span - 0.7, bridge(span) - 1.42, (model.deckNorth(span) + model.deckSouth) / 2, 1.5, 0.82,
    model.deckSouth - model.deckNorth(span) - 0.4, m.wall);
  const spill = new THREE.PlaneGeometry(19, 26, 24, 30);
  spill.rotateX(-Math.PI / 2);
  spill.translate(span - 7.5, 0, -1.6);
  const spillPoints = spill.getAttribute('position');
  const spillUv = spill.getAttribute('uv');
  for (let i = 0; i < spillPoints.count; i++) {
    const x = spillPoints.getX(i);
    const z = spillPoints.getZ(i);
    const under = z > model.deckNorth(x) + 0.4 && z < model.deckSouth - 0.4;
    spillPoints.setY(i, under ? Math.min(model.terrain(x, z) + 0.017, model.grade(x) - 1.12) : model.terrain(x, z) - 0.3);
    spillUv.setXY(i, x * 0.36, z * 0.36);
  }
  spill.computeVertexNormals();
  queue(spill, m.wall);

  // Land-side concrete slope behind the underpass and a real opening where the park path meets the sidewalk.
  const incline = new THREE.PlaneGeometry(17.8, 20.6, 24, 28);
  incline.rotateX(-Math.PI / 2);
  incline.translate(-7.15, 0, -0.22);
  const inclinePoints = incline.getAttribute('position');
  const inclineUv = incline.getAttribute('uv');
  for (let i = 0; i < inclinePoints.count; i++) {
    const x = inclinePoints.getX(i);
    const z = inclinePoints.getZ(i);
    inclinePoints.setY(i, Math.min(model.terrain(x, z) + 0.017, (x < 0 ? ramp(x) : bridge(x)) - 0.52));
    inclineUv.setXY(i, x * 0.36, z * 0.36);
  }
  incline.computeVertexNormals();
  queue(incline, m.wall);

  // The underpass fence guards the river side of the concrete platform.
  const fence = model.underpassFence.filter((_, i, all) => i % 4 === 0 || i === all.length - 1);
  blockers.push({ line: fence, radius: 0.22, lowest: -0.22, highest: 1.38 });
  const splitFence = subdivide(fence, (x, z) => nearest(x, z, model.underpassFence).y + 0.03, 2.0);
  for (let i = 1; i < splitFence.length; i++) {
    const [a, b] = [splitFence[i - 1], splitFence[i]];
    box(a[0], a[2] + 0.61, a[1], 0.05, 1.22, 0.05, m.iron);
    for (const y of [0.16, 1.05]) beam([a[0], a[2] + y, a[1]], [b[0], b[2] + y, b[1]], 0.035, 0.035, m.iron);
    for (let j = 1; j < 10; j++) {
      const t = j / 10;
      for (const lean of [-0.068, 0.068]) {
        beam([lerp(a[0], b[0], t - lean), lerp(a[2], b[2], t) + 0.18, lerp(a[1], b[1], t - lean)],
          [lerp(a[0], b[0], t + lean), lerp(a[2], b[2], t) + 1.02, lerp(a[1], b[1], t + lean)], 0.007, 0.007, m.iron);
      }
    }
  }
  for (const [a, b] of [[-93, -50], [-42, -3]]) {
    const route = subdivide([[a, -20.1 + (a + 93) * 0.062], [b, -20.1 + (b + 93) * 0.062]], (x, z) => model.terrain(x, z), 1.6);
    lineBeam(route.map(([x, z, y]) => [x, z, y + 0.94]), 1.89, 0.16, m.wood);
    for (const [x, z, y] of route) box(x, y + 0.94, z, 0.10, 1.98, 0.20, m.wood);
    blockers.push({ line: route, radius: 0.28, lowest: -0.35, highest: 1.92 });
  }
  return blockers;
}

function junction(model, parts, m, fixtures) {
  const { box, queue } = parts;
  const base = (x, z) => model.terrain(x, z);

  const obstacles=assembleSignals(parts,fixtures.street,model.groundFoot);

  for (const x of [-88, -76, -53, -30, -10]) {
    const sidewalk = model.paths[2].line;
    const hit = nearest(x, -16.5, sidewalk);
    const z = lerp(sidewalk[hit.i - 1][1], sidewalk[hit.i][1], hit.t) - 1.85;
    setRoadLamp(parts, fixtures.lamp, x, model.groundFoot(x,z), z, 1, 8.1);
    obstacles.push({x,z,radius:0.30});
  }

  // The grates sit inside the north approach's paved gutter.
  for (const x of [-89.4,-73.6]) {
    const z=model.roadNorth(x)+0.31;
    addDrain(parts,fixtures.street,x,model.deckAt(x,z)-0.035,z);
  }

  function signMap(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#466a57';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#c2c8b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 502, 102);
    ctx.fillStyle = '#e0e2d7';
    ctx.font = 'bold 41px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 57, 465);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return mistMaterial(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  }
  const y = base(-106.5, -16.4);
  box(-106.5, y + 1.73, -16.4, 0.057, 3.45, 0.057, m.iron);
  for (const [height, title] of [[3.58, placeNames.avenue], [3.22, placeNames.expressway]]) {
    const geometry = new THREE.PlaneGeometry(1.32, 0.29);
    geometry.rotateY(height > 3.5 ? Math.PI / 2 : 0);
    geometry.translate(-106.5, y + height, -16.4);
    queue(geometry, signMap(title));
  }
  return obstacles;
}

function buildings(site, model, parts, materials, root, furnish, scans) {
  const detailed = houseFinishes(mistMaterial,scans);
  const ao = contactShadow(mistMaterial);
  const houseTypes = ['ranch', 'cape', 'split', 'box'];
  const preset = { 7:'century', 8:'ranch', 9:'cape', 17:'split', 19:'box' };
  const footprints = [], lots = [], homes = [];
  for (const [id, ring] of site.buildings.entries()) {
    const x0 = Math.min(...ring.map(point => point[0])), x1 = Math.max(...ring.map(point => point[0]));
    const z0 = Math.min(...ring.map(point => point[1])), z1 = Math.max(...ring.map(point => point[1]));
    if (x1 - x0 < 2.7 || z1 - z0 < 2.7) continue;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    if (inPark(x,z) || ring.some(([px,pz])=>inPark(px,pz))) continue;
    const street = [...model.roads, ...model.paths].reduce((best, route) => {
      const point = nearest(x,z,route.line);
      return point.d < best.point.d ? { point, route } : best;
    },{ point:{d:Infinity}, route:null });
    const a = street.route.line[street.point.i - 1], b = street.route.line[street.point.i];
    const px = lerp(a[0],b[0],street.point.t), pz = lerp(a[1],b[1],street.point.t);
    const yaw = id === 7 ? 0.19 : Math.atan2(px - x,pz - z);
    const type = preset[id] ?? houseTypes[(id * 3 + Math.floor(id / 3)) % houseTypes.length];
    const span = Math.max(x1-x0,z1-z0);
    const width = id === 7 ? 10.4 : clamp(span * 0.94, 5.7, 14.6);
    const depth = id === 7 ? 9.8 : clamp(Math.min(x1-x0,z1-z0)*0.86, 4.9, 11.0);
    let y = model.terrain(x,z);
    const garage = id === 7 || ((type === 'ranch' || type === 'box') && width >= 9);
    if (furnish) {
      const c=Math.cos(yaw), s=Math.sin(yaw);
      for (const dx of [-width*.49,0,width*.49]) for (const dz of [-depth*.49,depth*.49]) {
        y=Math.max(y,model.groundFoot(x+dx*c+dz*s,z-dx*s+dz*c)-.10);
      }
    }
    const layout={type,x,y,z,yaw,width,depth,seed:id*73+38,
      terrain:furnish?model.groundFoot:model.terrain,garage,walkable:Boolean(furnish)};
    const house=buildHouse(parts,detailed,layout);
    if (furnish) homes.push(furnishSurveyHouse(root,house,layout,detailed,furnish));
    footprints.push(...house.footprints);
    for (const ring of furnish?[]:house.footprints) {
      const shade = new THREE.PlaneGeometry(1,1,10,10);
      const vertices = shade.getAttribute('position');
      const uv = shade.getAttribute('uv');
      for (let i=0;i<vertices.count;i++) {
        const u = (uv.getX(i)-0.5)*1.28+0.5, v = (uv.getY(i)-0.5)*1.24+0.5;
        const sx = ring[0][0] + (ring[1][0]-ring[0][0])*u + (ring[3][0]-ring[0][0])*v;
        const sz = ring[0][1] + (ring[1][1]-ring[0][1])*u + (ring[3][1]-ring[0][1])*v;
        vertices.setXYZ(i,sx,model.terrain(sx,sz)+0.012,sz);
      }
      shade.computeVertexNormals();
      parts.queue(shade,ao);
    }
    if (id===7) {
      const {world} = house;
      const path = (line,width,material) => parts.queue(ribbon(subdivide(line,(x,z)=>model.terrain(x,z)+0.04,0.54),width,true,false,.4),material);
      path([world(-0.1,8.2),world(-0.17,9.7),world(0.15,11.35),world(0.50,13.1)],1.10,materials.walk);
      for (const offset of [-0.77,0.77]) {
        path([world(7.75+offset,1.08),world(7.75+offset,3.9),world(8.0+offset,7.22),world(8.44+offset,11.15)],0.51,materials.walk);
      }
    }
    lots.push({x,z,width,depth,type,world:house.world});
  }
  return { footprints,lots,homes };
}

function winterTrees(site, model, parts, materials, park, houses, kit) {
  const obstacles=[];
  let seed=701;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
  const species=kit.map(level=>level.map(tree=>tree.map(piece=>({
    geometry:piece.geometry,
    material:piece.material.name==='Hardwood bark' ? materials.bark : piece.material,
  }))));
  function plant(x,z,id,scale,yaw,stretch=1,detail=1) {
    const y=model.groundFoot(x,z);
    setFixture({instance:parts.instance},species[detail][id],x,y,z,yaw,scale,scale*stretch,scale);
    obstacles.push({x,z,min:y,radius:(id===3?0.53:0.43)*scale});
  }
  const established=[[-86.3,24.6,1.07],[-79.4,22.5,.89],[-83.5,36.3,1.19],[-71.2,30.2,1.11],
    [-92.7,29.4,.91],[-72.4,23.8,.65],[-69.4,36.7,.96],[-88.8,38.6,1.13]];
  for(const [i,[x,z,scale]] of established.entries()) plant(x,z,i%4,scale,i*2.399,1.02,i<6?0:1);
  for (let i=0;i<900 && obstacles.length<80;i++) {
    const close=i<410;
    const x=close?-91+random()*109:-170+random()*658;
    const z=close?-101+random()*269:-159+random()*333;
    if(model.groundFoot(x,z)<0.72 || model.onCorridor(x,z,1.4) ||
      (x>0 && x<site.bridgeSpan+5 && Math.abs(z)<16)) continue;
    if(Math.hypot(x-park.shelter[0],z-park.shelter[1])<6.8) continue;
    if(houses.footprints.some(ring=>polygonContains(x,z,ring))) continue;
    if(houses.lots.some(lot=>Math.hypot(x-lot.x,z-lot.z)<(lot.type==='century'?18:lot.width*.65+2.0))) continue;
    if(model.paths.some(path=>nearest(x,z,path.line).d<(path.width/2+1.15)**2)) continue;
    if(model.roads.some(road=>nearest(x,z,road.line).d<(road.width/2+1.3)**2)) continue;
    if(park.obstacles.some(prop=>Math.hypot(x-prop.x,z-prop.z)<prop.radius+1.4)) continue;
    if(obstacles.some(tree=>(x-tree.x)**2+(z-tree.z)**2<18)) continue;
    const detail = close && (Math.hypot(x-2.3,z-71.2)<11 || Math.hypot(x+92,z-22)<14) ? 0 : 1;
    plant(x,z,Math.floor(random()*species[detail].length),0.56+random()*0.64,random()*Math.PI*2,0.85+random()*0.25,detail);
  }
  return obstacles;
}

export async function createCrossing(scene, {root=scene,join,offset=new THREE.Vector3(),furnish}={}) {
  const response = await fetch(new URL('./crossing-map.json', import.meta.url));
  if (!response.ok) throw new Error('Missing surveyed crossing map.');
  const site = await response.json();
  site.crosswalks[1][0] = parkMouth;
  const model = buildCrossingSurfaces(site,join);
  const [materials,fixtures,scans] = await Promise.all([createMaterials(),loadRoadFixtures(),facadeScans()]);
  const roadSurface = createRoadSurface(scene, site.crosswalks.filter((_,i)=>i !== 4), materials.asphalt, model, offset);
  materials.road = roadSurface.material;
  const parts = sceneBuilder(root, materials, Boolean(join));
  featherPaving(materials.walk);
  featherPaving(materials.trail);
  const lighting = !join && await daylight(scene, { hdri: haven(look.environment.hdri), color: mist, smoke: 0.88,
    environmentIntensity: look.environment.intensity, sunIntensity: look.sun.intensity, sunColor: look.sun.color,
    sunElevation: look.sun.elevation, sunAzimuth: look.sun.azimuth, shadowRadius: look.sun.shadowRadius,
    fillIntensity: look.fill.intensity, toneMapping: THREE[look.renderer.toneMapping + 'ToneMapping'],
    exposure: look.renderer.exposure });
  buildTerrain(root, site, model, materials, join?.bounds);
  parts.queue(joinedPaving(model.paths.filter(path=>path.style==='trail'),model.groundFoot),materials.trail);
  for (const {point:[x,z,y],radius,style} of model.junctions) {
    if (style==='trail') continue;
    const surface=new THREE.CircleGeometry(radius,24).rotateX(-Math.PI/2).translate(x,y+.018,z);
    const positions=surface.getAttribute('position'), uv=surface.getAttribute('uv');
    const inset=new Float32Array(positions.count).fill(.20,0,1);
    for (let i=0;i<positions.count;i++) uv.setXY(i,positions.getX(i)*.4,positions.getZ(i)*.4);
    surface.setAttribute('pavingInset',new THREE.BufferAttribute(inset,1));
    parts.queue(surface,materials.walk);
  }
  for (const path of model.paths) {
    if (path.style==='trail') continue;
    if (path.style === 'platform') {
      const slab = ribbon(path.line.map(([x,z,y])=>[x,z,y+0.028]), path.width,false,false,.4);
      parts.queue(slab, materials.walk);
      parts.queue(slabEdges(slab, model.groundFoot), materials.wall);
      continue;
    }
    const line = path.line.map(([x,z,y])=>[x,z,y+0.028]);
    const lay=(section,mat,soft=true)=>{
      const surface=ribbon(section,path.width,soft,Boolean(join),mat===materials.walk?.4:.31);
      parts.queue(surface,mat);
      const support = path===model.paths[3] ? (x,z)=>model.bridge(x)-0.19 : model.groundFoot;
      parts.queue(slabEdges(surface,support),materials.wall);
    };
    if (path.style==='curb-cut') {
      const seam = line.findIndex(([,z])=>z>=parkMouth[1]+parkTactileDepth-0.0001);
      lay(line.slice(0,seam+1),materials.castWarning,false);
      lay(line.slice(seam),materials.walk);
      parkCurbDomes(parts,materials.castWarning,line.slice(0,seam+1),path.width);
    } else {
      lay(line,materials.walk);
    }
    if (join || path !== model.paths[2] && path !== model.paths[3]) continue;
    for (let i = 2; i < path.line.length - 1; i++) {
      const [x, z, y] = path.line[i];
      const a = path.line[i - 1];
      const b = path.line[i + 1];
      const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
      parts.box(x, y + 0.036, z, path.width - 0.09, 0.004, 0.019, materials.dark, yaw);
    }
  }
  for (const [i,road] of model.roads.entries()) {
    if(i<6) continue;
    if(i>=6 && i<=9) {
      // Carry the cross street beneath the junction surface so the two asphalt meshes do not fight.
      const line=road.line.map(([x,z,y])=>[x,z,z<model.roadSouth(x)+0.10 && z>model.roadNorth(x)-.10
        ? model.ramp(x)+0.007 : lerp(model.ramp(x)+.007,y,
          THREE.MathUtils.smoothstep(Math.max(z-model.roadSouth(x),model.roadNorth(x)-z),.10,5.5))]);
      parts.queue(ribbon(line,road.width),materials.road);
    } else {
      parts.queue(ribbon(road.line,road.width),materials.road);
    }
  }
  const blockers = buildStructure(site, model, parts, materials, fixtures, Boolean(join));
  const streetObstacles=junction(model, parts, materials, fixtures);
  streetObstacles.push(...pedestrianCorners(site, model, parts, materials, fixtures.street));
  scatterRoadDebris(parts,fixtures.rubble,model,site.bridgeSpan);
  const park = parkFurniture(model, parts, materials, fixtures.street);
  park.obstacles.push(...parkPortal(model, parts, materials, fixtures),...streetObstacles);
  const houses = buildings(site, model, parts, materials, root, furnish, scans);
  const yardEdges = houses.lots.flatMap(({width,depth,type,world}) => {
    const front = depth/2 + (type==='century' ? 2.22 : 0.10);
    const a = width/2;
    const accept = (x,z) => !houses.footprints.some(ring=>polygonContains(x,z,ring))
      && !model.onCorridor(x,z,.15)
      && !model.roads.some(road=>nearest(x,z,road.line).d < (road.width/2+0.20)**2);
    return [
      {line:[world(-a-0.12,-depth*0.26),world(-a-0.12,front+0.20),world(-0.84,front+0.20)],radius:0.8,density:1.8,accept},
      {line:[world(0.87,front+0.21),world(a+0.3,front+0.23),world(a+0.37,-depth*0.28)],radius:1.0,density:1.8,accept},
      {line:[world(-a-0.5,front-0.42),world(-a-0.5,front+0.63),world(-a+1.2,front+0.51)],radius:1.18,density:5,accept},
      {line:[world(a-0.75,front+0.49),world(a+0.60,front+0.50),world(a+0.58,front-0.43)],radius:1.21,density:5,accept},
    ];
  });
  verge(yardEdges,model.terrain,parts,materials,643);
  const trees = winterTrees(site, model, parts, materials, park, houses, fixtures.trees);
  for (const [x,z,yaw] of [[-77.9,25.1,0.55],[-58.4,39.7,1.30],[-8.5,67.0,2.2]]) {
    const tooClose = model.paths.some(path=>nearest(x,z,path.line).d < (path.width/2+2.2)**2)
      || trees.some(tree=>Math.hypot(x-tree.x,z-tree.z)<2.25)
      || park.obstacles.some(prop=>Math.hypot(x-prop.x,z-prop.z)<2.15);
    if (!tooClose) park.obstacles.push(...setFallenLog(parts,fixtures.log,model,x,z,yaw));
  }
  parts.flush();
  const bounds=join?.bounds;
  const water = makeWater(root, bounds ? {
    width:bounds.x1-bounds.x0,depth:bounds.z1-bounds.z0,x:(bounds.x0+bounds.x1)/2,z:(bounds.z0+bounds.z1)/2,y:riverLevel,
    reflectionInterval:.12,
  } : { width: 712, depth: 385, x: 150, z: 7, y: riverLevel });

  function move(x, z, feet) {
    if (bounds ? x<bounds.x0 || x>bounds.x1 || z<bounds.z0 || z>bounds.z1 : x < -192 || x > 495 || z < -174 || z > 184) return null;
    let height = model.level(x, z, feet);
    if (height <= riverLevel + 0.16) return null;
    if (blockers.some(piece => {
      const hit = nearest(x, z, piece.line);
      return hit.d < piece.radius ** 2 && feet - hit.y > piece.lowest && feet - hit.y < piece.highest;
    })) return null;
    if (furnish) {
      for (const house of houses.homes) {
        if (Math.abs(x-house.x)>house.radius || Math.abs(z-house.z)>house.radius) continue;
        height=house.support(x,feet,z,height);
        if (height===null) return null;
      }
    } else if (houses.footprints.some(ring => polygonContains(x, z, ring))) return null;
    if (trees.some(tree => (x - tree.x) ** 2 + (z - tree.z) ** 2 < tree.radius ** 2)) return null;
    if (park.obstacles.some(prop => (x - prop.x) ** 2 + (z - prop.z) ** 2 < prop.radius ** 2)) return null;
    return height;
  }

  const position = (line, index) => line[index];
  return {
    site, model, move, water, roadSurface, lighting, homes:houses.homes,
    spawn: position(model.paths[0].line, model.paths[0].line.findIndex(point => point[1] < 71.5)),
    junction: [-77.3, -16.38, model.ramp(-77.3) + 0.105],
    overlook: [-18.0, -12.3, model.ramp(-18) + 0.105],
    isPaved(x, z) { return model.paths.some(path => nearest(x, z, path.line).d < path.width ** 2); },
  };
}
