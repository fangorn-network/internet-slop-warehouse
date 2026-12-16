import { facadeScans } from './facade-textures.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hash, rng } from '../../parts/worldgen.js';
import { loadTownMaterials, metricUV } from '../mercy-moving/materials.js';
import { attach } from '../mercy-moving/vendor/fps-controls.js';
import { buildBuilding, material, sign } from './buildings.js';
import { loadFurnishings, loadHotelFurnishings } from './interiors.js';
import { agedInteriorPalette, loadReferenceFinishes } from './reference-interiors.js';
import { buildDuplex } from './duplex.js';
import { duplexUnits } from './duplex-plan.js';
import { duplexObjects } from './duplex-objects.js';
import { buildBurntLot } from './outskirts-ruins.js';
import { townPalette } from './palette.js';
import { addBasement } from './outskirts-basement.js';
import { outskirtsHud } from './outskirts-hud.js';
import { outskirtsView } from './outskirts-view.js';
import { canonicalFrame, daylightAt, look, nightFog } from './canonical-look.js';
import { addSiltbank, siltbankBounds } from './siltbank.js';
import { mistMaterial } from './fog-walk/river.js';
import { houseFinishes } from '../../parts/midwest-town/house-weathering.js';
import { roadAsphalt,brushedConcrete } from './paving-textures.js';
import { flarePistol } from './outskirts-flare.js';
import { createHomestead } from './outskirts-homestead.js';
import { loadVerges } from './outskirts-verges.js';
import { dressMailboxes } from './outskirts-mailboxes.js';
import { addLift } from './outskirts-lift.js';
import { buildHotel, hotelFinishes } from './outskirts-hotel.js';
import { addColonialFacade, colonialFinishes } from './outskirts-colonia.js';
import { buildStack } from './outskirts-structure.js';
import { buildCivic } from './outskirts-civic.js';
import { createUtilities, utilityPlan } from './outskirts-utilities.js';
import { utilityView } from './outskirts-utility-view.js';
import { makeHeartland, warmHeartland } from './outskirts-heartland.js';
import { countyWeather } from './outskirts-weather.js';
import { drink, eat, sleepAtInn, survivalState, takeSupply, updateSurvival } from './outskirts-survival.js';
import { overcastSky, wastelandSite } from './outskirts-wasteland.js';
import { advanceCar, carSave, parkedCar } from './outskirts-car.js';
import { survivalSound } from './outskirts-survival-sound.js?v=bridge-contact';
import { assignSlot,buildFire,campSleepHours,cargoCount,consume,fireLit,objectives,packLimit,provisions,restoreJourney,restAtCamp,spend,campClearing,floodSurveyPoint,stash } from './survival-loop.js';
import { buildKennel,kennelLot } from './outskirts-kennel.js';
import { radioModel,radioSignal } from './outskirts-radio.js';
import { campModel, provisionModel } from './outskirts-provisions.js';
import { createDogEncounter,createWildDogs,dogTrigger,dogYard } from './outskirts-dogs.js';
import { createSiltbankStory,chapterObjective,wildDogSites } from './siltbank-story.js?v=bridge-contact';
import { createReclamation,inMillraceYard } from './siltbank-reclamation.js';
import { millraceBounceLayer } from './millrace-bounce.js';
import { bridgeProcession,crowsOverhead } from './outskirts-wildlife.js?v=bridge-contact';
import { ashDrift, rainCurtain } from './outskirts-rain.js';
import { blackStatic } from './outskirts-static.js';
import { buildDistrictKit } from './outskirts-districts.js';
import { contains, cutSlab, resolveFoot } from './outskirts-stairs.js';
import { explorationMap } from './outskirts-map.js';
import {
  createLandscape, DIRECTIONS, landTypes, onRoad, roadDirection, terrainGrid, WADE_DEPTH, WATERLINE,
} from './outskirts-land.js';
import { landRenderer } from './outskirts-land-view.js';
import { districtSilhouettes } from './outskirts-silhouettes.js';
import { failedRoad, hasDetour } from './outskirts-roads.js';
import { damagedCrossing, erodedCut } from './outskirts-roadworks.js';
import {
  BLOCK, blockDepth, chunkAt, chunkKey, destinations, influenceBand, planDistrict, profiles,
  recordTravel, relayFailure, relaySettings, travelProfile,
} from './infinite-plan.js';

const districtLabel = document.querySelector('#district');
const status = document.querySelector('#status');
const prompt = document.querySelector('#prompt');
const floorIndicator = document.querySelector('#floor');
const controlHint = document.querySelector('#controls');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1907) | 0;
const flat=params.get('terrain')==='flat';
const terrainFixture=params.has('check') && params.get('world')==='procedural';
const land = createLandscape(seed,{flat,survey:flat||terrainFixture?undefined:siltbankBounds});
const terrainRevision=2;
const localPoint = ({lot,base}, x, z, y) => ({x:(x-lot.x)*lot.side,z:(z-lot.z)*lot.side,y:y-base});
const raw = text => Uint8Array.from(atob(text), c=>c.charCodeAt(0)).buffer;

function share(resource) {
  resource.userData.shared = true;
  return resource;
}

function disposeDistrict(root) {
  const geometries = new Set(), materials = new Set();
  root.traverse(object => {
    if (!object.isMesh && !object.isLine && !object.isPoints) return;
    if (object.isInstancedMesh) object.dispose();
    if (!object.geometry.userData.shared) geometries.add(object.geometry);
    for (const mat of [object.material].flat()) if (!mat.userData.shared) materials.add(mat);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const mat of materials) {
    if (mat.map && !mat.map.userData.shared) mat.map.dispose();
    mat.dispose();
  }
  root.removeFromParent();
}

async function start() {
  const scene = new T.Scene();
  const furnishing=loadFurnishings({reference:true});
  const crossingLoad = land.survey ? addSiltbank(scene,land,furnishing) : null;
  const birch = new GLTFLoader().loadAsync('../../parts/hearthwild/silver-birch.glb').then(model=>model.scene);
  const textureLoader=new T.TextureLoader();
  const [crossing, wardrobe, atlas, streets, furnish, turf, plankTexture, tree, {scene:rocks}, cutTexture, {scene:hydrantModel}, {scene:wreckModel}, {scene:wagonModel}, referenceFinishes, dressVerges, {scene:towerModel}, shelterColor, shelterNormal, roadScan, concreteScan, buildingScans] = await Promise.all([
    crossingLoad,
    land.survey ? new GLTFLoader().loadAsync('./assets/choir-procession.glb') : null,
    loadTownMaterials(new URL('../mercy-moving/assets/town-materials-v2.png',import.meta.url).href),
    fetch('./infinite-roads.json').then(r => {
      if (!r.ok) throw Error('Street meshes unavailable');
      return r.json();
    }),
    furnishing,
    new T.TextureLoader().loadAsync('../../parts/haven/forest-ground.jpg'),
    new T.TextureLoader().loadAsync('../../parts/haven/planks.jpg'),
    birch,
    new GLTFLoader().loadAsync('../../parts/haven/mossy-rocks.glb'),
    new T.TextureLoader().loadAsync('../../parts/haven/rock-face.jpg'),
    new GLTFLoader().loadAsync('../../parts/lite/g3-fire-hydrant-lite.glb'),
    new GLTFLoader().loadAsync('../../parts/lite/g3-semi-truck-lite.glb'),
    new GLTFLoader().loadAsync('../../parts/lite/g3-1990s-station-wagon-lite.glb'),
    loadReferenceFinishes(),
    loadVerges(birch),
    new GLTFLoader().loadAsync('./assets/municipal-water-tower.glb'),
    textureLoader.loadAsync('../../parts/haven/cartagena/ph-weathered-planks-color.jpg'),
    textureLoader.loadAsync('../../parts/haven/cartagena/ph-weathered-planks-normal.jpg'),
    roadAsphalt(),brushedConcrete(),facadeScans(),
  ]);
  towerModel.traverse(mesh=>{
    if (mesh.isMesh) { share(mesh.geometry); share(mesh.material); }
  });
  turf.colorSpace = T.SRGBColorSpace;
  turf.wrapS = turf.wrapT = T.RepeatWrapping;
  turf.repeat.set(BLOCK/2.65,BLOCK/2.65);
  plankTexture.colorSpace=T.SRGBColorSpace;
  plankTexture.wrapS=plankTexture.wrapT=T.RepeatWrapping;
  const shelterWood=share(material('#9d927e',.94,{map:share(plankTexture)}));
  shelterWood.userData.tileSize=[2.1,1.05];
  shelterColor.colorSpace=T.SRGBColorSpace;
  for (const texture of [shelterColor,shelterNormal]) {
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=4;
    share(texture);
  }
  const sawnTimber=share(material('#fff2df',.89,{map:shelterColor,normalMap:shelterNormal,normalScale:new T.Vector2(.65,.65)}));
  const palette = townPalette(atlas,buildingScans,concreteScan);
  const ruinedPalette = agedInteriorPalette(palette);
  function protect(value) {
    if (value?.isMaterial) {
      share(value);
      if (value.map) share(value.map);
    } else if (value && typeof value === 'object') Object.values(value).forEach(protect);
  }
  protect(palette);
  protect(atlas);
  const houseExterior=crossing?houseFinishes(mistMaterial,buildingScans):null;
  protect(houseExterior);
  let hotel, hotelFurnish, colonia, colonialStreet, colonialPack, loadingHotel, loadingColonia;
  let preparedInn, loadingHeartland;
  function warmInn() {
    if (!land.innCell) return Promise.resolve();
    loadingHeartland ??= warmHeartland().then(async lib=>{
      await new Promise(resolve=>{
        if (window.requestIdleCallback) window.requestIdleCallback(resolve,{timeout:750});
        else setTimeout(resolve,0);
      });
      const inn=buildInn(lib,land.describe(...land.innCell));
      inn.update(.016,{...inn.arrival},survival.state.time);
      await renderer.compileAsync(inn.root,camera,scene);
      preparedInn=inn;
    }).catch(error=>{
      loadingHeartland=undefined;
      console.error(error);
    });
    return loadingHeartland;
  }
  function warmHotel() {
    loadingHotel ??= Promise.all([hotelFinishes(),loadHotelFurnishings()]).then(([mats,models])=>{
      hotel = mats;
      hotelFurnish = models;
    }).catch(error=>{loadingHotel=undefined; console.error(error);});
    return loadingHotel;
  }
  function warmColonia() {
    loadingColonia ??= colonialFinishes(palette).then(pack=>{
      colonialPack = pack;
      colonia = pack.colonia;
      colonialStreet = pack.street;
      protect(colonia);
      protect(colonialStreet);
    }).catch(error=>{loadingColonia=undefined; console.error(error);});
    return loadingColonia;
  }
  cutTexture.colorSpace = T.SRGBColorSpace;
  cutTexture.wrapS = cutTexture.wrapT = T.RepeatWrapping;
  share(cutTexture);
  const landscape = landRenderer(turf,tree,rocks);
  const lawn = share(material('#b1aa88',.97,{map:turf}));
  const yard = share(new T.PlaneGeometry(BLOCK,BLOCK).rotateX(-Math.PI/2));
  const asphalt=share(material('#c1bcaf',.98,{...roadScan,normalScale:new T.Vector2(.73,.73)}));
  const dryRoadColor=asphalt.color.clone(), wetRoadColor=new T.Color('#909592');
  let wetRoad=0;
  const sidewalk=material('#b9b4a7',.98,concreteScan);
  sidewalk.userData.tileSize=[2.5,2.5];
  share(sidewalk);
  const streetMaterials = {road:asphalt,shoulder:atlas.stone,sidewalk,marking:share(material('#bdb391'))};
  const roadMeshes = Object.entries(streets).map(([name, batch]) => {
    const pos = new Float32Array(raw(batch.p)), uv = new Float32Array(pos.length/3*2);
    const uvScale=name==='road'?.31:name==='sidewalk'?.4:1/3.3;
    for (let i=0;i<pos.length/3;i++) {
      uv[2*i] = pos[3*i]*uvScale;
      uv[2*i+1] = pos[3*i+1]*uvScale;
    }
    const geometry = share(new T.BufferGeometry());
    geometry.setAttribute('position',new T.BufferAttribute(pos,3));
    geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(raw(batch.n)),3));
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    geometry.setIndex(new T.BufferAttribute(new Uint32Array(raw(batch.i)),1));
    geometry.rotateX(-Math.PI/2);
    const mesh = new T.Mesh(geometry,streetMaterials[name] ?? asphalt);
    mesh.position.y = name==='marking' ? .039 : .006;
    mesh.name = name;
    return mesh;
  });
  const skyLayer = land.flat ? null : overcastSky(scene,seed);
  const sound = land.flat ? null : survivalSound(seed);
  scene.background = new T.Color('#5e6766');
  scene.fog = new T.FogExp2(scene.background,profiles.still.fog);
  const sky = new T.HemisphereLight('#c3cfce','#69645a',1.36);
  const daylight = new T.DirectionalLight('#d5d6c6',1.10);
  daylight.position.set(-32,60,-23);
  const interiorLamp = new T.PointLight('#e1c69e',0,8);
  const innFill=new T.HemisphereLight('#fff0d8','#c0abb0',0);
  const warmInterior = new T.Color('#e1c69e');
  const beam = new T.SpotLight('#eee8d2',0,28,.33,.64,1.3);
  // Visibility changes the light count in Three's material program cache.
  // Keep the player lights registered and switch their intensity through uniforms.
  let torch=false;
  scene.add(beam,beam.target);
  const poolInterior = new T.Color('#8ad9e0');
  const duplexLamp=new T.PointLight('#edc394',0,4.8,2);
  scene.add(sky,daylight,interiorLamp,duplexLamp,innFill);
  const looseObjects=duplexObjects(seed,scene,furnish,()=>{
    sound?.glass();
    say('Bottle shattered.');
  });
  const camera = new T.PerspectiveCamera(69,1,.075,land.flat?180:245);
  camera.layers.enable(millraceBounceLayer);
  camera.rotation.order = 'YXZ';
  const renderer = new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.localClippingEnabled=Boolean(crossing);
  // The fog walk's look is canonical: tone mapping, fog-dome IBL, height fog, GTAO and grade all come from it.
  const frame = canonicalFrame(renderer,scene,camera,{sun:daylight,fill:sky});
  const visorButton=document.querySelector('#visor-toggle');
  let visor=params.get('visor')==='1';
  function setVisor(enabled) {
    visor=enabled;
    frame.post.setVisor(visor);
    visorButton?.setAttribute('aria-pressed',String(visor));
  }
  setVisor(visor);
  visorButton?.addEventListener('click',()=>setVisor(!visor));
  const view = outskirtsView(renderer,{draw:()=>frame.render(),sized:()=>frame.resize()});
  if (view.software && !land.flat) {
    camera.far=162;
    camera.updateProjectionMatrix();
  }
  const flare = flarePistol(scene,{ground:(x,z)=>{
    const block=land.describe(chunkAt(x),chunkAt(z));
    return block.surveyed?crossing.ground(x,z):land.height(block,x,z);
  }});
  const blockAt=(x,z)=>active.get(chunkKey(chunkAt(x),chunkAt(z)));
  function restoredGround(spot) {
    const {x,z}=spot;
    const block=land.describe(chunkAt(x),chunkAt(z));
    if (block.urban || block.inn || block.surveyed) return spot.y;
    return terrainGrid(block,land).at(x,z);
  }
  let homesteadClock=null;
  const homestead=land.flat?null:createHomestead(scene,seed,{
    ground:(x,z)=>reclamation?.owns(x,z)?crossing.ground(x,z):blockAt(x,z)?.grid.at(x,z),
    settlement:(x,z)=>reclamation?.owns(x,z),
    terrainRevision,restoredGround,
    canBuild(x,z,y,[w,d]) {
      const state=blockAt(x,z);
      if (!state) return 'Too far off.';
      const {data}=state;
      if (data.terrain.surveyed) {
        if (!reclamation?.owns(x,z)) return 'Build in the claimed yard at Millrace works.';
        const radius=Math.hypot(w,d)/2;
        for (const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]]) {
          const xx=x+dx, zz=z+dz;
          if (!inMillraceYard(xx,zz)||crossing.paved(xx,zz)) return 'Keep the structure inside the yard and off the paths.';
          const h=crossing.ground(xx,zz);
          if (Math.abs(h-y)>.4) return 'Too steep or uneven.';
          if (crossing.move(xx,zz,h)===undefined) return 'Something is in the way.';
        }
        return '';
      }
      if (state.inn && state.inn.inside(state.inn.localPoint(x,z,y))) return 'Not indoors.';
      if (onRoad(data.terrain.mask,x-data.ox,z-data.oz,.4)) return 'Not on the road.';
      if (y<WATERLINE+.12) return 'The ground is too wet.';
      const r=Math.hypot(w,d)/2;
      for (const [dx,dz] of [[r,0],[-r,0],[0,r],[0,-r]]) {
        const h=state.grid.at(x+dx,z+dz);
        if (!Number.isFinite(h) || Math.abs(h-y)>.4) return 'Too steep or uneven.';
      }
      for (const entry of state.buildings) {
        const p=localPoint(entry,x,z,y);
        if (Math.abs(p.x)<entry.lot.width/2+r && Math.abs(p.z)<entry.lot.depth/2+r) return 'Too close to the building.';
      }
      if (state.obstacles.some(o=>o.radius?Math.hypot(x-o.x,z-o.z)<o.radius+r:Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r)) return 'Something is in the way.';
      return '';
    },
    ui:{
      say:message=>say(message),
      open:(title,note,items,buttons=[])=>provisionButtons(title,note,buttons,items),
      close:()=>closeProvisions(),
      passTime(hours) {
        const s=survival.state, clock=s.time+hours;
        s.night+=Math.floor(clock/24);
        s.time=clock%24;
      },
      stash(kind) { const ok=stash(journey,kind); if (ok) saveSurvival(); return ok; },
      heal(points) { survival.state.condition=Math.min(100,survival.state.condition+points); },
      collectWater(cups) {
        const s=survival.state, n=Math.min(cups,4-s.water);
        s.water+=n;
        s.thirst=Math.min(100,s.thirst+18);
        say(n?`You drink, then fill ${n} ${n===1?'bottle':'bottles'}.`:'You drink. Your bottles are already full.');
        saveSurvival();
        return Math.max(1,n);
      },
      light(piece) {
        if (fireLit(journey,survival.state) && Math.hypot(piece.x-journey.camp.x,piece.z-journey.camp.z)<1.5) { say('It is already burning.'); return false; }
        if (!buildFire(journey,survival.state,{x:piece.x,y:piece.y,z:piece.z})) { say('You need a bundle of kindling. Craft one from scrap wood.'); return false; }
        sound?.cue('fire');
        say('The pit catches. Stay close: the night is cold.');
        saveSurvival();
        return true;
      },
      sleep(piece,covered) {
        const camp=journey.camp;
        if (!fireLit(journey,survival.state) || Math.hypot(camp.x-piece.x,camp.z-piece.z)>4.6) return say('Not without a fire burning beside you.');
        restAtCamp(journey,survival.state,{sleep:true});
        if (!covered) survival.state.damp=Math.min(100,survival.state.damp+(countyWeather(seed,survival.state.time,survival.state.night).rain>.24?30:6));
        checkpoint={x:piece.x+.7,y:piece.y,z:piece.z,floor:player.floor};
        say(`You wake at ${String(Math.floor(survival.state.time)).padStart(2,'0')}:00.${covered?'':' The dew soaked through. Build a lean-to.'}`);
        saveSurvival(true);
      },
    },
  });
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  document.body.prepend(canvas);
  function resize() {
    view.resize(innerWidth,innerHeight);
    camera.aspect = innerWidth/innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize',resize);
  resize();

  const neutralSky = new T.Color('#6e7169');
  const green = new T.Color('#5e6766');
  const industrial = new T.Color('#626d62');
  const echoSky = new T.Color('#5e5352');
  const weather = {still:green,hurry:industrial,service:industrial,echo:echoSky};
  const deepSky = new T.Color('#484052');
  const fieldsSky = new T.Color('#6c7778');
  const exposedSky = new T.Color('#7b7d78');
  const skyTarget = new T.Color();
  const lightColors = Object.fromEntries(Object.entries(profiles).map(([key,value])=>[key,new T.Color(value.light)]));
  const post = share(new T.CylinderGeometry(.035,.054,2.7,8));
  const metal = share(material('#555d50',.65));
  const plate = share(new T.BoxGeometry(.45,.72,.11));
  const active = new Map(), history = new Map(), revisions = new Map(), relayTargets = new Map(), silhouettes = new Map();
  const plan = utilityPlan(land);
  const storageKey = `greywater-utilities:1:${seed}`;
  let utilityStorage, utilitySave;
  try {
    utilityStorage = window===window.top ? sessionStorage : localStorage;
    utilitySave = JSON.parse(utilityStorage.getItem(storageKey)??localStorage.getItem(`${storageKey}:camp`));
  } catch {}
  const utilities = plan ? createUtilities(plan,utilitySave??{breakers:{main:false,tie:false,west:false},river:{broken:true}}) : null;
  const survivalKey=`greywater-survival:1:${seed}`;
  let saved;
  try { saved=JSON.parse(utilityStorage?.getItem(survivalKey)??'null'); } catch {}
  if (!saved) {
    try { saved=JSON.parse(localStorage.getItem(`${survivalKey}:camp`)??'null'); } catch {}
  }
  const survival=survivalState(saved);
  const journey=restoreJourney(saved);
  const startAtCrossing=Boolean(crossing && params.get('start')!=='town' &&
    !journey.marks.cache && !journey.marks.rest && !journey.marks.siltbankAlly);
  if (startAtCrossing && !saved) survival.state.time=13.5;
  // Every walker starts with a signal pistol and three cartridges. More turn up in glove boxes and marine stores.
  if (!land.flat && !journey.marks.flareKit) {
    journey.pack.push('flareGun','flare','flare','flare');
    journey.marks.flareKit=true;
  }
  const drawFire=land.flat?null:campModel(scene,landscape.rocks);
  const drawRain=land.flat?null:rainCurtain(scene,seed);
  const drawAsh=land.flat?null:ashDrift(scene,seed);
  const staticX=land.washout?.x+12, staticZ=-16;
  const senseStatic=land.flat?null:blackStatic(scene,{
    x:staticX,z:staticZ,y:land.height(land.describe(chunkAt(staticX),chunkAt(staticZ)),staticX,staticZ),
  },seed);
  const guest={key:Boolean(saved?.key),slept:Boolean(saved?.slept),discovered:Boolean(saved?.discovered)};
  const updateHud=outskirtsHud(land.flat,crossing);
  const wreck=new T.Group();
  const wreckBounds=new T.Box3().setFromObject(wreckModel);
  const wreckCenter=wreckBounds.getCenter(new T.Vector3());
  wreckModel.position.set(-wreckCenter.x,-wreckBounds.min.y,-wreckCenter.z);
  wreck.add(wreckModel);
  wreck.traverse(mesh=>{
    if (!mesh.isMesh) return;
    share(mesh.geometry);
    for (const mat of [mesh.material].flat()) share(mat);
  });
  const wagon=new T.Group();
  const wagonBounds=new T.Box3().setFromObject(wagonModel), wagonCenter=wagonBounds.getCenter(new T.Vector3());
  wagonModel.position.set(-wagonCenter.x,-wagonBounds.min.y,-wagonCenter.z);
  wagon.add(wagonModel);
  wagon.visible=false;
  scene.add(wagon);
  let car=saved?.car && ['x','y','z'].every(key=>Number.isFinite(saved.car[key])) ? parkedCar(saved.car,saved.car) : null;
  let checkpoint=saved?.checkpoint && ['x','y','z'].every(key=>Number.isFinite(saved.checkpoint[key])) ? saved.checkpoint : null;
  if (!land.flat && saved?.terrainRevision!==terrainRevision) {
    if (checkpoint) checkpoint.y=restoredGround(checkpoint);
    if (journey.camp) journey.camp.y=restoredGround(journey.camp);
  }
  let lastUtilitySave = '';
  let lastSurvivalSave = '';
  function saveSurvival(durable=false) {
    if (land.flat) return;
    const value=JSON.stringify({...survival.state,...guest,terrainRevision,claimed:[...survival.claimed],car:carSave(car),checkpoint,journey,towers:[...discoveredTowers.values()]});
    if (durable===true) {
      try { localStorage.setItem(`${survivalKey}:camp`,value); } catch {}
    }
    if (value===lastSurvivalSave) return;
    try { utilityStorage?.setItem(survivalKey,value); lastSurvivalSave=value; } catch {}
  }
  window.addEventListener('pagehide',saveSurvival);
  function saveUtilities() {
    if (!utilities) return;
    const value=JSON.stringify(utilities.snapshot());
    if (value===lastUtilitySave) return;
    try {
      utilityStorage?.setItem(storageKey,value);
      lastUtilitySave = value;
    } catch {}
  }
  window.addEventListener('pagehide',saveUtilities);
  const hydrant = new T.Group();
  hydrantModel.position.y=-new T.Box3().setFromObject(hydrantModel).min.y;
  hydrant.add(hydrantModel);
  hydrant.traverse(mesh=>{
    if (!mesh.isMesh) return;
    share(mesh.geometry);
    for (const mat of [mesh.material].flat()) share(mat);
  });
  let nextUtilitySave = 0;
  const discoveredTowers = new Map((Array.isArray(saved?.towers)?saved.towers:[])
    .filter(tower=>tower && typeof tower.id==='string' && typeof tower.name==='string' &&
      ['x','y','z','cx','cz'].every(key=>Number.isFinite(tower[key])))
    .map(tower=>[tower.id,tower]));
  const initial = land.describe(0,0);
  const player = {x:-11,z:4.2,y:initial.base,floor:'Street'};
  const resumeCheckpoint=!land.flat && (journey.marks.rest || journey.marks.siltbankAlly==='ruth' || journey.marks.millraceStage) && checkpoint;
  if (resumeCheckpoint) Object.assign(player,checkpoint);
  const provisionPanel=document.querySelector('#provisions');
  const conversation=document.querySelector('#conversation');
  const navigationPanel=document.querySelector('#navigation');
  const travel = {road:0,inside:0,vertical:0,distance:0};
  const visitedPlaces = new Set(), recentSteps = new Map(), plans = new Map();
  let riding, current, horizon, statusTime = 0, nextPreview = 0, previewPending=false, deepWaterUntil = 0, firstFrame=false;
  let lastCameraInput=performance.now(), lastPreviewYaw, lastPreviewPitch;
  let influence = [0,0,0], profile = 'still';

  function planned(cx,cz) {
    const key = chunkKey(cx,cz);
    const override = relayTargets.get(key)?.type;
    const revision = revisions.get(key);
    const visited = history.get(key);
    if (visited) return visited.data;
    const visiblePlan=silhouettes.get(key);
    if (visiblePlan) return visiblePlan.data;
    const mood = revision?.profile ?? profile, number = revision?.number ?? 0, bias = revision?.influence ?? influence;
    const stamp = `${mood}/${number}/${bias}/${override ?? ''}`;
    const cached = plans.get(key);
    if (cached?.stamp===stamp) return cached.data;
    const terrain = land.describe(cx,cz);
    const depth = blockDepth(cx,cz);
    const layout = terrain.urban ? planDistrict(seed,cx,cz,mood,number,depth,bias,override,terrain.town,!land.flat) : {
      cx,cz,ox:terrain.ox,oz:terrain.oz,depth,profile:'still',revision:number,
      code:hash(seed,cx,cz,431),lots:[],paths:[],
    };
    const data = {...layout,terrain};
    plans.set(key,{stamp,data});
    return data;
  }

  const marketLot=planned(0,0).lots.find(lot=>lot.civic==='market');
  const marketEntrance=marketLot?{x:marketLot.x,z:marketLot.z-marketLot.side*(marketLot.depth/2+.5)}:{x:17.8,z:-8};
  const route={market:marketEntrance,washout:floodSurveyPoint(land.washout)};
  const streetStart={x:marketEntrance.x-1.1,y:initial.base,z:marketEntrance.z+4};
  const opening=startAtCrossing?crossing.spawn:streetStart;
  if (!land.flat && !resumeCheckpoint) Object.assign(player,opening);

  function ready(data) {
    if (data.terrain.inn && !preparedInn) {
      warmInn();
      return false;
    }
    if (data.destination==='inn' || data.destination==='pool') {
      if (!hotel) { warmHotel(); return false; }
    }
    if (data.colonia && !colonia) { warmColonia(); return false; }
    return true;
  }

  function groundPatch(root,rect,y,mat) {
    const w = rect.x1-rect.x0, d = rect.z1-rect.z0;
    const mesh = new T.Mesh(metricUV(new T.PlaneGeometry(w,d),mat).rotateX(-Math.PI/2),mat);
    mesh.position.set((rect.x0+rect.x1)/2,y,(rect.z0+rect.z1)/2);
    root.add(mesh);
  }

  function districtVisibility(id,detailed) {
    const state=active.get(id);
    if (state) state.root.visible=detailed;
    const silhouette=silhouettes.get(id);
    if (silhouette) silhouette.root.visible=!detailed;
    const skirt=horizon?.userData.skirts.get(id);
    if (skirt) skirt.visible=!detailed;
  }

  function addSilhouette(cx,cz,revised) {
    const id=chunkKey(cx,cz), desc=land.describe(cx,cz);
    if (silhouettes.has(id) || !desc.urban && !desc.inn) return;
    const data=revised??active.get(id)?.data??planned(cx,cz);
    const root=districtSilhouettes(data);
    silhouettes.set(id,{data,root});
    scene.add(root);
    districtVisibility(id,active.get(id)?.root.visible??false);
  }

  function updateSilhouettes(cx,cz) {
    for (const [id,{data,root}] of silhouettes) {
      if (Math.max(Math.abs(data.cx-cx),Math.abs(data.cz-cz))<=2) continue;
      disposeDistrict(root);
      silhouettes.delete(id);
    }
    for (let dz=-2;dz<=2;dz++) for (let dx=-2;dx<=2;dx++) addSilhouette(cx+dx,cz+dz);
  }

  function createDistrict(data) {
    if (!ready(data)) return;
    const {cx,cz,ox,oz,terrain} = data;
    const key = chunkKey(cx,cz), remembered = history.get(key);
    const random = rng(data.code), root = new T.Group();
    if (terrain.surveyed) {
      if (!terrain.waterCells.length) {
        for (let row=0;row<8;row++) for (let col=0;col<8;col++) {
          if (crossing.ground(ox-28+col*8,oz-28+row*8)<WATERLINE) terrain.waterCells.push(row*8+col);
        }
      }
      const state={data,root,base:terrain.base,grid:{at:crossing.ground},buildings:[],obstacles:[],
        groundCuts:[],paved:[],field:{access:[]},supplies:[],doors:new Set(),lifts:new Map(),settings:{relay:0,observed:false}};
      active.set(key,state);
      return state;
    }
    const grid = terrainGrid(terrain,land), base = terrain.base;
    const paved = [];
    if (terrain.mask) for (const template of roadMeshes) {
      if (data.colonia && template.name==='marking') continue;
      const mat = data.colonia && template.name==='road' ? colonialStreet : template.material;
      const mesh = land.flat ? template.clone() : landscape.street(template,land,terrain,mat);
      if (land.flat) {
        mesh.material = mat;
        mesh.position.x = ox;
        mesh.position.z = oz;
      }
      root.add(mesh);
      if (template.name!=='marking') paved.push(mesh);

    }
    for (const path of data.paths) {
      const {x1,z1,x2,z2,width} = path;
      const pathMat = data.colonia?colonialStreet:sidewalk;
      if (!land.flat) {
        root.add(landscape.walkway(grid,land,terrain,path,pathMat));
        continue;
      }
      const geometry = metricUV(new T.BoxGeometry(Math.abs(x2-x1)+(x1===x2?width:.25),.055,
        Math.abs(z2-z1)+(z1===z2?width:.25)),pathMat);
      const walk = new T.Mesh(geometry,pathMat);
      walk.position.set((x1+x2)/2,base+.006,(z1+z2)/2);
      root.add(walk);
    }

    const groundCuts = [];
    const buildings = data.lots.flatMap(lot=>
      lot.civic==='duplex' || !land.flat && lot.kind==='duplex' && !lot.colonia && !lot.tower && !lot.infill
        ? duplexUnits(lot) : [lot]).map(lot=>{
      const mats = lot.colonia ? colonia : lot.unit || lot.civic==='market' ? ruinedPalette : palette;
      let building, lift;
      if (lot.fireScar) building = buildBurntLot(lot,ruinedPalette);
      else if (['park','school','waterTower'].includes(lot.civic)) building = buildCivic(lot,mats,furnish,towerModel);
      else if (lot.civic==='kennel') building=buildKennel(lot,mats,journey);
      else if (lot.unit) building = buildDuplex(lot,mats,furnish,referenceFinishes);
      else if (lot.landmark==='inn') building = buildHotel(lot,hotel,hotelFurnish);
      else if (relaySettings.includes(lot.landmark)) building = buildDistrictKit(lot,mats,furnish,hotel,hotelFurnish);
      else if (lot.floors>1 || lot.landmark==='audit') {
        building = buildStack(lot,mats,furnish,{
          referenceFinishes,
          basement:lot.landmark==='audit' ? (kit,y,rect)=>addBasement(kit,lot,mats,y,rect) : undefined,
        });
        if (lot.tower) {
          lift = addLift(lot,building.liftDecks,building,mats,remembered?.lifts.get(lot.id));
          building.finish();
        }
      } else building = buildBuilding(lot,mats,furnish,{sideWindows:true,referenceFinishes,
        houseExterior:lot.kind==='cottage'&&!lot.colonia?houseExterior:null});
      if (lot.colonia && lot.floors>1) addColonialFacade(lot,building,colonialPack);
      building.root.position.set(lot.x,base,lot.z);
      building.root.rotation.y = lot.side<0 ? Math.PI : 0;
      building.doorOpen = remembered?.doors.has(lot.id) ?? false;
      for (const hole of building.groundCuts ?? []) {
        const xa = lot.x+hole.x0*lot.side, xb = lot.x+hole.x1*lot.side;
        const za = lot.z+hole.z0*lot.side, zb = lot.z+hole.z1*lot.side;
        groundCuts.push({x0:Math.min(xa,xb),x1:Math.max(xa,xb),z0:Math.min(za,zb),z1:Math.max(za,zb)});
      }
      root.add(building.root);
      const site = building.tower;
      const tower = site ? {...site,x:lot.x+site.x*lot.side,z:lot.z+site.z*lot.side,y:base,cx,cz,town:terrain.town?.id} : undefined;
      return {lot,building,lift,base,tower};
    });
    if (!land.flat) root.add(landscape.terrain(grid,groundCuts));
    else if (groundCuts.length) {
      const bounds = {x0:ox-BLOCK/2,x1:ox+BLOCK/2,z0:oz-BLOCK/2,z1:oz+BLOCK/2};
      const pieces = groundCuts.reduce((rects,hole)=>rects.flatMap(rect=>cutSlab(rect,hole)),[bounds]);
      for (const rect of pieces) groundPatch(root,rect,-.043,lawn);
    } else {
      const ground = new T.Mesh(yard,lawn);
      ground.position.set(ox,-.043,oz);
      root.add(ground);
    }

    const obstacles = [];
    const field=wastelandSite(data,land,grid,root,survival.claimed,wreck,obstacles,buildings,shelterWood,sawnTimber);
    const inn=terrain.inn?preparedInn:undefined;
    if (inn) {
      root.add(inn.root);
      car??=parkedCar({x:inn.origin.x+5.15,y:base+.018,z:inn.origin.z+23.00});
    }
    const service = utilityView(data,land,grid,root,utilities,obstacles,hydrant,paved,shelterWood);
    const feedId=utilities && cx===0 && cz===1 ? 'annex-bus' :
      (service?.serviceTown ?? utilities?.plan.towns.find(town=>
        Math.abs(town.cx-cx)+Math.abs(town.cz-cz)<=1))?.id;
    const lamp=feedId?material('#d2ac69',.56,{emissive:'#b1712e',emissiveIntensity:1.2}):undefined;
    const rooms=terrain.urban&&utilities?palette.warm.clone():undefined;
    if (rooms) for (const {building,lot} of buildings) {
      if (!feedId && !lot.unit && !building.interiorPlan?.ordinary) continue;
      building.root.traverse(mesh=>{
        if (mesh.isMesh && mesh.material===palette.warm) mesh.material=rooms;
      });
    }
    let relay, marker;
    if (terrain.urban) {
      const streetDetail = new T.Group();
      streetDetail.position.y = base;
      root.add(streetDetail);
      const ground = (x,z) => (onRoad(terrain.mask,x-ox,z-oz) ? land.grade(terrain,x,z) : grid.at(x,z))-base;
      root.updateMatrixWorld(true);
      const ray = new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,30);
      const road = (x,z) => {
        ray.ray.origin.set(x,base+12,z);
        const hit=ray.intersectObjects(paved,false)[0];
        return hit ? hit.point.y-base : undefined;
      };
      dressVerges(data,streetDetail,random,obstacles,ground,road,lamp,service?.hardware);
      dressMailboxes(data,streetDetail,obstacles,ground,road);
      const pole = new T.Mesh(post,metal);
      relay = {x:ox+5.15,z:oz+5.8,y:base};
      pole.position.set(relay.x,1.35,relay.z);
      obstacles.push({...relay,radius:.38});
      const box = new T.Mesh(plate,metal);
      box.position.copy(pole.position).setY(1.3);
      const board = sign(`RELAY ${cx} / ${cz}`,1.48,.42,'#35433c',{double:true,font:'bold 69px Arial'});
      board.position.copy(pole.position).setY(2.33);
      streetDetail.add(pole,box,board);
      const duplex=data.lots.find(lot=>lot.civic==='duplex');
      if (duplex) {
        const x=duplex.x+1.57, z=duplex.z-duplex.side*(duplex.depth/2+1.65);
        const y=ground(x,z);
        const stake=new T.Mesh(post,metal);
        stake.position.set(x,y+.75,z);
        stake.scale.y=.55;
        const marker=sign('MILLWORKERS’ DUPLEX',1.88,.48,'#68533d',{
          double:true,ink:'#e8cf9e',subtitle:duplex.address,font:'bold 56px Arial',
        });
        marker.name='Millworkers’ Duplex roadside sign';
        marker.position.set(x,y+1.35,z);
        streetDetail.add(stake,marker);
        obstacles.push({x,z,radius:.12});
      }
    } else if (!terrain.inn) {
      landscape.bridges(root,land,grid,terrain,obstacles);
      damagedCrossing(root,land,grid,terrain,obstacles);
      erodedCut(root,land,grid,terrain.cutting,landscape.cutRock,cutTexture,obstacles);
      marker = landscape.wild(root,terrain,grid,random,obstacles);
    }
    const state = {
      data,root,buildings,obstacles,groundCuts,relay,marker,grid,base,paved,service,lamp,rooms,field,supplies:field.sites,inn,feedId,
      doors:remembered?.doors ?? new Set(),lifts:remembered?.lifts ?? new Map(),
      settings:remembered?.settings ?? {relay:0,observed:false},
    };
    if (!terrain.inn) homestead?.dress(state,{
      roadAt:(state,x,z)=>!failedRoad(data.terrain.washout,x,z) && onRoad(data.terrain.mask,x-data.ox,z-data.oz),
      surfaceAt:(state,x,z)=>land.grade(data.terrain,x,z) ?? grid.at(x,z),
    });
    if (active.has(key)) disposeDistrict(active.get(key).root);
    scene.add(root);
    active.set(key,state);
    districtVisibility(key,true);
    return state;
  }

  function buildInn(lib,terrain) {
    return makeHeartland(lib,terrain,{
      say,changed:saveSurvival,
      fill(){
        survival.state.water=4;
        survival.state.thirst=100;
        saveSurvival();
        say('Cold, clear water. Bottles refilled.');
      },
      eat(){
        survival.state.hunger=100;
        survival.state.food=Math.min(4,survival.state.food+1);
        saveSurvival();
        say('A hot breakfast. You wrap another portion for the road.');
      },
      warm(){
        survival.state.warmth=Math.min(100,survival.state.warmth+24);
        say('You sit awhile under the lobby lights.');
      },
      sleep(){
        sleepAtInn(survival.state);
        guest.slept=true;
        saveSurvival();
        say('Morning. The hallway smells like coffee. You feel rested.');
      },
    },guest);
  }

  function unloadDistrict(id,state) {
    state.inn?.root.removeFromParent();
    disposeDistrict(state.root);
    active.delete(id);
    districtVisibility(id,false);
  }

  function stream(now) {
    const cx = chunkAt(player.x), cz = chunkAt(player.z), key = chunkKey(cx,cz);
    for (const [id,state] of active) {
      if (Math.abs(state.data.cx-cx)<=1 && Math.abs(state.data.cz-cz)<=1) continue;
      unloadDistrict(id,state);
    }
    if (!active.has(key) && !createDistrict(planned(cx,cz))) return false;
    if (key!==current) {
      current = key;
      for (const [id,{data}] of plans) {
        if (id===key || Math.abs(data.cx-cx)>1 || Math.abs(data.cz-cz)>1) plans.delete(id);
      }
      const {data,doors,lifts,settings,inn} = active.get(key);
      history.set(key,{data,doors,lifts,settings});
      const type = data.terrain.urban ? destinations[data.destination] ?? profiles[data.profile] : landTypes[data.terrain.type];
      const name=data.lots.some(lot=>lot.name==='Relay Annex')?'Relay Annex':data.terrain.town?.name ?? type.name;
      districtLabel.textContent = inn && guest.discovered ? 'Heartland Inn Express' : name;
      document.body.toggleAttribute('data-siltbank',Boolean(data.terrain.surveyed));
      if (inn && guest.discovered) {
        settings.heartland=true;
        checkpoint=inn.arrival;
      }
      if (!land.flat) {
        if (horizon) disposeDistrict(horizon);
        horizon = landscape.horizon(land,cx,cz);
        for (const [id,skirt] of horizon.userData.skirts) skirt.visible=!active.get(id)?.root.visible;
        scene.add(horizon);
        updateSilhouettes(cx,cz);
      }
    }
    if (firstFrame && !previewPending && now>=nextPreview && !document.hidden && !document.body.hasAttribute('data-overlay')) {
      previewPending=true;
      const preview=()=>{
        previewPending=false;
        if (key!==current || document.body.hasAttribute('data-overlay')) return;
        try {
          previewDistrict(cx,cz,performance.now());
        } catch (error) {
          nextPreview=Infinity;
          console.warn('Could not prepare the next district in the background.',error);
        }
      };
      if (window.requestIdleCallback) window.requestIdleCallback(preview,{timeout:600});
      else setTimeout(preview,0);
    }
    return true;
  }

  function previewDistrict(cx,cz,now) {
    nextPreview=now+280;
    const offsets = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
    const {yaw}=controls.input;
    const direction=car?.seated?Math.sign(car.speed):0;
    const x=car?.seated?-Math.sin(yaw)*direction:controls.input.x;
    const z=car?.seated?-Math.cos(yaw)*direction:controls.input.z;
    const inMotion=Math.hypot(x,z)>.01 || now-lastCameraInput<3200;
    const nearEastWest=player.x-cx*BLOCK, nearNorthSouth=player.z-cz*BLOCK;
    const priority = ([dx,dz]) => -(dx*Math.sin(yaw)+dz*Math.cos(yaw))+1.5*(dx*x+dz*z)-
      (Math.abs(dx)+Math.abs(dz))*.55;
    offsets.sort((a,b)=>priority(b)-priority(a));
    if (land.innCell && Math.max(Math.abs(cx-land.innCell[0]),Math.abs(cz-land.innCell[1]))<=2) warmInn();
    for (const [dx,dz] of offsets) {
      if (active.has(chunkKey(cx+dx,cz+dz))) continue;
      if (!land.flat && dx && dz && Math.hypot(cx*BLOCK+dx*BLOCK-player.x,cz*BLOCK+dz*BLOCK-player.z)>80) continue;
      if (inMotion && ((dx && dx*nearEastWest<18) || (dz && dz*nearNorthSouth<18))) continue;
      if (createDistrict(planned(cx+dx,cz+dz))) {
        nextPreview=performance.now()+420;
        return;
      }
    }
  }

  function walkTo(x,z) {
    if (car && !car.seated && Math.abs(car.y-player.y)<.55 && Math.hypot(x-car.x,z-car.z)<.89) return;
    const cx = chunkAt(x), cz = chunkAt(z), key = chunkKey(cx,cz);
    let state = active.get(key);
    if (!state || key!==current) {
      const forced = relayTargets.get(key)?.type;
      const revised = revisions.get(key)?.number;
      if (!state || (!history.has(key) && ((forced && state.data.destination!==forced) || (revised && state.data.revision!==revised)))) {
        // Seam crossings can arrive before the frame budget builds the preview.
        // Remove out-of-range scenery before constructing the block being entered.
        const data = planned(cx,cz);
        if (!ready(data)) return;
        for (const [id,entry] of active) {
          if (Math.abs(entry.data.cx-cx)<=1 && Math.abs(entry.data.cz-cz)<=1) continue;
          unloadDistrict(id,entry);
        }
        state = createDistrict(data);
      }
    }
    if (!state) return;
    const y = player.y, {base,grid,data} = state;
    if (procession?.blocks?.(x,y,z,player)) return;
    if (data.terrain.surveyed) {
      if (siltbankStory?.blocks(x,y,z,player) || reclamation?.blocks(x,y,z) || homestead?.blocks(x,z,y)) return;
      const foot=crossing.move(x,z,y);
      if (foot!==undefined) Object.assign(player,{x,y:foot,z});
      else if (grid.at(x,z)<WATERLINE+.16) deepWaterUntil=performance.now()+1300;
      return;
    }
    const natural = grid.at(x,z);
    const road = (!state.inn || z-data.oz>=17.6) && onRoad(data.terrain.mask,x-data.ox,z-data.oz);
    const damaged = failedRoad(data.terrain.washout,x,z);
    const detour = hasDetour(data.terrain.washout,x,z);
    const deck = detour ? land.throughGrade(x) : road && !damaged ? land.grade(data.terrain,x,z) : undefined;
    if (state.obstacles.some(obstacle=>{
      const surface = obstacle.deck ? land.throughGrade(x) : obstacle.bridge ? land.grade(data.terrain,x,z) :
        obstacle.y ?? (data.terrain.urban ? base : natural);
      if (obstacle.cut) {
        const toe = land.throughGrade(x);
        if (y<toe-.6 || y>toe+obstacle.height+.2) return false;
      } else if (Math.abs(y-surface)>.37) return false;
      return obstacle.radius ? Math.hypot(x-obstacle.x,z-obstacle.z)<obstacle.radius :
        Math.abs(x-obstacle.x)<obstacle.w/2 && Math.abs(z-obstacle.z)<obstacle.d/2;
    })) return;
    if (homestead?.blocks(x,z,y)) return;
    const spaces = [];
    for (const entry of state.buildings) {
      const {building,lot,lift} = entry;
      const p = localPoint(entry,x,z,y);
      const near = Math.abs(p.x)<lot.width/2+.32 && p.z>-lot.depth/2-.32 &&
        p.z<lot.depth/2+(lift?2.5:.32);
      if (!near && !(p.y<-.2 && building.lowerRooms)) continue;
      if (Math.abs(p.y)<.21 && building.blocked(p.x,p.z) || lift?.blocked(p)) return;
      if (building.solids) {
        spaces.push({...p,solids:building.solids,floors:building.floors});
        if (lift) spaces.push({...p,solids:[],floors:lift.support(p)});
      }
    }
    const surfaces = [];
    const cut = state.groundCuts.some(rect=>contains(rect,x,z));
    if (!cut && WATERLINE-natural<=WADE_DEPTH) surfaces.push(natural-base);
    if (!cut && deck!==undefined) surfaces.push(deck-base);
    if (state.inn) {
      const p=state.inn.localPoint(x,z,y);
      if (state.inn.onApron(p)) surfaces.push(.018);
      surfaces.push(...state.inn.floors(p));
      spaces.push({...p,solids:state.inn.solids(p),floors:[]});
    }
    const foot = resolveFoot(x,z,y-base,spaces,surfaces);
    if (foot!==undefined) Object.assign(player,{x,y:foot+base,z});
    else if (!cut && WATERLINE-natural>WADE_DEPTH && deck===undefined && y<WATERLINE+.16) {
      deepWaterUntil = performance.now()+1300;
    }
  }

  function move(dx,dz) {
    if (riding) return;
    const inn=active.get(current)?.inn;
    if (inn?.cab.moving && inn.aboard(inn.localPoint(player.x,player.z,player.y))) return;
    const steps = Math.max(1,Math.ceil(Math.hypot(dx,dz)/.07));
    let road = 0, indoorDistance = 0, climb = 0, moved = 0;
    for (let i=0;i<steps;i++) {
      const {x,y,z} = player;
      if (dx) walkTo(x+dx/steps,z);
      if (dz) walkTo(player.x,z+dz/steps);
      const distance = Math.hypot(player.x-x,player.z-z);
      if (!distance) continue;
      const state = active.get(chunkKey(chunkAt(player.x),chunkAt(player.z)));
      const inside = locationIn(state);
      if (inside || state.data.terrain.surveyed && crossing.inside(player)) indoorDistance += distance;
      else if (state.data.terrain.surveyed) road+=crossing.paved(player.x,player.z)?distance:0;
      else if (!failedRoad(state.data.terrain.washout,player.x,player.z) &&
        onRoad(state.data.terrain.mask,player.x-state.data.ox,player.z-state.data.oz) &&
        Math.abs(player.y-land.grade(state.data.terrain,player.x,player.z))<.25) road += distance;
      climb += Math.abs(player.y-y);
      moved += distance;
    }
    travel.distance += moved;
    return {road,inside:indoorDistance,climb,moved};
  }

  const carRay=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,45);
  function carSurface(x,z,checkObstacles=true) {
    const state=active.get(chunkKey(chunkAt(x),chunkAt(z)));
    if (!state) return;
    const {data,inn}=state;
    if (data.terrain.surveyed) return crossing.drive(x,z);
    if (checkObstacles && state.obstacles.some(obstacle=>obstacle.radius
      ? Math.hypot(x-obstacle.x,z-obstacle.z)<obstacle.radius+.21
      : Math.abs(x-obstacle.x)<obstacle.w/2+.19 && Math.abs(z-obstacle.z)<obstacle.d/2+.19)) return;
    if (inn) {
      const p=inn.localPoint(x,z,state.base);
      if (inn.inside(p)) return;
      if (inn.onApron(p)) return state.base+.018;
    }
    if (failedRoad(data.terrain.washout,x,z) || !onRoad(data.terrain.mask,x-data.ox,z-data.oz,-.32)) return;
    const axis=Math.min(Math.abs(x-data.ox),Math.abs(z-data.oz));
    if (axis>5.03) return;
    carRay.ray.origin.set(x,state.base+14,z);
    return carRay.intersectObjects(state.paved,false)[0]?.point.y;
  }
  function drive(dt,throttle,steer) {
    if (!car?.seated) return;
    const fueled=car.fuel>0;
    const moved=advanceCar(car,dt,throttle,steer,carSurface);
    player.x=car.x;player.y=car.y;player.z=car.z;
    if (moved) controls.setLook(car.yaw,controls.input.pitch);
    sound?.wagon(true,car.fuel>0,car.speed,throttle);
    if (fueled && car.fuel<=0) {
      sound?.wagonCue('stall');
      say('The engine coughs and dies.');
    }
  }
  const reverseKeys=new Set();
  function useCar() {
    sound?.start();
    if (!car.seated) {
      car.seated=true;
      reverseKeys.clear();
      Object.assign(player,{x:car.x,y:car.y,z:car.z});
      controls.clear();
      controls.setLook(car.yaw);
      sound?.wagonCue('door');
      if (car.fuel>0) sound?.wagonCue('start');
      say(car.fuel>0?'The key is in the ignition.':'The tank is dry.');
    } else {
      const yaw=car.yaw;
      const options=[1,-1].map(side=>({x:car.x+side*1.74*Math.cos(yaw),z:car.z-side*1.74*Math.sin(yaw)}));
      const exit=options.find(p=>Number.isFinite(carSurface(p.x,p.z)));
      if (!exit) {
        say('There is no room to step out here.');
        return;
      }
      car.seated=false;
      car.speed=0;
      reverseKeys.clear();
      sound?.wagon(false,false);
      sound?.wagonCue('door');
      Object.assign(player,{...exit,y:carSurface(exit.x,exit.z,false)});
    }
    saveSurvival();
  }

  function animalGround(x,z) {
    const block=active.get(chunkKey(chunkAt(x),chunkAt(z)));
    if (!block) return undefined;
    const {data,grid}=block;
    if (data.terrain.surveyed && crossing) return crossing.outdoorFloor(x,z)+.022;
    const kennel=block.buildings.find(entry=>entry.lot.civic==='kennel' &&
      Math.abs(x-entry.lot.x)<entry.lot.width/2 && Math.abs(z-entry.lot.z)<entry.lot.depth/2);
    if (kennel) return kennel.base;
    return onRoad(data.terrain.mask,x-data.ox,z-data.oz)&&!failedRoad(data.terrain.washout,x,z)
      ? land.grade(data.terrain,x,z) : grid.at(x,z);
  }

  function clearAnimalPath(x,z) {
    const block=active.get(chunkKey(chunkAt(x),chunkAt(z)));
    const ground=animalGround(x,z);
    if ((ground??-100)<WATERLINE) return false;
    if (block.data.terrain.surveyed) return crossing.move(x,z,ground)!==undefined &&
      !siltbankStory?.blocks(x,ground,z) && !reclamation?.blocks(x,ground,z);
    return !block.buildings.some(({lot})=>lot.civic!=='park' &&
      Math.abs(lot.x-x)<lot.width/2+.20 && Math.abs(lot.z-z)<lot.depth/2+.20) &&
      !block.obstacles.some(({x:px,z:pz,radius,w,d})=>radius?Math.hypot(px-x,pz-z)<radius+.09:
        Math.abs(px-x)<w/2+.09&&Math.abs(pz-z)<d/2+.09);
  }

  const dogs=land.flat?null:createDogEncounter(scene,journey,{
    surface:animalGround,clear:clearAnimalPath,say,save:saveSurvival,
    bark:(source,listener,event,obstructed)=>sound.bark(source,listener,controls.input.yaw,event,obstructed),
  });
  const wildDogs=crossing?createWildDogs(scene,wildDogSites,journey.marks,{
    surface:animalGround,clear:clearAnimalPath,say,save:saveSurvival,flare:()=>flare.position,
    bark:(source,listener,event)=>sound.bark(source,listener,controls.input.yaw,event),
  }):null;
  const procession=crossing?bridgeProcession(scene,crossing,journey.marks,saveSurvival,wardrobe,sound.processionStep,view.software):null;
  const crows=land.flat?null:crowsOverhead(scene,seed,(source,listener,yaw)=>sound.crow(source,listener,yaw));
  if (crows && !crossing) void crows.prepare();
  const siltbankStory=crossing?createSiltbankStory(scene,crossing,journey.marks,{
    open:provisionButtons,close:closeProvisions,speak:openConversation,endTalk:closeConversation,save:saveSurvival,say,furnish,
    leaveWater() {
      if (survival.state.water<1) {
        say('You need a filled bottle.');
        return false;
      }
      survival.state.water--;
      return true;
    },
    help() {
      if (journey.pack.includes('rod')) return say('You already have Morgan’s steel bar.');
      if (!stash(journey,'rod')) return say('Make room in your pack for the steel bar.');
      if (!journey.slots[0]) assignSlot(journey,'rod',0);
      saveSurvival();
      say('Morgan gives you a wrapped steel bar. Equip it from the pack or belt.');
    },
    reward(spot) {
      checkpoint={...spot,x:spot.x+1.16,floor:'Street'};
      survival.state.warmth=Math.min(100,survival.state.warmth+22);
      saveSurvival(true);
    },
    rest(spot) {
      const state=survival.state, clock=state.time+1.5;
      state.time=clock%24;
      state.night+=Math.floor(clock/24);
      state.warmth=Math.min(100,state.warmth+24);
      state.energy=Math.min(100,state.energy+20);
      state.damp=Math.max(0,state.damp-25);
      state.hunger=Math.max(0,state.hunger-5);
      state.thirst=Math.max(0,state.thirst-6);
      checkpoint={...spot,x:spot.x+1.16,floor:'Street'};
      say('You rest at the lookout and mark it as your checkpoint.');
      saveSurvival(true);
    },
    lureDogs() {
      if (!spend(journey,'dogFood')) {
        if (survival.state.food<=0) return say('You need food to distract the dogs.');
        survival.state.food--;
      }
      wildDogs.lure(siltbankStory.sites.lure,performance.now()/1000);
      say('Food lands by the fence. Move while the dogs are distracted.');
      saveSurvival();
    },
  }):null;
  const reclamation=crossing?createReclamation(scene,crossing,journey.marks,survival.state,{
    open:provisionButtons,close:closeProvisions,save:saveSurvival,say,sound,homestead,furnish,
    powerHome:siltbankStory.powerHome,
    claim:()=>{checkpoint={x:player.x,y:player.y,z:player.z,floor:player.floor};},
  }):null;
  const heldWeapon=new T.Group();
  const heldRadio=radioModel({display:true});
  camera.add(heldWeapon);
  scene.add(camera);
  let shownWeapon, swingTime=-Infinity;
  const weaponGrip={bat:.255,rod:.171,plank:.275};
  function swing() {
    const weapon=provisions[journey.equipped]?.weapon;
    const now=performance.now()/1000;
    if (!weapon||car?.seated||!map.panel.hidden||!provisionPanel.hidden||!conversation.hidden||!receiverPanel.hidden||now-swingTime<.54) return;
    swingTime=now;
    sound?.weapon(journey.equipped,'swing');
    const {yaw,pitch}=controls.input;
    const hit=dogs?.strike(player,yaw,pitch,weapon,now) || wildDogs?.strike(player,yaw,pitch,weapon,now);
    if (hit) sound?.hit(hit,player,yaw,journey.equipped);
  }
  function updateWeapon(now) {
    if (shownWeapon!==journey.equipped) {
      heldWeapon.clear();
      shownWeapon=journey.equipped;
      if (shownWeapon==='radio') heldWeapon.add(heldRadio.root);
      else if (shownWeapon) {
        const model=provisionModel(shownWeapon);
        model.position.z=weaponGrip[shownWeapon]??0;
        heldWeapon.add(model);
      }
    }
    heldWeapon.visible=Boolean(shownWeapon)&&!car?.seated;
    if (!heldWeapon.visible) return;
    if (shownWeapon==='radio') {
      const using=!receiverPanel.hidden;
      heldWeapon.position.set(using?0:.32,using?-.136:-.34,using?-.45:-.62);
      heldWeapon.rotation.set(-.16,-.14,-.11);
      heldRadio.set(journey.radio.frequency,journey.radio.antenna);
      return;
    }
    const swing=Math.sin(Math.PI*Math.min(1,(now/1000-swingTime)/.45));
    heldWeapon.position.set(.37-swing*.69,-.43+swing*.17,-.76-swing*.17);
    heldWeapon.rotation.set(-1.84-swing*.59,-.28-swing*1.03,-.21+swing*.87);
  }

  function pumpReady() {
    return !utilities.isBroken('river') && utilities.plan.towns.every(town=>utilities.crossFeedOpen(town.id));
  }
  function towerReady(tower) {
    const town=tower.town??land.describe(tower.cx,tower.cz).town?.id;
    return Boolean(town && utilities?.reserveFlow() && utilities.service(town).low>=.2);
  }
  function yardObjective() {
    const marks=journey.marks;
    if (!marks.baseFourHeard || utilities.reserveFlow()) return null;
    if (!marks.yardSupplies) return {x:dogYard.x-1.6,z:dogYard.z+.93,label:'Check the relay yard',detail:'Look for the crew’s service kit at the reserve pump.'};
    const find=(kind,id)=>utilities.plan.fixtures.find(fixture=>fixture.kind===kind&&fixture.id===id);
    const feeds=utilities.plan.towns.map(town=>find('crossover',town.id));
    if (utilities.isBroken('river')) {
      const open=feeds.find(feed=>utilities.crossFeedOpen(feed.id));
      return open?{...open,label:'Isolate the broken crossing main',detail:'Both cross-feeds must be shut before the pipe can be patched.'}:
        {...find('break','river'),label:'Patch the isolated main',detail:'Use a repair kit on the damaged pipe at the crossing.'};
    }
    const closed=feeds.find(feed=>!utilities.crossFeedOpen(feed.id));
    if (closed) return {...closed,label:'Connect the reserve pump feed',detail:'Open the closed cross-feed. The intact main needs both feeds connected.'};
    return {x:dogYard.x-1.6,z:dogYard.z+.93,label:'Prime the reserve pump',detail:'Use the manual priming lever at the reserve pump.'};
  }

  function locationIn(state) {
    return state?.buildings.find(entry=>{
      const {lot,building,lift} = entry;
      if (building.exposed) return false;
      const p = localPoint(entry,player.x,player.z,player.y);
      if (p.y<-1 && building.lowerRooms && p.x<building.rect.x0) return true;
      return Math.abs(p.x)<lot.width/2 && p.z>=-lot.depth/2 &&
        p.z<lot.depth/2 || (lift && p.z>=lift.fore && lift.contains(p));
    });
  }

  function say(message) {
    status.textContent = message;
    statusTime = performance.now()+4800;
  }

  function atRelay(state) {
    return state.relay && Math.abs(player.y-state.relay.y)<.24 && Math.hypot(player.x-state.relay.x,player.z-state.relay.z)<1.65;
  }

  function resolveProvision(site,choice,quiet=false) {
    if (survival.claimed.has(site.id)) return false;
    const kind=site.kind, item=provisions[kind];
    if (choice==='store' && !stash(journey,kind)) {
      say('Your pack is full.');
      return false;
    }
    if (choice==='eat') consume(survival.state,kind);
    survival.claimed.add(site.id);
    if (site.item) site.item.visible=false;
    if (site.id.startsWith('0,0:provision:') && kind==='wood') journey.marks.cache=true;
    if (kind==='fuel' && choice==='store') journey.marks.fuel=true;
    if (quiet) return true;
    if (item.weapon) sound?.weapon(kind,'handle');
    else sound?.cue(choice==='eat'?'eat':'stash');
    say(choice==='eat'?(item.bad?'It tastes wrong. You feel sick.':item.name):`Packed ${item.name.toLowerCase()}.`);
    saveSurvival();
    return true;
  }

  let restoreLook=false;
  const receiverPanel=document.querySelector('#receiver');
  const receiverDial=document.querySelector('#radio-dial');
  const receiverAntenna=document.querySelector('#radio-antenna');
  const receiverOutput=document.querySelector('#radio-frequency');
  const receiverMeter=document.querySelector('#radio-strength');
  const receiverText=document.querySelector('#radio-transcript');
  function syncOverlay() {
    const inspecting=!provisionPanel.hidden || !conversation.hidden || !receiverPanel.hidden;
    document.body.toggleAttribute('data-receiver',!receiverPanel.hidden);
    document.body.toggleAttribute('data-dialogue',!conversation.hidden);
    canvas.inert=inspecting;
    navigationPanel.inert=inspecting;
    document.body.toggleAttribute('data-overlay',!map.panel.hidden || inspecting);
  }
  let conversationActor;
  function openConversation(actor,name,line,replies) {
    if (conversation.hidden) restoreLook=document.pointerLockElement===canvas;
    if (document.pointerLockElement===canvas) document.exitPointerLock();
    controls.clear();
    if (conversationActor!==actor) conversationActor?.finishLine?.();
    conversationActor=actor;
    actor.beginLine?.();
    const dx=player.x-actor.at.x, dz=player.z-actor.at.z;
    const yaw=Math.atan2(dx,dz);
    const pitch=Math.atan2(actor.at.y+1.53-player.y-1.68,Math.hypot(dx,dz));
    actor.root.rotation.y=yaw;
    controls.setLook(yaw,pitch);
    camera.position.set(player.x,player.y+1.68,player.z);
    camera.rotation.set(pitch,yaw,0);
    frame.render();
    document.querySelector('#conversation-speaker').textContent=name;
    document.querySelector('#conversation-line').textContent=line;
    const options=document.querySelector('#conversation-replies');
    options.replaceChildren(...replies.map(([label,action],i)=>{
      const option=document.createElement('button');
      option.type='button';
      const number=document.createElement('kbd');
      number.textContent=i+1;
      number.setAttribute('aria-hidden','true');
      option.append(number,label);
      option.addEventListener('click',action);
      return option;
    }));
    conversation.hidden=false;
    syncOverlay();
    options.firstElementChild.focus({preventScroll:true});
  }
  function closeConversation(event) {
    conversationActor?.finishLine?.();
    conversationActor=null;
    conversation.hidden=true;
    closeProvisions(event);
  }
  function closeProvisions(event) {
    provisionPanel.hidden=true;
    receiverPanel.hidden=true;
    sound?.radio(0,false);
    syncOverlay();
    controls.clear();
    canvas.focus({preventScroll:true});
    if (restoreLook && event?.type==='click') void controls.lock();
    restoreLook=false;
  }
  function provisionButtons(title,note,buttons,items=[]) {
    receiverPanel.hidden=true;
    sound?.radio(0,false);
    if (provisionPanel.hidden) restoreLook=document.pointerLockElement===canvas;
    if (restoreLook && document.pointerLockElement===canvas) document.exitPointerLock();
    controls.clear();
    document.querySelector('#provision-title').textContent=title;
    document.querySelector('#provision-note').textContent=note;
    function makeButton([label,action,disabled=false]) {
      const button=document.createElement('button');
      button.type='button';
      button.textContent=label;
      button.disabled=disabled;
      button.addEventListener('click',action);
      return button;
    }
    const list=document.querySelector('#provision-items');
    list.replaceChildren();
    for (const {label,note,actions,kind} of items) {
      const row=document.createElement('li');
      const heading=document.createElement('h3');
      heading.textContent=label;
      const detail=document.createElement('p');
      detail.textContent=note;
      const controls=document.createElement('div');
      controls.className='loot-actions';
      for (const [name,action,disabled] of actions) {
        const button=makeButton([name,action,disabled]);
        button.setAttribute('aria-label',`${name} ${label}`);
        controls.append(button);
      }
      if (kind) {
        const select=document.createElement('select');
        select.setAttribute('aria-label',`Quick slot for ${label}`);
        const assigned=journey.slots.indexOf(kind);
        select.add(new Option('No quick slot',''));
        for (let i=0;i<10;i++) {
          const name=journey.slots[i] && journey.slots[i]!==kind?` · ${provisions[journey.slots[i]].name}`:'';
          select.add(new Option(`Slot ${(i+1)%10}${name}`,i));
        }
        select.value=assigned>=0?String(assigned):'';
        select.addEventListener('change',()=>{
          if (select.value==='') journey.slots[assigned]=null;
          else assignSlot(journey,kind,Number(select.value));
          saveSurvival();
          openPack();
          [...document.querySelectorAll('#provision-items select')].find(item=>item.getAttribute('aria-label')===select.getAttribute('aria-label'))?.focus();
        });
        controls.append(select);
      }
      row.append(heading,detail,controls);
      list.append(row);
    }
    list.hidden=!items.length;
    const actions=document.querySelector('#provision-actions');
    actions.replaceChildren(...[...buttons,['Close',closeProvisions]].map(makeButton));
    provisionPanel.hidden=false;
    syncOverlay();
    actions.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  function inspectCamp() {
    const lit=fireLit(journey,survival.state);
    function finish(message,event) {
      checkpoint={x:player.x,y:player.y,z:player.z};
      if (utilities) {
        try { localStorage.setItem(`${storageKey}:camp`,JSON.stringify(utilities.snapshot())); } catch {}
      }
      saveSurvival(true);
      closeProvisions(event);
      say(message);
    }
    function rest(sleep,event) {
      if (!restAtCamp(journey,survival.state,{sleep})) return;
      sound?.cue('fire');
      finish(sleep?'You wake by cold ashes. Camp saved.':'You rest by the fire. Camp saved.',event);
    }
    provisionButtons('Campfire',lit?`Rest for 2 hours or sleep for ${campSleepHours}. The fire will burn out while you sleep.`:
      'The fire is out. Use C with dry wood to relight it.',[
      ['Save',event=>finish('Camp saved.',event)],
      ['Rest & Save',event=>rest(false,event),!lit],
      ['Sleep & Save',event=>rest(true,event),!lit],
    ]);
  }
  function inspectSupplyCache(group) {
    const available=group.sites.filter(site=>!survival.claimed.has(site.id));
    const items=available.map(site=>{
      const item=provisions[site.kind];
      const choose=choice=>()=>{if(resolveProvision(site,choice)) inspectSupplyCache(group);};
      return {label:item.name,note:item.note,actions:[
        ['Take',choose('store'),cargoCount(journey)>=packLimit],
        ...(item.food||item.water?[[item.food?'Eat':'Drink',choose('eat')]]:[]),
      ]};
    });
    function takeAll() {
      const fits=available.slice(0,packLimit-cargoCount(journey));
      const packed=fits.filter(site=>resolveProvision(site,'store',true));
      const count=packed.length;
      if (count) {
        const weapon=packed.find(site=>provisions[site.kind].weapon);
        if (weapon) sound?.weapon(weapon.kind,'handle');
        else sound?.cue('stash');
        say(count===available.length?'Everything packed.':`Packed ${count}. The rest is still here.`);
        saveSurvival();
      }
      inspectSupplyCache(group);
    }
    provisionButtons(group.title,available.length?`${group.note} · Pack ${cargoCount(journey)}/12`:'Nothing else here.',
      [['Take all',takeAll,available.length===0 || cargoCount(journey)>=packLimit]],items);
  }
  function openPack() {
    const items=[...new Set(journey.pack)].map(kind=>{
      const item=provisions[kind];
      const amount=journey.pack.filter(id=>id===kind).length;
      return {kind,label:item.name,note:amount>1?`${amount} carried. ${item.note}`:item.note,actions:[
        ...(item.food||item.water?[[item.food?'Eat':'Drink',()=>{
          if (spend(journey,kind)) {
            consume(survival.state,kind);
            sound?.cue('eat');
            saveSurvival();
            if (item.bad) say('You feel sick.');
          }
          openPack();
        }]]:[]),
        ...(item.weapon||kind==='radio'?[[journey.equipped===kind?'Stow':'Equip',event=>{
          selectGear(journey.equipped===kind?null:kind);
          closeProvisions(event);
        }]]:[]),
        ...(kind==='radio'?[]:[['Discard',()=>{
          spend(journey,kind);
          saveSurvival();
          openPack();
        }]]),
      ]};
    });
    provisionButtons('Backpack',`${cargoCount(journey)}/12 spaces used · Scroll or press 1–0 to switch assigned items`,[],items);
  }
  const initialCall='Any station, this is County Base Four. I’m at the elementary school across the river. The road is gone. Get water moving between the towers. If you have a receiver, get to the school.';
  const schoolCall='If you made it to the school, I left this on repeat. I’m following the old service road north. Keep the radio on. Base Four out.';
  let radioLock=null, dialDrag=null, messageFinished=false, radioFrame=0;
  function alignRadioControls() {
    const place=(control,part,y)=>{
      const point=part.localToWorld(new T.Vector3(0,y,0)).project(camera);
      control.style.left=`${(point.x+1)*50}%`;
      control.style.top=`${(1-point.y)*50}%`;
    };
    camera.updateMatrixWorld(true);
    place(receiverAntenna,heldRadio.antenna,journey.radio.antenna?.27:.048);
    place(receiverDial,heldRadio.dial,.014);
  }
  function tuneRadio() {
    const radio=journey.radio;
    const strength=radioSignal(player,radio,school);
    const local=Boolean(journey.marks.baseFourHeard && Math.hypot(player.x-school.x,player.z-school.z)<12);
    const frequency=`${radio.frequency.toFixed(2)} MHz`;
    const antennaAction=radio.antenna?'Retract antenna':'Extend antenna';
    receiverAntenna.setAttribute('aria-label',antennaAction);
    receiverAntenna.firstElementChild.textContent=antennaAction;
    receiverDial.setAttribute('aria-valuenow',radio.frequency);
    receiverDial.setAttribute('aria-valuetext',frequency);
    receiverPanel.dataset.tip=radio.antenna?'dial':'antenna';
    if (strength>=.28) delete receiverPanel.dataset.tip;
    receiverOutput.textContent=frequency;
    receiverMeter.value=strength;
    updateWeapon(performance.now());
    alignRadioControls();
    if (!radioFrame) radioFrame=requestAnimationFrame(()=>{
      radioFrame=0;
      if (!receiverPanel.hidden) frame.render();
    });
    sound?.radio(strength,true);
    if (strength<.28) {
      radioLock=null;
      messageFinished=false;
      receiverText.textContent='Static.';
      return;
    }
    const station=local?'recorded':'dispatch';
    receiverText.textContent=local?schoolCall:initialCall;
    if (station!==radioLock) {
      messageFinished=false;
      sound?.broadcast(station,()=>{
        if (receiverPanel.hidden || radioLock!==station) return;
        messageFinished=true;
        receiverPanel.dataset.tip='antenna';
      });
    }
    if (messageFinished) receiverPanel.dataset.tip='antenna';
    radioLock=station;
    if (!journey.marks.baseFourHeard || (local&&!journey.marks.schoolSignal)) {
      journey.marks.baseFourHeard=true;
      if (local) journey.marks.schoolSignal=true;
      saveSurvival();
    }
  }
  function useRadio() {
    sound?.start();
    restoreLook=document.pointerLockElement===canvas;
    if (restoreLook) document.exitPointerLock();
    controls.clear();
    radioLock=null;
    messageFinished=false;
    receiverPanel.hidden=false;
    syncOverlay();
    tuneRadio();
    (journey.radio.antenna?receiverDial:receiverAntenna).focus({preventScroll:true});
  }
  function setFrequency(value) {
    const next=Math.max(144,Math.min(148,Math.round(value*20)/20));
    if (journey.radio.frequency===next) return;
    journey.radio.frequency=next;
    tuneRadio();
    saveSurvival();
  }
  receiverAntenna.addEventListener('click',()=>{
    journey.radio.antenna=!journey.radio.antenna;
    tuneRadio();
    saveSurvival();
  });
  document.querySelector('#radio-close').addEventListener('click',closeProvisions);
  window.addEventListener('resize',()=>{if (!receiverPanel.hidden) tuneRadio();});
  receiverDial.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    dialDrag={id:event.pointerId,x:event.clientX,y:event.clientY,frequency:journey.radio.frequency};
    receiverDial.setPointerCapture(event.pointerId);
  });
  receiverDial.addEventListener('pointermove',event=>{
    if (dialDrag?.id!==event.pointerId) return;
    const frequency=dialDrag.frequency+((event.clientX-dialDrag.x)-(event.clientY-dialDrag.y))*.0125;
    if (Math.round(frequency*20)!==Math.round(journey.radio.frequency*20)) setFrequency(frequency);
  });
  receiverDial.addEventListener('lostpointercapture',()=>{dialDrag=null;});
  receiverDial.addEventListener('wheel',event=>{
    event.preventDefault();
    setFrequency(journey.radio.frequency-Math.sign(event.deltaY)*.05);
  },{passive:false});
  receiverDial.addEventListener('keydown',event=>{
    const value=journey.radio.frequency;
    const keys={ArrowLeft:value-.05,ArrowDown:value-.05,ArrowUp:value+.05,ArrowRight:value+.05,Home:144,End:148};
    if (!(event.code in keys)) return;
    event.preventDefault();
    event.stopPropagation();
    setFrequency(keys[event.code]);
  });
  function useHeld() {
    if (!map.panel.hidden || !provisionPanel.hidden || !conversation.hidden || !receiverPanel.hidden || car?.seated) return;
    const kind=journey.equipped;
    if (!kind) return;
    if (kind==='radio') useRadio();
    else if (provisions[kind].weapon) swing();
    else if ((provisions[kind].food||provisions[kind].water) && spend(journey,kind)) {
      consume(survival.state,kind);
      sound?.cue('eat');
      say(provisions[kind].bad?'You feel sick.':provisions[kind].name);
      saveSurvival();
    }
  }
  function lightCamp() {
    const state=active.get(current);
    const {x,y,z}=player;
    if (!state || car?.seated || riding || locationIn(state) || state.inn?.onApron(state.inn.localPoint(player.x,player.z,player.y)) ||
      onRoad(state.data.terrain.mask,x-state.data.ox,z-state.data.oz,.2) || y<WATERLINE+.12 ||
      Math.abs(y-state.grid.at(x,z))>.22 || Math.abs(y-state.grid.at(x+.5,z))>.23 || Math.abs(y-state.grid.at(x,z+.5))>.23) {
      say('Find dry ground outside, away from the road.');
      return;
    }
    if (fireLit(journey,survival.state) && Math.hypot(x-journey.camp.x,z-journey.camp.z)<2.7) {
      say('The fire is already lit. Press E to rest.');
      return;
    }
    if (!buildFire(journey,survival.state,{x,y,z})) {
      say('Gather a bundle of dry kindling first.');
      return;
    }
    journey.marks.cache=true;
    sound?.cue('fire');
    say('Fire lit. Press E for camp options.');
    saveSurvival();
  }

  function nearby() {
    if (riding) return {transit:true};
    if (car?.seated || (car && Math.abs(player.y-car.y)<.45 && Math.hypot(player.x-car.x,player.z-car.z)<2.16)) return {car:true};
    const state = active.get(current);
    if (!state) return null;
    const storyUse=state.data.terrain.surveyed && siltbankStory?.nearby(player);
    if (storyUse) return {storyUse};
    const worksUse=state.data.terrain.surveyed && reclamation?.nearby(player);
    if (worksUse) return {storyUse:worksUse};
    const surveyDoor=state.data.terrain.surveyed && crossing.nearby(player);
    if (surveyDoor) return {surveyDoor};
    if (state.inn?.aboard(state.inn.localPoint(player.x,player.z,player.y))) return {innLift:state.inn.cab};
    const kennel=state.buildings.find(entry=>entry.lot.civic==='kennel');
    if (kennel) {
      const p=localPoint(kennel,player.x,player.z,player.y);
      const {radioAt,gateAt}=kennel.building;
      if (Math.abs(p.y)<.5 && p.z>kennel.building.rect.z0+.25) {
        if (!journey.pack.includes('radio') && Math.hypot(p.x-radioAt.x,p.z-radioAt.z)<1.23) return {radio:kennel};
        if (!journey.marks.dogFreed && Math.hypot(p.x-gateAt.x,p.z-gateAt.z)<1.09) return {kennel};
      }
    }
    const home=homestead?.nearby(player,state);
    if (home?.piece) return {home};
    if (journey.camp && Math.abs(player.y-journey.camp.y)<.62 &&
      Math.hypot(player.x-journey.camp.x,player.z-journey.camp.z)<1.68) return {camp:true};
    for (const group of state.field.access) {
      if (Math.abs(player.y-group.y)>.58 || Math.hypot(player.x-group.x,player.z-group.z)>1.25) continue;
      const supply=group.sites.find(site=>!survival.claimed.has(site.id));
      if (supply) return {supply,cache:group};
    }
    if (home?.heap) return {home};
    const pump=state.field.pump;
    if (pump && Math.abs(pump.y-player.y)<.58 && Math.hypot(pump.x-player.x,pump.z-player.z)<1.16) return {pump};
    if (dogs?.nearby(player)) return {dog:true};
    const loose=looseObjects.nearby(camera);
    if (loose) return {object:loose};
    const electrical=looseObjects.electrical(camera);
    if (electrical) return {electrical};
    if (state.inn) {
      const p=state.inn.localPoint(player.x,player.z,player.y);
      const item=state.inn.nearby(p);
      if (item) return {innItem:item};
    }
    if (atRelay(state)) return {relay:true,state};
    const marker = state.marker;
    if (marker && Math.abs(player.y-marker.y)<.75 && Math.hypot(player.x-marker.x,player.z-marker.z)<1.72) {
      return {survey:true,state};
    }
    for (const entry of state.buildings) {
      const p = localPoint(entry,player.x,player.z,player.y);
      const {lift,building,lot,tower} = entry;
      if (!land.flat && building.lowerRooms && Math.abs(p.y-building.lowerRooms.entrance.y)<.38) {
        const puzzle=building.lowerRooms;
        const fixture=puzzle.fixtures.find(item=>Math.hypot(item.x-p.x,item.z-p.z)<.83);
        if (fixture && (fixture.kind==='feed'||!survival.claimed.has(fixture.id))) return {dungeon:fixture,entry};
      }
      if (tower && Math.abs(p.y)<.34 && Math.hypot(player.x-tower.x,player.z-tower.z)<1.64) {
        return {tower};
      }
      const level = lift?.atLevel(p.y);
      if (lift && level>=0 && (lift.contains(p)||lift.landing(p))) return {entry,p,lift:true,level};
      if (Math.abs(p.y)<.25 && building.nearbyDoor(p)) return {entry,p,state};
      if (lot.echo && Math.abs(p.y)<.23 && Math.abs(p.x)<.85 && p.z>lot.depth/2-1.13 && p.z<lot.depth/2) {
        return {entry,p,state,echo:true};
      }
    }
    let closest, distance = 1.43;
    for (const fixture of state.service?.hardware ?? []) {
      const reach = Math.hypot(player.x-fixture.x,player.z-fixture.z);
      if (reach>=distance || Math.abs(player.y-fixture.y)>.48) continue;
      closest = fixture;
      distance = reach;
    }
    if (closest) return {utility:closest};
    const surveyed=state.field.survey;
    if (surveyed && Math.abs(player.y-surveyed.y)<.6 && Math.hypot(player.x-surveyed.x,player.z-surveyed.z)<1.6) return {floodSurvey:true};
    return null;
  }

  function useLift(target,reverse=false) {
    const {entry,p,level} = target;
    const {lift} = entry;
    if (lift.contains(p) && lift.canPass(level)) {
      const next = reverse ? Math.max(0,level-1) : lift.next(level);
      if (next===level) return;
      riding = entry;
      lift.call(next,true);
      say(`Elevator · ${lift.decks[next].label}`);
    } else if (!reverse) lift.call(level);
    active.get(current).lifts.set(entry.lot.id,lift.snapshot());
  }

  function interact() {
    if (!map.panel.hidden || !provisionPanel.hidden || !conversation.hidden || !receiverPanel.hidden || riding) return;
    const target = nearby();
    if (!target) return;
    if (target.storyUse) {target.storyUse.use();return;}
    if (target.surveyDoor) {
      if (!target.surveyDoor.toggle()) say('Step clear of the door.');
      return;
    }
    if (target.home) {
      homestead.use(target.home);
      return;
    }
    if (target.innLift) {
      const cab=target.innLift;
      if (cab.moving) return;
      const go=(floor,event)=>{cab.callFloor(floor);closeProvisions(event);};
      provisionButtons('Elevator',cab.floor===0?'Lobby floor':'Guest floor',[
        ['1 · Lobby',event=>go(0,event)],['2 · Guest rooms',event=>go(1,event)],
        ['Open doors',event=>{cab.openDoors();closeProvisions(event);}],
      ]);
      return;
    }
    if (target.radio) {
      if (!stash(journey,'radio')) return;
      const freeSlot=journey.slots.indexOf(null);
      if (freeSlot>=0) assignSlot(journey,'radio',freeSlot);
      journey.equipped='radio';
      target.radio.building.radio.visible=false;
      sound?.start();
      sound?.radio(0,true);
      setTimeout(()=>{if (receiverPanel.hidden) sound?.radio(0,false);},480);
      say('Field radio recovered. Click to use it.');
      saveSurvival();
      return;
    }
    if (target.kennel) {
      journey.marks.dogHeard=true;
      if (!journey.pack.includes('radio')) {say('The dog is trapped. Grab the field radio from the intake desk.');return;}
      if (!journey.pack.some(kind=>provisions[kind].weapon)) {say('Something is outside. Take the bat from the intake counter before opening the cage.');return;}
      Object.assign(journey.marks,{dogFound:true,dogFreed:true});
      target.kennel.building.doorOpen=true;
      target.kennel.building.sync();
      say('You lift the latch. The dog bolts for the door.');
      sound?.cue('stash');
      saveSurvival();
      return;
    }
    if (target.dog) {
      if (!journey.pack.includes('dogFood')) {
        say('The dog stays back. Look for dog food on the intake counter.');
        return;
      }
      if (dogs.feed(player)) {
        spend(journey,'dogFood');
        say('The dog eats, then falls in beside you.');
        saveSurvival();
      }
      return;
    }
    if (target.pump) {
      if (!journey.marks.yardSupplies) {
        const count=Math.min(8-survival.state.parts,2);
        if (!count) {say('You already have eight repair kits.');return;}
        survival.state.parts+=count;
        journey.marks.yardSupplies=true;
        saveSurvival();
      }
      if (!pumpReady()) {
        say('The hand primer has no intake. Patch the crossing and open both cross-feeds.');
        return;
      }
      if (!utilities.reserveFlow()) {
        if (!utilities.primeReserve()) return;
        journey.marks.reserveFlowing=true;
        saveUtilities();
        say('The reserve line builds pressure. Survey the water towers to travel between them.');
      } else if (cargoCount(journey)>=packLimit) say('Your pack is full.');
      else if (utilities.fillReserveBottle()) {
        stash(journey,'tapWater');
        say('Filled a bottle from the reserve. Treatment unknown.');
        saveUtilities();
      } else say('The reserve has no pressure. Give the tanks time to recover.');
      saveSurvival();
      return;
    }
    if (target.object) {looseObjects.use(camera); return;}
    if (target.electrical) {target.electrical.use(); return;}
    const {entry,p,state} = target;
    if (target.camp) {
      inspectCamp();
    } else if (target.car) {
      useCar();
    } else if (target.innItem) {
      target.innItem.use();
    } else if (target.cache) {
      inspectSupplyCache(target.cache);
    } else if (target.floodSurvey) {
      journey.marks.floodSurvey=true;
      saveSurvival();
      provisionButtons('County road crew', 'The roadbed is gone. Follow the rail to the south footbridge. Keep clear of the silty water below the break. Shut both cross-feed valves before patching the main.',[]);
    } else if (target.dungeon) {
      const fixture=target.dungeon, feed=entry.building.lowerRooms.fixtures[0];
      const town=entry.lot.x<-90?'westbank':'greywater';
      if (!utilities.live(town)) {
        say('The feeder is dead. Restore the town connection first.');
      } else if (fixture.kind==='feed') {
        if (survival.claimed.delete(fixture.id)) say('Basement locker feed opened.');
        else {survival.claimed.add(fixture.id);say('Basement locker feed closed.');}
      } else if (!survival.claimed.has(feed.id)) {
        say('Locker is dead. Close the feeder by the basement stairs.');
      } else {
        const before=survival.state.parts;
        const result=takeSupply(survival,fixture.id,'parts');
        if (result==='taken') {
          survival.state.parts=Math.min(8,survival.state.parts+2);
          say(`Recovered ${survival.state.parts-before} repair ${survival.state.parts-before===1?'kit':'kits'}.`);
        } else if (result==='full') say('You are already carrying eight kits.');
      }
      saveSurvival();
    } else if (target.utility) {
      if (utilities.fuseNeeded(target.utility)) {
        if (!survival.state.parts) {
          say('A repair kit is needed. Search the Relay Annex basement.');
          return;
        }
        if (utilities.replaceFuse(target.utility)) {
          survival.state.parts--;
          saveSurvival();
          saveUtilities();
          say('Fuse replaced. Close the branch breaker to energize the Annex.');
        }
        return;
      }
      if (utilities.patchable(target.utility)) {
        if (!survival.state.parts) {
          say('A repair kit is needed. Search the Relay Annex basement.');
          return;
        }
        survival.state.parts--;
        saveSurvival();
      }
      say(utilities.use(target.utility));
      saveUtilities();
    } else if (target.tower) {
      const {tower} = target;
      discoveredTowers.set(tower.id,tower);
      saveSurvival();
      if (!towerReady(tower)) say(`${tower.name} surveyed. Restore water pressure to unlock travel.`);
      else map.showTowers(tower.id);
    } else if (target.survey) {
      state.settings.observed = true;
      const {type,cx,cz} = state.data.terrain;
      const reading = type==='river' || type==='lake' ? 'Look for a road bridge where the water is deep.' :
        type==='marsh' ? 'The water is shallow near the reeds.' : `Elevation ${Math.round(state.marker.y)} m.`;
      say(`${landTypes[type].name} · ${cx} / ${cz} · ${reading}`);
    } else if (target.relay) {
      const choice = (state.settings.relay+1)%relaySettings.length;
      state.settings.relay = choice;
      say(`Relay set to ${destinations[relaySettings[choice]].relay}. Face along a road and press R.`);
    } else if (target.lift) {
      useLift(target);
    } else if (target.echo) {
      const twin = state.buildings.find(other=>other!==entry && other.lot.echo);
      if (!twin) return;
      player.x = twin.lot.x+p.x*twin.lot.side;
      player.z = twin.lot.z+p.z*twin.lot.side;
      const {yaw,pitch} = controls.input;
      controls.setLook(yaw+Math.PI,pitch);
      say('The house across the street has the same address.');
    } else if (entry.building.interact(p)) {
      if (entry.building.doorOpen) state.doors.add(entry.lot.id);
      else state.doors.delete(entry.lot.id);
    }
  }

  function rebuild() {
    if (!map.panel.hidden || riding) return;
    const state = active.get(current);
    if (!state) return;
    const {cx,cz,terrain,ox,oz} = state.data;
    if (terrain.surveyed) return;
    const atGrade = Math.abs(player.y-land.grade(terrain,player.x,player.z))<=.32 &&
      onRoad(terrain.mask,player.x-ox,player.z-oz);
    const onGround = Math.abs(player.y-state.grid.at(player.x,player.z))<=.32;
    if (!atGrade && !onGround) return;
    const relay = atRelay(state);
    const {yaw} = controls.input, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (relay && Math.max(Math.abs(fx),Math.abs(fz))<Math.cos(Math.PI/6)) {
      say('Relay needs a direction. Face along one of the roads.');
      return;
    }
    const bearing = roadDirection(yaw);
    const [dx,dz] = DIRECTIONS[bearing];
    if (relay && !(state.data.terrain.mask&(1<<bearing))) {
      say('The relay needs a road in that direction.');
      return;
    }
    let foundWilderness = false;
    for (let i=1;i<=2;i++) {
      const x = cx+dx*i, z = cz+dz*i, key = chunkKey(x,z);
      if (history.has(key)) continue;
      if (land.describe(x,z).town) {
        if (relay) say(`Block ${x} / ${z} has a reserved town center.`);
        if (relay) return;
        continue;
      }
      if (!land.developed(x,z)) {
        if (relay) say(`Block ${x} / ${z} is wild terrain. Districts need buildable ground.`);
        if (relay) return;
        foundWilderness = true;
        continue;
      }
      if (relay) {
        const type = relaySettings[state.settings.relay];
        const problem = relayFailure(seed,x,z,type,blockDepth(x,z),!land.flat);
        if (problem) {
          say(`${destinations[type].relay} · ${x} / ${z} · ${problem}.`);
          return;
        }
        relayTargets.set(key,{x,z,type});
        say(`Relay set ${destinations[type].relay} at ${x} / ${z}.`);
      } else {
        revisions.set(key,{number:(revisions.get(key)?.number ?? 0)+1,profile,influence:[...influence]});
        say(`Street survey revised · ${x} / ${z}`);
      }
      const oldSilhouette=silhouettes.get(key);
      if (oldSilhouette) {
        silhouettes.delete(key);
        disposeDistrict(oldSilhouette.root);
      }
      const data=planned(x,z);
      if (active.has(key)) createDistrict(data);
      else ready(data);
      if (oldSilhouette) addSilhouette(x,z,data);
      return;
    }
    say(foundWilderness ? 'No unexplored building sites in the next two blocks.' :
      'Both blocks ahead have already been explored.');
  }

  function updateLifts(district,dt) {
    for (const entry of district.buildings) entry.lift?.update(dt);
    if (riding) {
      player.y = riding.base+riding.lift.height;
      if (!riding.lift.moving) riding = undefined;
    }
  }

  function floorLabel(inside,district) {
    if (riding) return 'Elevator in motion';
    if (district.inn) {
      const p=district.inn.localPoint(player.x,player.z,player.y);
      if (district.inn.inside(p)) return district.inn.floor(p);
    }
    if (!inside) {
      if (district.data.terrain.surveyed && crossing.inside(player)) return 'House · Ground floor';
      if (district.data.terrain.surveyed) return crossing.road(player.x,player.z) &&
        player.y-crossing.ground(player.x,player.z)>.42 ? crossing.expressway : crossing.park;
      if (player.y<WATERLINE-.045) return 'Wading';
      return district.data.terrain.urban ? 'Street' : `Elevation ${Math.round(player.y)} m`;
    }
    const {building,lot,base} = inside;
    const deck = building.decks?.find(({y})=>Math.abs(player.y-base-y)<.035);
    if (deck) return lot.civic==='duplex' ? `${lot.name} · ${deck.label}` : deck.label;
    if (lot.civic==='market') return `${lot.name} · Floor 1`;
    if (lot.landmark==='pool') return 'Pool basin';
    if (building.stairs) return 'Stairs';
    return 'Floor 1';
  }

  const controls = attach(canvas,{onInteract:interact});
  if (startAtCrossing) {
    controls.setLook(-.04,-.062);
    camera.fov=59;
    camera.updateProjectionMatrix();
  }
  else if (!land.flat && !journey.marks.cache) {
    controls.setLook(Math.atan2(player.x-marketEntrance.x,player.z-marketEntrance.z),-.08);
  } else controls.setLook(-Math.PI/2);
  function travelToTower(id) {
    const destination=discoveredTowers.get(id);
    const source=nearby()?.tower;
    if (!destination || !source || destination.id===source.id || !discoveredTowers.has(source.id)) return;
    if (!towerReady(source) || !towerReady(destination)) {say('Both towers need steady pressure.');return;}
    if (!ready(planned(destination.cx,destination.cz))) {
      say('The destination is loading.');
      return;
    }
    Object.assign(player,{x:destination.x,y:destination.y,z:destination.z});
    controls.clear();
    stream(performance.now());
    map.toggle();
    say(`Arrived at ${destination.name}.`);
  }
  const westTown=[...land.towns.values()].find(town=>town.id==='westbank');
  const schoolLot=westTown && planned(westTown.cx,westTown.cz).lots.find(lot=>lot.civic==='school');
  const school=schoolLot && {x:schoolLot.x,z:schoolLot.z-schoolLot.side*schoolLot.depth/2};
  const duplexLot=westTown && planned(westTown.cx,westTown.cz).lots.find(lot=>lot.civic==='duplex');
  const duplex=duplexLot && {town:westTown.name,x:duplexLot.x,z:duplexLot.z-duplexLot.side*duplexLot.depth/2};
  const annexLot=!land.flat && planned(0,1).lots.find(lot=>lot.name==='Relay Annex');
  const annex=annexLot && {x:annexLot.x,z:annexLot.z-annexLot.side*annexLot.depth/2};
  const parking=land.innCell && {x:land.innCell[0]*BLOCK+2.15,z:land.innCell[1]*BLOCK+7};
  const quest=()=>{
    if (land.flat) return [];
    const district=active.get(current);
    const stockroom=locationIn(district)?.lot.civic==='market' && current==='0,0' && district.field.access[0];
    const main=objectives(journey,car,parking,stockroom?{...route,market:stockroom}:route);
    const marks=journey.marks;
    if (siltbankStory && (startAtCrossing || marks.siltbankBriefed || marks.siltbankLedger || marks.siltbankAlly || district?.data.terrain.surveyed)) {
      const tasks=chapterObjective(marks);
      const restore=reclamation?.objective();
      const delivery=siltbankStory.deliveryObjective();
      const remaining=delivery?[delivery,...main]:main;
      if (restore) return [restore,...tasks,...remaining];
      if (tasks.length) return [...tasks,...remaining];
      if (!marks.dogHeard) return [{x:kennelLot.x,z:kennelLot.front,label:'Find Animal Control’s field radio',
        detail:'Follow the west road to Greywater, then head south past Foundry Park. The radio can pick up Base Four.'},...remaining];
    }
    const kennelGoal={x:kennelLot.x,z:kennelLot.front};
    if (marks.dogHeard && !marks.dogFreed) return [{...kennelGoal,label:'Find the trapped dog',
      detail:'Follow the barking to Animal Control. Take the radio and a weapon before opening the cage.'},...main];
    if (marks.dogFreed && !journey.pack.includes('radio')) return [{...kennelGoal,label:'Recover the field radio',
      detail:'Find the portable radio on the intake desk at Animal Control.'},...main];
    if (marks.dogFreed && !marks.baseFourHeard) return [{x:player.x,z:player.z,label:'Search the radio band',
      detail:'Select the field radio, click to use it, extend the antenna and tune for a voice.'},...main];
    const repairs=yardObjective();
    if (repairs) return [repairs,...main];
    if (marks.baseFourHeard && !marks.schoolSignal) return [{...school,label:'Find Base Four at the elementary school',
      detail:'Reach the school across the river and listen again. Survey towers so you can use them while the reserve is flowing.'},...main];
    return marks.rest && !marks.dogHeard ? [...main,{...dogTrigger,label:'Check the south road',detail:'Follow the south road past Foundry Park and listen.'}] : main;
  };
  function hudGoal() {
    const goal=quest()[0];
    if (goal?.id!=='find-ruth' || !startAtCrossing || journey.marks.siltbankStreet) return goal;
    if (crossing.onStreet(player) || Math.hypot(player.x-crossing.connectorTop.x,player.y-crossing.connectorTop.y,player.z-crossing.connectorTop.z)<2) {
      journey.marks.siltbankStreet=true;
      return goal;
    }
    if (Math.hypot(player.x-crossing.connector.x,player.y-crossing.connector.y,player.z-crossing.connector.z)<7) journey.marks.siltbankRamp=true;
    return {...goal,destination:goal,...(journey.marks.siltbankRamp?crossing.connectorTop:crossing.connector)};
  }
  const map = explorationMap(history,player,()=>controls.input.yaw,relayTargets,{discoveredTowers,travelToTower,towerReady,utilities,duplex,annex,crossing,objectives:quest,onToggle:syncOverlay});
  canvas.addEventListener('click',()=>{
    if (!firstFrame) return;
    sound?.start();
    canvas.focus({preventScroll:true});
    if (document.pointerLockElement!==canvas) void controls.lock();
  });
  canvas.addEventListener('pointerdown',event=>{
    if (firstFrame && event.button===0 && document.pointerLockElement===canvas) useHeld();
  });
  document.addEventListener('pointerlockchange',()=>{
    controls.clear();
    reverseKeys.clear();
    controlHint.textContent = document.pointerLockElement===canvas
      ? 'WASD move · Shift sprint · F torch · L flare' : 'Click to look · WASD to move';
  });
  window.addEventListener('keyup',event=>reverseKeys.delete(event.code));
  window.addEventListener('blur',()=>reverseKeys.clear());
  function fireFlare() {
    if (!journey.pack.includes('flareGun')) return say('You have no flare pistol.');
    if (flare.burning) return say('Your last flare is still burning.');
    if (!journey.pack.includes('flare')) return say('Out of flare cartridges.');
    if (!flare.fire(camera.position,camera.getWorldDirection(new T.Vector3()))) return;
    spend(journey,'flare');
    sound?.cue?.('stash');
    say(`Flare away. ${journey.pack.filter(kind=>kind==='flare').length} cartridges left.`);
    saveSurvival();
  }
  function selectGear(kind) {
    if (journey.equipped===(kind??null)) return;
    journey.equipped=kind??null;
    if (provisions[kind]?.weapon) sound?.weapon(kind,'handle');
    saveSurvival();
  }
  let lastScroll=-Infinity;
  canvas.addEventListener('wheel',event=>{
    if (land.flat || !map.panel.hidden || !provisionPanel.hidden || car?.seated || event.deltaY===0) return;
    event.preventDefault();
    if (homestead?.placing) return homestead.rotate(Math.sign(event.deltaY));
    if (event.timeStamp-lastScroll<115) return;
    lastScroll=event.timeStamp;
    const loaded=journey.slots.filter(Boolean);
    if (!loaded.length) return;
    const i=loaded.indexOf(journey.equipped), next=i<0?(event.deltaY>0?0:loaded.length-1):
      (i+Math.sign(event.deltaY)+loaded.length)%loaded.length;
    selectGear(loaded[next]);
  },{passive:false});
  window.addEventListener('keydown',event=>{
    if (!firstFrame) return;
    if (event.repeat) return;
    if (!receiverPanel.hidden) {
      if (event.code==='Escape') closeProvisions(event);
      else if (event.code==='Tab') {
        const parts=[receiverAntenna,receiverDial,document.querySelector('#radio-close')];
        const step=event.shiftKey?-1:1;
        parts[(parts.indexOf(document.activeElement)+step+parts.length)%parts.length].focus();
      } else return;
      event.preventDefault();
      return;
    }
    if (!conversation.hidden) {
      const options=[...conversation.querySelectorAll('button')];
      const focused=options.indexOf(document.activeElement);
      if (event.code==='Escape') closeConversation(event);
      else if (/^Digit[1-9]$/.test(event.code)) options[Number(event.code.at(-1))-1]?.click();
      else if (event.code==='Tab' || event.code==='ArrowDown' || event.code==='ArrowUp') {
        const step=event.shiftKey||event.code==='ArrowUp'?-1:1;
        options[(focused+step+options.length)%options.length].focus();
      } else return;
      event.preventDefault();
      return;
    }
    if (homestead && provisionPanel.hidden && map.panel.hidden && !car?.seated) {
      if (event.code==='Escape' && homestead.cancel()) return;
      if (event.code==='KeyH') return homestead.placing ? homestead.place() : homestead.openMenu();
      if (event.code==='KeyK') return homestead.skillsMenu();
    }
    if (!provisionPanel.hidden) {
      if (event.code==='Escape'||event.code==='KeyI'||event.code==='Tab'&&!event.shiftKey&&!event.target.matches?.('select,input')&&
          document.querySelector('#provision-title').textContent==='Backpack') {
        event.preventDefault();
        closeProvisions();
      }
      return;
    }
    if (car?.seated && (event.code==='KeyZ'||event.code==='ArrowDown') && map.panel.hidden) {
      event.preventDefault();
      reverseKeys.add(event.code);
    }
    if (event.code==='KeyR') rebuild();
    if (event.code==='KeyJ' && map.panel.hidden) setVisor(!visor);
    if (event.code==='KeyX') swing();
    if (event.code==='KeyG' && map.panel.hidden) looseObjects.use(camera,true);
    if (!land.flat && map.panel.hidden) {
      if (event.code==='KeyI'||event.code==='Tab'&&!event.shiftKey) {
        event.preventDefault();
        openPack();
      }
      if (/^Digit[0-9]$/.test(event.code) && !car?.seated) selectGear(journey.slots[(Number(event.code.at(-1))+9)%10]);
      if (event.code==='KeyC') lightCamp();
      if (event.code==='KeyF') torch=!torch;
      if (event.code==='KeyL' && !car?.seated) fireFlare();
      if (event.code==='KeyT') {
        if (car && !car.seated && Math.abs(player.y-car.y)<.55 && Math.hypot(player.x-car.x,player.z-car.z)<2.50) {
          if (car.fuel>=.99) say('The tank is full.');
          else if (!spend(journey,'fuel')) say('You need a fuel can.');
          else {
            car.fuel=Math.min(1,car.fuel+.56);
            journey.marks.refuel=true;
            sound?.cue('stash');
            say('Wagon refueled.');
            saveSurvival();
          }
          return;
        }
        const tap=nearby()?.utility;
        if (tap?.kind==='tap') {
          if (cargoCount(journey)>=packLimit) say('Your pack is full.');
          else if (utilities.fillBottle(tap)) {
            stash(journey,'tapWater');
            say('Filled a bottle. Treatment unknown.');
            saveSurvival();
            saveUtilities();
          } else say('You need a tap with steady pressure.');
        }
      }
      if (event.code==='KeyV') say(drink(survival.state)?'You drink some water.':'No water left.');
      if (event.code==='KeyB') say(eat(survival.state)?'You eat a ration.':'No food left.');
    }
    if (event.code==='KeyQ' && map.panel.hidden && !riding) {
      const target = nearby();
      if (target?.lift) useLift(target,true);
    }
    if (event.code==='KeyM' || event.code==='Escape'&&!map.panel.hidden) map.toggle();
  });
  const startingDistrict=()=>planned(chunkAt(player.x),chunkAt(player.z));
  if (!ready(startingDistrict())) {
    await Promise.all([loadingHeartland,loadingHotel,loadingColonia]);
    if (!ready(startingDistrict())) Object.assign(player,opening);
  }
  let previous = performance.now(), lastStep, nextServiceFrame=0, nextPromptScan=0, nearbyTarget, wasOverlay=false;
  let contextLost=false, recoveringContext=false, failedFrames=0;
  function reportRenderIssue(message,description='') {
    window.dispatchEvent(new CustomEvent('greywater-error',{detail:{message,description}}));
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    contextLost=true;
    controls.clear();
    reportRenderIssue('The browser lost the graphics context. Waiting for it to recover.');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    contextLost=false;
    recoveringContext=true;
    previous=performance.now();
  });
  stream(previous);
  if (crossing) {
    await crows.prepare();
    // Compile distant encounters against the same HDR target as the main view
    // before a bird or a bearer enters the camera frustum for the first time.
    renderer.setRenderTarget(frame.post.target);
    renderer.compile(procession.group,camera,scene);
    renderer.compile(crows.flock,camera,scene);
    renderer.setRenderTarget(null);
  }
  function renderFrame(now) {
    const elapsed = Math.max(0,(now-previous)/1000);
    const dt = Math.max(.001,Math.min(.05,elapsed));
    previous = now;
    const overlay=!map.panel.hidden || !provisionPanel.hidden || !conversation.hidden || !receiverPanel.hidden;
    if (overlay && !recoveringContext) {
      if (!wasOverlay) {
        sound?.update({menu:true,dose:0,fire:0,staticField:0});
        if (car?.seated) sound?.wagon(true,car.fuel>0);
        prompt.textContent='';
      }
      wasOverlay=true;
      return;
    }
    const frameElapsed=wasOverlay?0:elapsed;
    if (wasOverlay) nextPromptScan=0;
    wasOverlay=false;
    utilities?.advance(Math.min(.6,elapsed));
    if (utilities && now>nextUtilitySave) {
      saveUtilities();
      saveSurvival();
      nextUtilitySave=now+3500;
    }
    const input = controls.input, len = Math.hypot(input.x,input.z);
    if (len || car?.seated && Math.abs(car.speed)>.15 || lastPreviewYaw!==input.yaw || lastPreviewPitch!==input.pitch) {
      lastCameraInput=now;
      lastPreviewYaw=input.yaw;
      lastPreviewPitch=input.pitch;
    }
    const here=active.get(current);
    const wading = player.y<WATERLINE-.045 && !locationIn(here);
    const runoff = here?.service?.wetAt(player.x,player.y,player.z) || here?.buildings.some(entry=>{
      const basement=entry.building.lowerRooms;
      if (!basement || land.flat) return false;
      const p=localPoint(entry,player.x,player.z,player.y);
      return basement.wet.some(pool=>
        Math.abs(pool.y-p.y)<.17 && Math.abs(pool.x-p.x)<.83 && Math.abs(pool.z-p.z)<.77);
    });
    const sprinting=input.run && (land.flat || survival.state.energy>12);
    const speed = wading ? 2.1 : runoff ? 3.1 : sprinting ? 8.1 : 4.35;
    const moveTime=Math.min(.11,dt+(elapsed-dt)*.7);
    const sample = len && !car?.seated ? move(input.x*speed*moveTime/len,input.z*speed*moveTime/len) : undefined;
    if (car?.seated) {
      const {forward,steer}=controls.driving;
      const throttle=forward-Number(reverseKeys.size>0);
      drive(dt,throttle,steer);
    }
    if (car) {
      wagon.visible=active.has(chunkKey(chunkAt(car.x),chunkAt(car.z)));
      wagon.position.set(car.x,car.y+.028,car.z);
      wagon.rotation.set(car.pitch,car.yaw+Math.PI,car.roadRoll,'YXZ');
    }
    if (!stream(now)) return;
    const district = active.get(current);
    for (const state of active.values()) {
      if (state.root.visible) state.service?.animate(now/1000);
    }
    if (now>=nextServiceFrame) {
      nextServiceFrame=now+100;
      map.draw();
      for (const [id,state] of active) {
        const dx=Math.max(0,Math.abs(state.data.ox-player.x)-BLOCK/2);
        const dz=Math.max(0,Math.abs(state.data.oz-player.z)-BLOCK/2);
        districtVisibility(id,Math.hypot(dx,dz)<view.detailDistance);
        if (!state.root.visible) continue;
        state.service?.apply(now/1000);
        const powered=state.feedId && utilities?.live(state.feedId);
        if (state.lamp) state.lamp.emissiveIntensity=powered?1.2:.012;
        if (state.rooms) state.rooms.emissiveIntensity=powered?.48:.012;
        for (const {building,lot} of state.buildings) {
          if (building.interiorDetail) {
            building.interiorDetail.visible=Math.hypot(player.x-lot.x,player.z-lot.z)<28+Math.max(lot.width,lot.depth)/2;
          }
        }
      }
    }
    const indoors = locationIn(district);
    const inSurveyHouse=district.data.terrain.surveyed && crossing.inside(player);
    if (district.field.pump) {
      const pump=district.field.pump;
      const working=utilities.reserveFlow();
      pump.lamp.emissiveIntensity=working?1.3:0;
      const pressure=working?utilities.service('westbank').tank:0;
      pump.needle.rotation.z=T.MathUtils.damp(pump.needle.rotation.z,1.14-pressure*2.28,5,dt);
    }
    const inn = district.inn;
    const innPoint=inn?.localPoint(player.x,player.z,player.y);
    const inInn=inn?.inside(innPoint);
    innFill.intensity=T.MathUtils.damp(innFill.intensity,inInn?.93:0,5,dt);
    if (inInn) {
      const x=3.8-innPoint.x, z=5.7-innPoint.z;
      const distance=Math.hypot(x,z,innPoint.y*2);
      const volume=(innPoint.y<2?.78:.20)/(1+(distance/8)**2);
      const pan=(Math.cos(input.yaw)*x-Math.sin(input.yaw)*z)/Math.max(2,distance);
      sound?.innMusic(volume,pan*.75);
    } else sound?.innMusic(0);
    if (inn) {
      inn.update(dt,player,survival.state.time);
      const arrival=inn.arrival;
      if (Math.hypot(player.x-arrival.x,player.z-arrival.z)<12.5 && !guest.discovered) {
        guest.discovered=true;
        district.settings.heartland=true;
        checkpoint=arrival;
        districtLabel.textContent='Heartland Inn Express';
        say('The lights are on.');
        saveSurvival();
      }
    }
    let hazard='', campLit=false;
    const lookoutCover=Boolean(siltbankStory?.sheltered(player));
    const sheltered=lookoutCover || (Math.abs(player.x-campClearing.x)<1.35 && player.z>campClearing.z+.89 && player.z<campClearing.z+2.68);
    const conditions=countyWeather(seed,survival.state.time,survival.state.night);
    const raining=conditions.rain>.24;
    const roofLot=indoors?.lot;
    const cover=roofLot?{x0:roofLot.x-roofLot.width/2,z0:roofLot.z-roofLot.depth/2,x1:roofLot.x+roofLot.width/2,z1:roofLot.z+roofLot.depth/2}:
      sheltered&&!lookoutCover?{x0:campClearing.x-1.42,z0:campClearing.z+.88,x1:campClearing.x+1.42,z1:campClearing.z+2.72}:null;
    drawRain?.(inInn||inSurveyHouse||lookoutCover?0:conditions.rain,player,now/1000,cover);
    drawAsh?.({strength:(1-conditions.rain)**2*(1-conditions.sun*.86),active:!inInn&&!indoors&&!inSurveyHouse&&!sheltered&&!homestead?.sheltered(player),
      player,seconds:now/1000,daylight:daylightAt(survival.state.time),torch});
    if (!land.flat) {
      const washout=land.washout;
      wetRoad=T.MathUtils.damp(wetRoad,conditions.rain,raining?.7:.035,dt);
      asphalt.roughness=.98-wetRoad*.17;
      asphalt.color.copy(dryRoadColor).lerp(wetRoadColor,wetRoad);
      const drainage=!inInn&&!indoors
        ? Math.max(0,1-Math.abs(player.x-washout.x)/24)*Math.max(0,1-Math.abs(player.z-4)/25)
        : 0;
      const onCrossing=hasDetour(washout,player.x,player.z)&&player.y>=land.throughGrade(player.x)-.18;
      const staticField=senseStatic(player,now/1000,Boolean(indoors||inInn));
      const dose=drainage*(onCrossing?.10:wading?1.16:.42)+staticField**2*2.4;
      campLit=fireLit(journey,survival.state);
      const camp=journey.camp;
      const fireRange=campLit?Math.hypot(player.x-camp.x,player.y-camp.y,player.z-camp.z):Infinity;
      drawFire(camp,campLit,now/1000,fireRange<12);
      const blaze=siltbankStory?.fireAudibleAt(player)??0;
      sound.update({indoors:Boolean(inInn || indoors || inSurveyHouse),wet:Boolean(wading || runoff),
        moving:Boolean(sample?.moved),run:sprinting,dose,
        fire:Math.max(0,1-fireRange/8,blaze),blaze,staticField,rain:raining&&!indoors&&!inInn&&!inSurveyHouse&&!sheltered,
        water:Math.max(district.service?.audibleAt(player.x,player.z)??0,reclamation?.waterAt(player)??0),menu:!map.panel.hidden||!provisionPanel.hidden});
      const underLeanTo=Boolean(homestead?.sheltered(player));
      updateSurvival(survival.state,Math.min(.5,elapsed),{
        indoors:Boolean(indoors || inInn || inSurveyHouse),inn:Boolean(inInn),fire:fireRange<(underLeanTo?4.6:3.2),wet:Boolean(wading || runoff),rain:raining,covered:sheltered||underLeanTo,
        moving:Boolean(sample?.moved),sprinting:Boolean(sprinting && sample?.moved),dose,staticField,
      });
      const clockNow=survival.state.night*24+survival.state.time;
      homestead?.update(dt,camera,player,{hours:Math.max(0,clockNow-(homesteadClock??clockNow)),raining});
      homesteadClock=clockNow;
      hazard=staticField>.25?'Black static · Move away':drainage>.10?'Radiation · Contaminated washout':survival.state.damp>46?'Clothes soaked · Find shelter or a fire':'';
      const animalShelter=Boolean(indoors||inInn||inSurveyHouse);
      dogs.update(player,dt,now/1000,animalShelter,car?.seated,survival.state);
      wildDogs?.update(player,dt,now/1000,{sheltered:animalShelter,car:car?.seated,run:sprinting,state:survival.state});
      crows.update(player,now/1000,animalShelter,input.yaw,dt);
      procession?.update(player,Math.min(.20,Math.max(dt,frameElapsed)),input.yaw);
      siltbankStory?.update(player,dt,daylightAt(survival.state.time));
      const walkingOrLooking = len || now - lastCameraInput < 180 || Math.abs(car?.speed ?? 0) > .15;
      reclamation?.update(player,now,walkingOrLooking ? 0 : 1);
      const s=survival.state;
      if (s.condition<=0) {
        const fallback=checkpoint??opening;
        if (car) {car.seated=false;car.speed=0;}
        Object.assign(player,fallback);
        Object.assign(s,{condition:42,warmth:37,energy:31,hunger:32,thirst:36,radiation:Math.min(s.radiation,65)});
        stream(now);
        say('You come around, shivering.');
        saveSurvival();
      }
    }
    updateHud(now,{state:survival.state,cargo:cargoCount(journey),slots:journey.slots,equipped:journey.equipped,provisions,car,goal:hudGoal(),warning:hazard,yaw:input.yaw,player,active,towers:discoveredTowers,campLit});
    const place = indoors ? `${indoors.lot.id}/${Math.round((player.y-indoors.base)/3)}` : null;
    const visit = sample?.moved && place && !visitedPlaces.has(place) ? 1 : 0;
    if (visit) visitedPlaces.add(place);
    let returning = 0;
    if (sample?.moved) {
      const step = `${Math.floor(player.x/2)},${Math.floor(player.z/2)},${Math.floor(player.y)}`;
      if (step!==lastStep) {
        const time = recentSteps.get(step);
        if (time!==undefined && now-time>900 && now-time<25000) returning = .8;
        recentSteps.delete(step);
        recentSteps.set(step,now);
        lastStep = step;
        for (const [old,at] of recentSteps) {
          if (now-at<25000) break;
          recentSteps.delete(old);
        }
      }
    }
    recordTravel(travel,dt,{...sample,returning,visit});
    influence = influenceBand(travel);
    profile = travelProfile(travel);
    updateLifts(district,dt);

    const {profile:districtProfile,depth} = district.data;
    const {terrain} = district.data;
    const wild = !terrain.urban;
    // Districts tint and thicken the canonical fog a little; the clock takes it from fog-walk daylight to black.
    skyTarget.copy(wild ? (terrain.type==='ridge'?exposedSky:fieldsSky) : weather[districtProfile]).lerp(deepSky,wild ? .06 : depth*.16);
    const day = land.flat ? 1 : daylightAt(survival.state.time);
    const luma=c=>c.r*.2126+c.g*.7152+c.b*.0722;
    skyTarget.multiplyScalar(luma(frame.mist)/Math.max(.001,luma(skyTarget)));
    skyTarget.lerp(frame.mist,.8).lerp(nightFog,1-day);
    if (terrain.surveyed) skyTarget.copy(frame.mist).lerp(nightFog,1-day);
    flare.tint(skyTarget,player);
    scene.fog.color.lerp(skyTarget,1-Math.exp(-dt*1.3));
    const thicken = terrain.surveyed ? 1 : wild ? (terrain.type==='river' || terrain.type==='lake' ? 1.15 : .95) :
      1+(profiles[districtProfile].fog/profiles.still.fog-1)*.45+depth*.08;
    scene.fog.thickness = T.MathUtils.damp(scene.fog.thickness,thicken*(1+(1-day)*.12)*(land.flat?1:conditions.haze),.54,dt);
    scene.fog.sync();
    scene.environmentIntensity = T.MathUtils.damp(scene.environmentIntensity,
      look.environment.intensity*(.012+.988*day)*((indoors||inSurveyHouse)?.38:1),1.5,dt);
    if (!land.flat) daylight.position.fromArray(conditions.direction).multiplyScalar(80);
    daylight.intensity = (look.sun.intensity+.41*conditions.sun)*day;
    sky.intensity = T.MathUtils.damp(sky.intensity,look.fill.intensity*day+.01,1.2,dt);
    landscape.update(now/1000);
    daylight.color.set(look.sun.color).lerp(lightColors[districtProfile],terrain.surveyed?0:.2);
    flare.step(dt,now/1000);
    camera.position.set(player.x,player.y+1.68,player.z);
    if (car?.seated) {
      const yaw=controls.input.yaw;
      camera.position.set(car.x+Math.sin(yaw)*5.7,car.y+3.03,car.z+Math.cos(yaw)*5.7);
    }
    camera.rotation.set(input.pitch,input.yaw,0);
    const fov=T.MathUtils.damp(camera.fov,terrain.surveyed&&!car?.seated?59:69,4,dt);
    if (Math.abs(fov-camera.fov)>.005) {
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    updateWeapon(now);
    const roomPower=district.feedId ? utilities.live(district.feedId) :
      !utilities || !indoors?.lot.unit && !indoors?.building.interiorPlan?.ordinary;
    looseObjects.step(dt,district,camera,Boolean(district.feedId && roomPower));
    skyLayer?.(camera,scene.fog.color,survival.state.time,now/1000,conditions);
    beam.intensity=torch?46:0;
    if (torch) {
      beam.position.copy(camera.position);
      camera.getWorldDirection(beam.target.position).multiplyScalar(7).add(camera.position);
    }
    let lampColor = warmInterior;
    if (indoors?.building.lightPositions.length) {
      const {lot,building} = indoors;
      const p = localPoint(indoors,player.x,player.z,player.y);
      const distance = lamp=>Math.hypot(lamp.x-p.x,lamp.y-p.y-1.6,lamp.z-p.z);
      const lamp = building.lightPositions.reduce((best,next)=>distance(next)<distance(best)?next:best);
      interiorLamp.position.set(lot.x+lamp.x*lot.side,lamp.y+indoors.base,lot.z+lamp.z*lot.side);
      if (lamp.pool || lot.landmark==='pool') lampColor = poolInterior;
    }
    if (inInn) {
      const anchor=inn.lightAt(innPoint);
      if (anchor) {
        interiorLamp.position.copy(anchor.pos).add(new T.Vector3(inn.origin.x,inn.origin.y,inn.origin.z));
        lampColor=anchor.color;
      }
    }
    interiorLamp.color.lerp(lampColor,1-Math.exp(-dt*5));
    if (now>=nextPromptScan) {
      nextPromptScan=now+75;
      nearbyTarget=nearby();
    }
    const use=nearbyTarget;
    const inCab = use?.lift && use.entry.lift.contains(use.p);
    const basement=indoors?.building.lowerRooms;
    const local=basement && localPoint(indoors,player.x,player.z,player.y);
    const inMaze=!land.flat && basement && local.y<basement.entrance.y+.36 && local.x<indoors.building.rect.x0;
    const mazeLive=inMaze && survival.claimed.has(basement.fixtures[0].id) &&
      utilities.live(indoors.lot.x<-90?'westbank':'greywater');
    const personalLight = indoors && player.y<indoors.base-.8 && !inMaze || riding || inCab;
    if (personalLight) interiorLamp.position.set(player.x,camera.position.y+.54,player.z);
    hotel?.water.normalMap.offset.set(now*.000018,now*.000011);
    const unit=indoors?.lot.unit && indoors;
    const roomLamp=indoors?.building.lightPositions.length && roomPower &&
      (!unit || looseObjects.power.circuit(unit.lot,player.y-unit.base));
    const tableLamp=indoors && looseObjects.power.lightAt(camera,indoors.lot);
    if (tableLamp) duplexLamp.position.copy(tableLamp);
    duplexLamp.intensity=T.MathUtils.damp(duplexLamp.intensity,tableLamp?2.2:0,11,dt);
    interiorLamp.intensity = T.MathUtils.damp(interiorLamp.intensity,inInn?20:personalLight?9:inMaze?(mazeLive?7:0):roomLamp?13:0,7,dt);
    if (duplexLamp.intensity<.035) duplexLamp.intensity=0;
    if (interiorLamp.intensity<.035) interiorLamp.intensity=0;
    player.floor = floorLabel(indoors,district);
    if (floorIndicator.textContent!==player.floor) floorIndicator.textContent = player.floor;
    const selection = use?.relay ? destinations[relaySettings[use.state.settings.relay]].relay : '';
    const action = use?.storyUse ? `E · ${use.storyUse.label}`
      : use?.surveyDoor ? `E · ${use.surveyDoor.door.open?'Close':'Open'} ${use.surveyDoor.door.garage?'garage':'door'}`
      : use?.transit ? 'Elevator in motion'
      : use?.object==='held' ? 'E · Drop · G · Throw'
      : use?.object ? `E · Pick up ${use.object.spec.name.toLowerCase()}`
      : use?.electrical ? `E · ${use.electrical.label}`
      : use?.dungeon?.kind==='feed' ? `E · ${survival.claimed.has(use.dungeon.id)?'Open':'Close'} equipment feeder`
      : use?.dungeon?.kind==='parts' ? 'E · Open repair locker'
      : use?.home ? homestead.label(use.home)
      : use?.camp ? (fireLit(journey,survival.state)?'E · Campfire':'E · Campfire · C · Relight')
      : use?.car ? (car.seated?'E · Step out':`E · Get in wagon · T Refuel (${Math.ceil(car.fuel*100)}%)`)
      : use?.innLift ? (use.innLift.moving?'Elevator in motion':'E · Elevator controls')
      : use?.innItem ? `E · ${use.innItem.label()}`
      : use?.radio ? 'E · Take the field radio'
      : use?.kennel ? 'E · Lift the kennel latch'
      : use?.dog ? 'E · Offer the dog food'
      : use?.pump ? utilities.reserveFlow()?'E · Draw reserve water':'E · Inspect the reserve pump'
      : use?.cache ? `E · Search ${use.cache.title.toLowerCase()}`
      : use?.floodSurvey ? 'E · Read the crossing notice'
      : use?.utility ? `E · ${utilities.prompt(use.utility)}${use.utility.kind==='tap' && utilities.tapFlow(use.utility)>.08?' · T Draw untested water':''}`
      : use?.tower ? `E · ${discoveredTowers.has(use.tower.id)&&towerReady(use.tower)?'Tower travel':'Survey water tower'}`
      : use?.survey ? 'E · Read field survey'
      : use?.relay ? `Relay · ${selection} · E change district · R mark block`
      : use?.lift ? (inCab ? `E · ${use.entry.lift.decks[use.entry.lift.next(use.level)].label}${use.level>0?' · Q down':''}`
        : use.entry.lift.canPass(use.level)?'Step into the elevator':'E · Call elevator')
      : use?.echo ? 'E · Follow the draft through the back wall'
      : use ? (use.entry.building.doorOpen ? 'E · Close door' : 'E · Open door')
      : now<deepWaterUntil ? 'Deep water · look for a bridge' : '';
    if (prompt.textContent!==action) prompt.textContent=action;
    if (statusTime && now>statusTime) { status.textContent=''; statusTime=0; }
    crossing?.update(renderer,camera,now,scene.fog,!view.software);
    view.render(scene,camera,now,frameElapsed,Boolean(len || car?.speed));
    if (!firstFrame || recoveringContext) {
      firstFrame=true;
      recoveringContext=false;
      nextPreview=now+550;
      window.dispatchEvent(new Event('greywater-ready'));
    }
  }
  renderer.setAnimationLoop(now=>{
    if (contextLost) return;
    try {
      renderFrame(now);
      failedFrames=0;
    } catch (error) {
      if (failedFrames++===0) console.error(error);
      if (failedFrames<3) return;
      renderer.setAnimationLoop(null);
      reportRenderIssue('The world could not draw a frame.',error?.message ?? String(error));
    }
  });
  if (params.has('check')) window.greywaterOutskirts = {
    active,silhouettes,history,revisions,relayTargets,player,controls,renderer,camera,move,rebuild,interact,nearby,travel,land,discoveredTowers,utilities,survival,journey,guest,looseObjects,
    sync:()=>stream(performance.now()), drive, get car(){return car;}, advanceLifts:dt=>updateLifts(active.get(current),dt),
    prefetch:()=>Promise.all([warmHotel(),warmColonia()]),
    prefetchInn:warmInn,dogs,wildDogs,procession,siltbankStory,reclamation,
    get flashlight(){return torch;},flare,fireFlare,scene,frame,homestead,crossing,heldWeapon,
    advanceUtilities:dt=>{utilities?.advance(dt);saveUtilities();},
    get riding(){return riding;},get profile(){return profile;},
  };
}

export const startup=start();
