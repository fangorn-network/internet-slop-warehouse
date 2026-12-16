// SPDX-License-Identifier: CC0-1.0
// Lamplighter: an extraction raid on a lantern-lit town square at night, and the hotel on its north side.
// The square's buildings, props and materials are zalo's LanternTown generators (MIT © Johnathon Selstad), built by
// build-assets.mjs. The rules come from warehouse parts, loaded at runtime (published: from the page's pins; locally:
// from ../../parts/). This file is the game: layout, light, the dark, the raid.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import MATS from './assets/materials.json' with { type: 'json' };
import { buildTown, AREA } from './town.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const PARTS = globalThis.WAREHOUSE_PARTS ?? {};
const LOCAL_PARTS = '../../parts/';
const WALK_ID = 'lanterntown-web-glbtown-bvhwalk-js', MARKET_ID = 'lamplighter-market-night';
const LOCAL_SOURCES = { [WALK_ID]: '../../parts/upstream/zalo-LanternTown/web/glbtown/bvhwalk.js' };
async function part(id) {
  if (PARTS[id]) {
    const res = await fetch(PARTS[id]);
    if (!res.ok) throw Error('Could not load ' + id);
    const j = await res.json(); // a logic part is stored as { js }, a mirrored source file as { code }
    return import('data:text/javascript;charset=utf-8,' + encodeURIComponent(j.js ?? j.code));
  }
  return import(LOCAL_SOURCES[id] ?? LOCAL_PARTS + id + '.js');
}
const assetUrl = (id, local = `./assets/${id}.glb`) => PARTS[id] ?? local;

const status = (t) => { $('status').textContent = t; };
status('Loading the rules…');
const [worldgen, hotelGen, mesher, fps, touch, brainPart, navPart, invPart, healthPart, phasePart, zonesPart, savePart, rngPart, walkPart] =
  await Promise.all(['worldgen', 'hotel-wfc', 'socket-mesher', 'fps-controls', 'touch-controls', 'perception-brain', 'grid-navigation',
    'resource-inventory', 'health', 'phase-cycle', 'trigger-zones', 'save-codec', 'seeded-random', WALK_ID].map(part));

// ---------------------------------------------------------------- renderer
const touchDevice = matchMedia('(pointer: coarse)').matches;
const LOW = touchDevice || Q.get('quality') === 'low';
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.25 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 220);
camera.rotation.order = 'YXZ';
// the post chain renders into a multisampled target: without it everything past the first pass is aliased and soft
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: LOW ? 2 : 4 }));
const renderPass = new RenderPass(new THREE.Scene(), camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.35, 0.95);
if (!LOW) composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- materials: LanternTown's libraries on standard PBR
// The models name each material's library (extras.tsq_lib), its tint and params; uv is in metres, so a baked
// texture repeats once per tile. Glass, lit windows, neon and flame are shaders in LanternTown: approximated here.
const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function tex(name, map, tile) {
  const id = `lt-mat-${name.replaceAll('_', '-')}-${map}`; // part ids are dashed; the files keep LanternTown's names
  if (!texCache.has(id)) {
    const t = texLoader.load(assetUrl(id, `./assets/mat/${name}-${map}.jpg`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = map === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.repeat.set(1 / tile[0], -1 / tile[1]);
    t.anisotropy = LOW ? 2 : 8;
    texCache.set(id, t);
  }
  return texCache.get(id);
}
const matCache = new Map();
function convert(m) {
  const x = m.userData ?? {}, lib = x.tsq_lib;
  if (!lib) return m;
  const key = `${lib}|${x.tsq_tint}|${x.tsq_params}`;
  if (matCache.has(key)) return matCache.get(key);
  let params = {};
  try { params = JSON.parse(x.tsq_params || '{}'); } catch {}
  const t = x.tsq_tint ?? [1, 1, 1], tint = new THREE.Color().setRGB(t[0], t[1], t[2]);
  const info = MATS[lib];
  let out;
  if (lib === 'emissive' || lib === 'neon' || lib === 'flame' || lib === 'ember') {
    out = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: tint, emissiveIntensity: 1.4 * (params.glow ?? 1) });
    out.userData.glow = true;
  } else if (lib.startsWith('window_lit') || lib === 'shop_glass_lit') {
    out = new THREE.MeshStandardMaterial({ color: 0x140d06, emissive: new THREE.Color(1, 0.58, 0.26), emissiveIntensity: 0.28 * (params.glow ?? 1), roughness: 0.3 });
  } else if (lib.startsWith('window')) {
    out = new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.12, metalness: 0.5 });
  } else if (lib.startsWith('glass')) {
    out = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });
  } else if (info?.maps?.length) {
    const orm = info.maps.includes('orm') ? tex(lib, 'orm', info.tile) : null;
    out = new THREE.MeshStandardMaterial({
      map: tex(lib, 'albedo', info.tile), normalMap: info.maps.includes('normal') ? tex(lib, 'normal', info.tile) : null,
      roughnessMap: orm, metalnessMap: orm, roughness: orm ? 1 : 0.8, metalness: orm ? 1 : 0,
    });
    if (info.tintable) out.color.copy(tint); // the model's base colour is the map's mean × tint: tint the map
  } else {
    out = m;
  }
  if (out !== m) { out.side = m.side; out.name = m.name; }
  matCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------- models
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const protos = new Map();
async function loadModel(id) {
  try {
    const g = await loader.loadAsync(assetUrl(id));
    const root = g.scene, lights = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
      if (o.name.startsWith('sock:light')) lights.push(o.getWorldPosition(new THREE.Vector3()));
    });
    const box = new THREE.Box3().setFromObject(root);
    protos.set(id, { root, lights, box });
  } catch (e) {
    console.warn('model', id, e);
    // a stand-in, so a missing model never stops the game
    const root = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x3a3028 }));
    protos.set(id, { root, lights: [new THREE.Vector3(0, 1.2, 0)], box: new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5)) });
  }
}

// ---------------------------------------------------------------- items
const ITEMS = {
  oil: { name: 'flask of oil', w: 1, v: 4 },
  candles: { name: 'candle stubs', w: 1, v: 8 },
  spoon: { name: 'silver spoon', w: 1, v: 22 },
  key: { name: 'brass key', w: 1, v: 18 },
  watch: { name: 'pocket watch', w: 1, v: 60 },
  sovereign: { name: 'gold sovereign', w: 1, v: 120 },
  glass: { name: 'lantern glass', w: 2, v: 26 },
  ledger: { name: 'shop ledger', w: 2, v: 40 },
  musicbox: { name: 'music box', w: 2, v: 90 },
  china: { name: 'china cat', w: 2, v: 70 },
  silverware: { name: 'hotel silverware', w: 1, v: 45 },
  roomkey: { name: 'room key', w: 1, v: 30 },
  perfume: { name: 'bottle of scent', w: 1, v: 55 },
  register: { name: 'hotel register', w: 3, v: 400 },
};
const WEIGHTS = Object.fromEntries(Object.entries(ITEMS).map(([k, i]) => [k, i.w]));
const TABLES = {
  street: [['oil', 5], ['candles', 5], ['spoon', 3], ['key', 3], ['glass', 2], ['watch', 1], [null, 6]],
  market: [['oil', 3], ['ledger', 3], ['china', 2], ['musicbox', 1], ['spoon', 2], ['sovereign', 0.5], [null, 3]],
  luggage: [['watch', 3], ['perfume', 3], ['sovereign', 1], ['musicbox', 1], ['key', 2], [null, 3]],
  hotel: [['silverware', 4], ['roomkey', 4], ['perfume', 3], ['watch', 2], ['oil', 3], ['sovereign', 1], [null, 4]],
};
const value = (items) => Object.entries(items).reduce((s, [k, n]) => s + (ITEMS[k]?.v ?? 0) * n, 0);
const listItems = (items) => Object.entries(items).filter(([, n]) => n > 0).map(([k, n]) => `${ITEMS[k].name}${n > 1 ? ' ×' + n : ''}`);

// ---------------------------------------------------------------- save (save-codec in localStorage)
const codec = savePart.attach(null, { scenario: 'lamplighter', version: 1, validate: (s) => s && typeof s.stash === 'object' });
const SAVE_KEY = 'lamplighter-save';
let save = { stash: {}, raids: 0, out: 0, lost: 0, best: 0 };
try { const code = localStorage.getItem(SAVE_KEY); if (code) save = { ...save, ...codec.decode(code).state }; } catch (e) { console.warn('save', e); }
const persist = () => { try { localStorage.setItem(SAVE_KEY, codec.encode(save)); } catch (e) { console.warn('save', e); } };

// ---------------------------------------------------------------- the night: sky, moon, fog
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const poolMat = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa860, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const haloMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });

// ---------------------------------------------------------------- worlds
// Two places share the systems below: the square (open, grid navigation) and the hotel (cells and sockets).
const W = {
  square: { scene: new THREE.Scene(), colliders: [], lamps: [], loot: [], nav: null, zones: null },
  hotel: { scene: new THREE.Scene(), colliders: [], lamps: [], loot: [], built: false },
};
const R = 0.3, EYE = 1.62;

// lamps: safe ground. Each burns its own oil; a flask relights it.
function addLamp(world, head, { radius = 3.6, oil = 200, layer = 0, mats = [], model = null, halo: withHalo = true, floorY = layer * STOREY, idx = -1 } = {}) {
  const scene = W[world].scene;
  const halo = new THREE.Sprite(haloMat.clone()); halo.scale.setScalar(1.6); halo.position.copy(head); if (withHalo) scene.add(halo);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.15, 40).rotateX(-Math.PI / 2), poolMat.clone());
  pool.position.set(head.x, floorY + 0.05, head.z); scene.add(pool);
  const lamp = { world, x: head.x, z: head.z, y: head.y, layer, radius, oil, max: Math.max(oil, 240), halo, pool, mats, model, idx, flicker: Math.random() * 10 };
  W[world].lamps.push(lamp);
  return lamp;
}
const isLit = (l) => l.oil > 0;

// a placed model: its collider from its turned bounds; its light sockets in world space
function place(world, id, x, z, rot = 0, { solid = true, shrink = 0, y = 0, scale = 1, loot = null, label = '', lamp = null } = {}) {
  const p = protos.get(id);
  const o = p.root.clone();
  o.position.set(x, y, z); o.rotation.y = rot; o.scale.setScalar(scale);
  W[world].scene.add(o);
  o.updateMatrixWorld(true);
  const b = p.box.clone().applyMatrix4(o.matrixWorld);
  if (solid) W[world].colliders.push({ x0: b.min.x + shrink, x1: b.max.x - shrink, z0: b.min.z + shrink, z1: b.max.z - shrink, l: 0 });
  const heads = p.lights.map((v) => v.clone().multiplyScalar(scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(x, y, z)));
  if (lamp) {
    // per-lamp glow materials, so one lamp can go out while the rest burn
    const mats = [];
    o.traverse((m) => { if (m.isMesh && m.material?.emissiveIntensity > 0) { m.material = m.material.clone(); mats.push(m.material); } });
    const head = heads[0] ?? new THREE.Vector3(x, b.max.y - 0.3, z);
    addLamp(world, head, { ...lamp, mats, model: o });
  }
  if (loot) W[world].loot.push({ x, z, layer: 0, table: loot, label, searched: false, obj: o, r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2 });
  return { o, b, heads };
}

// ---------------------------------------------------------------- the square: LanternTown's own baked town
const SQ = {};
// zalo's baked town at three levels: the finest to look at on a desktop, the near level on phones, the lowest to walk on
const TOWN = (f) => ({ id: `lanterntown-out-web-nextglb-${f.replace('_', '-')}-glb`, local: `../../parts/upstream/zalo-LanternTown/out/web/_nextglb/${f}.glb` });
const TOWN_DRAW = TOWN(Q.get('town') === 'mid' ? 'town_mid' : touchDevice || Q.get('quality') === 'low' ? 'town_near' : 'town_best'), TOWN_WALK = TOWN('town_lo');
const near = (x, z, test) => { // the nearest open grid cell to (x, z) that passes test
  const nav = W.square.nav; let best = null, bd = Infinity;
  for (let j = 0; j < nav.height; j++) for (let i = 0; i < nav.width; i++) {
    if (!nav.walkable(i, j)) continue;
    const w = nav.world(i, j), d = Math.hypot(w.x - x, w.z - z);
    if (d < bd && (!test || test(w))) { bd = d; best = w; }
  }
  return best;
};
const gridFloor = (x, z) => { const t = W.square.town, i = Math.floor(x - t.origin[0]), j = Math.floor(z - t.origin[1]), f = t.floors[j * t.cols + i]; return Number.isFinite(f) ? f : null; };
async function buildSquare(rng) {
  const S = W.square, scene = S.scene;
  const town = await buildTown({ draw: assetUrl(TOWN_DRAW.id, TOWN_DRAW.local), collide: assetUrl(TOWN_WALK.id, TOWN_WALK.local) }, walkPart, { anisotropy: renderer.capabilities.getMaxAnisotropy(), onProgress: (f) => status(`Bringing in the town… ${Math.round(f * 100)}%`) });
  S.town = town;
  scene.add(town.root);
  scene.fog = new THREE.FogExp2(0x0b0e18, 0.006);
  scene.add(new THREE.HemisphereLight(0x8090b8, 0x2a2018, 1.1)); // for the dark and your lantern; the town is baked
  S.nav = navPart.attach(null, { rows: town.rows, cellSize: 1, origin: town.origin });
  // the bake's lamps become the game's: each burns its own oil
  town.lamps.forEach((l, idx) => addLamp('square', new THREE.Vector3(l.x, l.y, l.z), { radius: 3.4, oil: 200, idx, halo: false, floorY: town.floorAt(l.x, l.z, l.y) ?? 0 }));
  // where things are: the Market Gate behind you, the boats on the canal, the Hôtel de Ville across the square
  const sp = town.spawn?.pos ?? [-1, -34, 1.65];
  SQ.spawn = near(sp[0], -sp[1]);
  SQ.gate = near(SQ.spawn.x, SQ.spawn.z + 5);
  SQ.boat = near(-33, -8);
  SQ.hotelDoor = near(-1, -22);
  for (const [at, color] of [[SQ.gate, 0x9fd0ff], [SQ.boat, 0x9fd0ff], [SQ.hotelDoor, 0xffd7a0]]) {
    const g = new THREE.Sprite(haloMat.clone()); g.material.color.set(color); g.material.opacity = 0.5; g.scale.setScalar(2.2);
    g.position.set(at.x, (gridFloor(at.x, at.z) ?? 0) + 1.3, at.z); scene.add(g);
  }
  // things left lying about: open cells against a wall, spread out
  const edge = [], nav = S.nav;
  for (let j = 1; j < nav.height - 1; j++) for (let i = 1; i < nav.width - 1; i++)
    if (nav.walkable(i, j) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !nav.walkable(i + a, j + b))) edge.push(nav.world(i, j));
  const LABELS = ['something by the doorstep', 'a parcel against the wall', 'something in the gutter', 'a bundle under the sill', 'something wedged by the steps', 'a dropped satchel'];
  S.spots = [];
  for (let k = 0; k < 600 && S.spots.length < 34; k++) {
    const w = edge[Math.floor(rng.next() * edge.length)];
    if (Math.hypot(w.x - SQ.spawn.x, w.z - SQ.spawn.z) < 6 || S.spots.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < 5)) continue;
    S.spots.push(w);
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glint.scale.setScalar(0.35); glint.position.set(w.x, (gridFloor(w.x, w.z) ?? 0) + 0.25, w.z); scene.add(glint);
    S.loot.push({ x: w.x, z: w.z, layer: 0, table: rng.next() < 0.25 ? 'market' : rng.next() < 0.2 ? 'luggage' : 'street', label: LABELS[Math.floor(rng.next() * LABELS.length)], searched: false, r: 0.3, glint });
  }
  // where the dark comes up: open cells, anywhere
  S.spawns = [];
  for (let k = 0; k < 4000 && S.spawns.length < 80; k++) { const i = Math.floor(rng.next() * nav.width), j = Math.floor(rng.next() * nav.height); if (nav.walkable(i, j)) { const w = nav.world(i, j); S.spawns.push([w.x, w.z]); } }
}

// ---------------------------------------------------------------- the hotel: wave function collapse, rebuilt each raid
const CELL = 2.8, STOREY = 3.0, H = CELL / 2, DOOR = 0.52, STEPS = 10, DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
function hotelMats() {
  const tm = (lib, fallback) => {
    const info = MATS[lib];
    if (!info?.maps?.length) return flat(fallback);
    return new THREE.MeshStandardMaterial({ map: tex(lib, 'albedo', info.tile), normalMap: info.maps.includes('normal') ? tex(lib, 'normal', info.tile) : null, color: info.tintable ? new THREE.Color(fallback).multiplyScalar(1.6) : 0xffffff, roughness: 0.85 });
  };
  return {
    floor: tm('wood_planks', 0x4a3424), roomFloor: tm('wood_oak', 0x5a4030), wall: flat(0x4a5c44), roomWall: flat(0x7a3a32), wains: tm('wood_painted', 0x3a2418),
    ceiling: flat(0x1a1612), wood: flat(0x4a2f1e, { roughness: 0.6 }), linen: flat(0xd8ccb4), brass: flat(0x8a6a2a, { metalness: 0.8, roughness: 0.35 }),
    frame: flat(0x2a1a10, { roughness: 0.5 }), art: flat(0x334033), register: new THREE.MeshStandardMaterial({ color: 0x5a1a14, emissive: 0xffb060, emissiveIntensity: 0.6 }),
  };
}
function buildHotel(seed) {
  const HW = W.hotel, scene = HW.scene;
  scene.clear(); HW.colliders = []; HW.lamps = []; HW.loot = [];
  scene.background = new THREE.Color(0x050403);
  scene.fog = new THREE.FogExp2(0x050403, 0.075);
  scene.add(new THREE.HemisphereLight(0x9a8a70, 0x2a2016, 1.7));
  const m = hotelMats();
  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y + h / 2, z); return b; };
  const grp = (...k) => { const g = new THREE.Group(); g.add(...k); return g; };
  const lantern = protos.get('lt-table-lantern').root.clone();
  const luggage = protos.get('lt-luggage-stack').root.clone();
  const crates = protos.get('lt-crate-stack').root.clone();
  const barrel = protos.get('lt-barrel').root.clone();
  const chair = protos.get('lt-cafe-chair').root.clone();
  const side = H - DOOR;
  const pieces = {
    'hall-floor': { geometry: new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2), material: m.floor },
    'room-floor': { geometry: new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2), material: m.roomFloor },
    ceiling: { geometry: new THREE.PlaneGeometry(CELL, CELL).rotateX(Math.PI / 2).translate(0, STOREY - 0.02, 0), material: m.ceiling },
    wall: { geometry: new THREE.PlaneGeometry(CELL, STOREY).translate(0, STOREY / 2, -H), material: m.wall },
    'room-wall': { geometry: new THREE.PlaneGeometry(CELL, STOREY).translate(0, STOREY / 2, -H), material: m.roomWall },
    wains: { geometry: new THREE.BoxGeometry(CELL, 0.95, 0.03).translate(0, 0.475, -H + 0.015), material: m.wains },
    'door-side': { geometry: new THREE.PlaneGeometry(side, STOREY).translate(0, STOREY / 2, -H), material: m.wall },
    'door-top': { geometry: new THREE.PlaneGeometry(DOOR * 2, STOREY - 2.1).translate(0, 2.1 + (STOREY - 2.1) / 2, -H), material: m.wall },
    'door-frame': grp(box(0.08, 2.14, 0.16, m.wood, -0.54), box(0.08, 2.14, 0.16, m.wood, 0.54), box(1.16, 0.08, 0.16, m.wood, 0, 2.1)),
    'door-leaf': grp(box(1.0, 2.06, 0.04, m.wood, 0.5), box(0.06, 0.06, 0.06, m.brass, 0.88, 0.95, 0.04)),
    picture: grp(box(0.6, 0.46, 0.03, m.frame, 0, 1.3, -H + 0.02), box(0.5, 0.36, 0.01, m.art, 0, 1.35, -H + 0.04)),
    step: { geometry: new THREE.BoxGeometry(CELL - 0.04, STOREY / STEPS, CELL / STEPS), material: m.wood },
    bed: grp(box(1.5, 0.32, 2.0, m.wood, 0, 0, 0.05), box(1.44, 0.22, 1.94, m.linen, 0, 0.32, 0.07), box(1.5, 0.95, 0.08, m.wood, 0, 0.32, -0.95)),
    nightstand: box(0.48, 0.56, 0.42, m.wood),
    lantern, luggage, crates, barrel, chair,
    desk: grp(box(1.8, 1.0, 0.6, m.wood), box(0.42, 0.06, 0.3, m.register, 0, 1.0, 0)),
  };
  const isBedRoom = (t) => t.rotation === 0 && (t.base === 'room-corner' || t.base === 'room-corner-door-side');
  const bedX = (t) => (t.base === 'room-corner-door-side' ? 0.55 : 0.25);
  const rules = {
    cell: CELL, storey: STOREY, only: HW.hotel.reached, seed: HW.hotel.world.seed,
    inside({ i, tile, random }) {
      const k = hotelGen.kind(tile), out = [];
      if (k !== 'stair-high') out.push(k === 'room' ? 'room-floor' : 'hall-floor');
      if (k !== 'stair-low') out.push('ceiling');
      if (k === 'stair-low') for (let s = 0; s < STEPS; s++) out.push({ piece: 'step', at: [0, (s + 0.5) * STOREY / STEPS, H - (s + 0.5) * CELL / STEPS] });
      if (i === HW.hotel.goal) { out.push({ piece: 'desk', at: [0, 0, 0] }); return out; }
      if (k === 'room' && isBedRoom(tile)) {
        const x = bedX(tile);
        out.push({ piece: 'bed', at: [x, 0, -H + 1.08] }, { piece: 'nightstand', at: [x - 1.05, 0, -H + 0.24] }, { piece: 'nightstand', at: [x + 1.05, 0, -H + 0.24] });
        if (random() < 0.5) out.push({ piece: 'lantern', at: [x - 1.05, 0.56, -H + 0.24] });
      } else if (k === 'room' && random() < 0.45) out.push({ piece: 'luggage', at: [0.4, 0, 0.3], rot: random() * 6 });
      else if (k === 'room' && random() < 0.3) out.push({ piece: 'chair', at: [-0.3, 0, 0.2], rot: random() * 6 });
      if (tile.base === 'end') out.push(random() < 0.5 ? { piece: 'crates', at: [0, 0, H - 0.6], rot: Math.PI } : { piece: 'barrel', at: [0.3, 0, H - 0.5] });
      return out;
    },
    face({ socket, tile, other, i, j, d, random }) {
      const room = hotelGen.kind(tile) === 'room', wall = room ? 'room-wall' : 'wall';
      if (socket === 'w' || !other) { const out = [wall, 'wains']; if (random() < 0.2) out.push('picture'); return out; }
      if (socket === 'd') {
        const out = [{ piece: 'door-side', at: [-(DOOR + side / 2), 0, 0] }, { piece: 'door-side', at: [DOOR + side / 2, 0, 0] }, 'door-top'];
        const k = hotelGen.kind(tile), ko = hotelGen.kind(other), front = (k === 'corridor' && ko !== 'corridor') || (k === ko && i < j);
        if (front) out.push({ piece: 'door-frame', at: [0, 0, -H] }, { piece: 'door-leaf', at: [-DOOR, 0, -H], rot: 1.3 + random() * 0.4 });
        return out;
      }
      return [];
    },
  };
  const where = mesher.placements(HW.hotel.world, HW.hotel.tiles, rules);
  HW.group = mesher.build(where, pieces, { chunk: { bed: CELL * 3, nightstand: CELL * 3, luggage: CELL * 3, lantern: CELL * 3 } });
  scene.add(HW.group);
  const SOLID = { bed: [-0.75, 0.75, -1.0, 1.1], nightstand: [-0.24, 0.24, -0.21, 0.21], desk: [-0.9, 0.9, -0.3, 0.3], luggage: [-0.4, 0.4, -0.3, 0.3], crates: [-0.6, 0.6, -0.5, 0.5], barrel: [-0.32, 0.32, -0.32, 0.32] };
  HW.colliders = mesher.footprints(where, SOLID).map((c) => ({ l: Math.round(c.y / STOREY), x0: c.x0 - R, x1: c.x1 + R, z0: c.z0 - R, z1: c.z1 + R }));
  // table lanterns on the nightstands are the only safe light in here
  for (const p of where.get('lantern') ?? []) addLamp('hotel', new THREE.Vector3(p.x, p.y + 0.3, p.z), { radius: 2.4, oil: 60 + Math.random() * 200, layer: Math.round(p.y / STOREY) });
  // corridor sconces: dim light, not safe
  const lights = [];
  for (const [piece, table, label] of [['nightstand', 'hotel', 'the nightstand'], ['luggage', 'luggage', 'the luggage'], ['crates', 'street', 'the crates'], ['barrel', 'street', 'the barrel']])
    for (const p of where.get(piece) ?? []) HW.loot.push({ x: p.x, z: p.z, layer: Math.round(p.y / STOREY), table, label, searched: false, r: 0.6 });
  const g = cellXYZ(HW.hotel.goal);
  HW.loot.push({ x: g.cx, z: g.cz, layer: g.z, table: 'register', label: 'the front desk', searched: false, r: 1 });
  const beacon = new THREE.PointLight(0xffa050, 1.2, 6, 1.6); beacon.position.set(g.cx, g.z * STOREY + 1.4, g.cz); scene.add(beacon); lights.push(beacon);
  HW.by = new Map(HW.hotel.tiles.map((t) => [t.id, t]));
  // the way back out
  const s = cellXYZ(HW.hotel.start);
  HW.exit = { x: s.cx, z: s.cz + H - 0.2, layer: 0 };
  const exitGlow = new THREE.Sprite(haloMat.clone()); exitGlow.material.color.set(0x9fb8ff); exitGlow.scale.setScalar(1.4); exitGlow.position.set(HW.exit.x, 1.2, HW.exit.z); scene.add(exitGlow);
  HW.built = true;
}
function cellXYZ(i) { const { width, height } = W.hotel.hotel.world, x = i % width, y = ((i / width) | 0) % height, z = (i / (width * height)) | 0; return { x, y, z, cx: (x + 0.5) * CELL, cz: (y + 0.5) * CELL }; }
function tileAt(x, y, z) { const { width, height, depth } = W.hotel.hotel.world; if (x < 0 || y < 0 || z < 0 || x >= width || y >= height || z >= depth) return null; return W.hotel.by.get(W.hotel.hotel.world.cells[(z * height + y) * width + x]); }
function cellOpen(ix, iy, d, layer) {
  const a = tileAt(ix, iy, layer), b = tileAt(ix + DX[d], iy + DY[d], layer);
  return !!a && !!b && hotelGen.passable(a.sockets[d]) && hotelGen.passable(b.sockets[(d + 2) % 4]);
}

// ---------------------------------------------------------------- the player
const P = { x: 0, z: 0, layer: 0, height: 0, world: 'square', yaw: 0, lantern: true, fuel: 60, warm: null, inv: null };
const LANTERN_R = 2.7, FUEL_MAX = 90;
let lanternModel, lanternLight;
function attachLantern() {
  lanternModel = protos.get('lt-table-lantern').root.clone();
  lanternModel.scale.setScalar(0.55);
  lanternModel.position.set(0.26, -0.42, -0.55);
  lanternModel.traverse((m) => { if (m.isMesh && m.material?.emissiveIntensity > 0) { m.material = m.material.clone(); m.userData.glow = m.material; } });
  camera.add(lanternModel);
  lanternLight = new THREE.PointLight(0xffb468, 6, 11, 1.7);
  lanternLight.position.set(0.25, -0.2, -0.5);
  camera.add(lanternLight);
}
// zalo's walker works in town coordinates (x east, y north, z up = the feet): TP mirrors P for it
const TP = { x: 0, y: 0, z: 0 };
function moveSquare(dx, dz, dt) {
  const w = W.square.town.walker;
  if (TP.x !== P.x || TP.y !== -P.z) { TP.x = P.x; TP.y = -P.z; TP.z = P.height; } // put somewhere from outside
  w.step(TP, dx, -dz, dt);
  TP.x = Math.max(AREA.x0 + 1, Math.min(AREA.x1 - 1, TP.x)); TP.y = Math.max(-(AREA.z1 - 1), Math.min(-(AREA.z0 + 1), TP.y));
  P.x = TP.x; P.z = -TP.y; P.height = TP.z;
}
// the hotel: walls from sockets, stairs as ramps (as in the warehouse's wfc-hotel template)
function blockedH(ix, iy, d, lat) {
  const a = tileAt(ix, iy, P.layer), b = tileAt(ix + DX[d], iy + DY[d], P.layer);
  if (!a || !b) return true;
  const s = a.sockets[d], o = b.sockets[(d + 2) % 4];
  if (!hotelGen.passable(s) || !hotelGen.passable(o)) return true;
  return (s === 'd' || o === 'd') && Math.abs(lat) > DOOR - R;
}
const crossX = (nx, iy, fz) => { const t = tileAt(nx, iy, P.layer); if (!t) return true; return (fz < R && !hotelGen.passable(t.sockets[0])) || (fz > CELL - R && !hotelGen.passable(t.sockets[2])); };
const crossZ = (ix, ny, fx) => { const t = tileAt(ix, ny, P.layer); if (!t) return true; return (fx < R && !hotelGen.passable(t.sockets[3])) || (fx > CELL - R && !hotelGen.passable(t.sockets[1])); };
function moveHotelAxis(axis, delta) {
  const ix = Math.floor(P.x / CELL), iy = Math.floor(P.z / CELL), fx = P.x - ix * CELL, fz = P.z - iy * CELL;
  if (axis === 'x') {
    let nx = P.x + delta;
    if (delta > 0 && nx - ix * CELL > CELL - R && (blockedH(ix, iy, 1, fz - H) || crossX(ix + 1, iy, fz))) nx = ix * CELL + CELL - R;
    if (delta < 0 && nx - ix * CELL < R && (blockedH(ix, iy, 3, fz - H) || crossX(ix - 1, iy, fz))) nx = ix * CELL + R;
    P.x = nx;
  } else {
    let nz = P.z + delta;
    if (delta > 0 && nz - iy * CELL > CELL - R && (blockedH(ix, iy, 2, fx - H) || crossZ(ix, iy + 1, fx))) nz = iy * CELL + CELL - R;
    if (delta < 0 && nz - iy * CELL < R && (blockedH(ix, iy, 0, fx - H) || crossZ(ix, iy - 1, fx))) nz = iy * CELL + R;
    P.z = nz;
  }
  const jx = Math.floor(P.x / CELL), jy = Math.floor(P.z / CELL), gx = P.x - jx * CELL, gz = P.z - jy * CELL, t = tileAt(jx, jy, P.layer);
  if (t) {
    if ((gx > CELL - R && t.sockets[1] === 'd') || (gx < R && t.sockets[3] === 'd')) P.z = jy * CELL + H + Math.max(-(DOOR - R), Math.min(DOOR - R, gz - H));
    if ((gz > CELL - R && t.sockets[2] === 'd') || (gz < R && t.sockets[0] === 'd')) P.x = jx * CELL + H + Math.max(-(DOOR - R), Math.min(DOOR - R, gx - H));
  }
  for (const c of W.hotel.colliders) if (c.l === P.layer && P.x > c.x0 && P.x < c.x1 && P.z > c.z0 && P.z < c.z1) {
    const push = [P.x - c.x0, c.x1 - P.x, P.z - c.z0, c.z1 - P.z], k = push.indexOf(Math.min(...push));
    if (k === 0) P.x = c.x0; else if (k === 1) P.x = c.x1; else if (k === 2) P.z = c.z0; else P.z = c.z1;
  }
}
function stairH() {
  const ix = Math.floor(P.x / CELL), iy = Math.floor(P.z / CELL), t = tileAt(ix, iy, P.layer);
  if (!t) return;
  const k = hotelGen.kind(t);
  if (k !== 'stair-low' && k !== 'stair-high') { P.height = P.layer * STOREY; return; }
  const lo = k === 'stair-low' ? P.layer : P.layer - 1, fx = P.x / CELL - ix, fz = P.z / CELL - iy, p = [1 - fz, fx, fz, 1 - fx][t.rotation ?? 0];
  P.height = (lo + p) * STOREY; P.layer = p > 0.5 ? lo + 1 : lo;
}

// ---------------------------------------------------------------- light, for the rules
function lightAt(world, x, z, layer = 0, margin = 0) {
  for (const l of W[world].lamps) if (isLit(l) && l.layer === layer && Math.hypot(x - l.x, z - l.z) < l.radius + margin) return l;
  return null;
}
const lanternOn = () => P.lantern && P.fuel > 0;
function safeAt(world, x, z, layer = 0, margin = 0) {
  if (lightAt(world, x, z, layer, margin)) return true;
  return lanternOn() && P.world === world && P.layer === layer && Math.hypot(x - P.x, z - P.z) < LANTERN_R + margin;
}

// ---------------------------------------------------------------- the dark
const shadeGeo = (() => {
  const g = new THREE.CylinderGeometry(0.12, 0.55, 2.0, 12, 6, true).translate(0, 1.0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); const r = 1 + 0.18 * Math.sin(a * 5 + y * 3) * (1 - y / 2); p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); }
  g.computeVertexNormals(); return g;
})();
const shadeMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.94, side: THREE.DoubleSide }); // a hole in the light
const eyeMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xcfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
function shadeMesh() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(shadeGeo, shadeMat));
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), shadeMat); hood.position.y = 2.0; hood.scale.set(1, 1.25, 1); g.add(hood);
  for (const s of [-1, 1]) { const e = new THREE.Sprite(eyeMat.clone()); e.scale.setScalar(0.13); e.position.set(s * 0.08, 2.02, 0.2); g.add(e); g.userData[s < 0 ? 'eyeL' : 'eyeR'] = e; }
  return g;
}
const shades = [];
function spawnShade(world, at, layer = 0) {
  const mesh = shadeMesh();
  const s = { world, position: { x: at.x, z: at.z }, layer, heading: 0, mesh, stun: 0, phase: Math.random() * 10 };
  W[world].scene.add(mesh);
  const nav = W.square.nav;
  const patrol = world === 'square'
    ? Array.from({ length: 4 }, () => { const sp = W.square.spawns[Math.floor(Math.random() * W.square.spawns.length)]; return { x: sp[0], z: sp[1] }; })
    : Array.from({ length: 4 }, () => { const c = randomHotelCell(layer); return { x: c.cx, z: c.cz }; });
  s.brain = brainPart.attach(s, {
    target: () => (P.world === world && P.layer === layer && !raid.over ? { position: { x: P.x, z: P.z } } : null),
    canSee: (a, t) => {
      const d = Math.hypot(a.position.x - t.position.x, a.position.z - t.position.z);
      const exposed = lanternOn() || lightAt(P.world, P.x, P.z, P.layer);
      if (d > (exposed ? 24 : 6.5) * (world === 'hotel' ? 0.6 : 1)) return false;
      return world === 'square' ? nav.lineOfSight(a.position, t.position) : losHotel(a.position, t.position, layer);
    },
    path: (a, b) => (world === 'square' ? nav.findPath(a, b) : pathHotel(a, b, layer)),
    move: (a, p) => { if (!safeAt(world, p.x, p.z, layer, 0.35)) { a.position.x = p.x; a.position.z = p.z; } },
    patrol, speed: 1.3 + Math.random() * 0.4, chaseSpeed: 3.0 + raid.danger * 0.25, sight: 24, memory: 6, attackRange: 1.15, attackEvery: 1.2,
    onAttack: () => { if (!safeAt(P.world, P.x, P.z, P.layer)) hurt(24); },
    onState: (m) => { if (m === 'chase') sound.hiss(); },
  });
  shades.push(s);
  return s;
}
function randomHotelCell(layer) {
  const cells = [...W.hotel.hotel.reached].filter((i) => cellXYZ(i).z === layer && hotelGen.kind(W.hotel.by.get(W.hotel.hotel.world.cells[i])) !== 'stair-low');
  return cellXYZ(cells[Math.floor(Math.random() * cells.length)]);
}
function pathHotel(a, b, layer) {
  const { width } = W.hotel.hotel.world;
  const ax = Math.floor(a.x / CELL), ay = Math.floor(a.z / CELL), bx = Math.floor(b.x / CELL), by = Math.floor(b.z / CELL);
  if (ax === bx && ay === by) return [{ x: b.x, z: b.z }];
  const prev = new Map([[ay * width + ax, -1]]), q = [[ax, ay]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === bx && y === by) break;
    for (let d = 0; d < 4; d++) {
      if (!cellOpen(x, y, d, layer)) continue;
      const nx = x + DX[d], ny = y + DY[d], k = ny * width + nx;
      const t = tileAt(nx, ny, layer); if (!t || hotelGen.kind(t).startsWith('stair')) continue;
      if (!prev.has(k)) { prev.set(k, y * width + x); q.push([nx, ny]); }
    }
  }
  const goal = by * width + bx;
  if (!prev.has(goal)) return [];
  const out = [{ x: b.x, z: b.z }];
  for (let k = prev.get(goal); k !== -1 && k !== ay * width + ax; k = prev.get(k)) out.unshift({ x: (k % width + 0.5) * CELL, z: (Math.floor(k / width) + 0.5) * CELL });
  // go through doorways at their middles: insert each crossing's face midpoint
  const pts = [], start = { x: (ax + 0.5) * CELL, z: (ay + 0.5) * CELL };
  let last = start;
  for (const p of out) { pts.push({ x: (last.x + p.x) / 2, z: (last.z + p.z) / 2 }, p); last = p; }
  return pts;
}
function losHotel(a, b, layer) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4);
  let cx = Math.floor(a.x / CELL), cy = Math.floor(a.z / CELL);
  for (let k = 1; k <= n; k++) {
    const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n, nx = Math.floor(x / CELL), ny = Math.floor(z / CELL);
    if (nx !== cx) { if (!cellOpen(cx, cy, nx > cx ? 1 : 3, layer)) return false; cx = nx; }
    if (ny !== cy) { if (!cellOpen(cx, cy, ny > cy ? 2 : 0, layer)) return false; cy = ny; }
  }
  return true;
}
function updateShades(dt, now) {
  for (const s of shades) {
    const here = s.world === P.world;
    s.mesh.visible = here;
    if (s.stun > 0) {
      s.stun -= dt;
      // driven back from the flare
      const dx = s.position.x - P.x, dz = s.position.z - P.z, d = Math.hypot(dx, dz) || 1;
      const nx = s.position.x + dx / d * 3 * dt, nz = s.position.z + dz / d * 3 * dt;
      if (s.world === 'square' ? W.square.nav.walkable(...Object.values(W.square.nav.cell({ x: nx, z: nz }))) : losHotel(s.position, { x: nx, z: nz }, s.layer)) { s.position.x = nx; s.position.z = nz; }
    } else {
      // caught by a lamp that's just been lit: slide out of it
      const l = lightAt(s.world, s.position.x, s.position.z, s.layer, 0.3)
        ?? (lanternOn() && s.world === P.world && s.layer === P.layer && Math.hypot(s.position.x - P.x, s.position.z - P.z) < LANTERN_R + 0.3 ? { x: P.x, z: P.z } : null);
      if (l) { const dx = s.position.x - l.x, dz = s.position.z - l.z, d = Math.hypot(dx, dz) || 1; s.position.x += dx / d * 2.5 * dt; s.position.z += dz / d * 2.5 * dt; }
      else s.brain.update(dt);
    }
    const bob = Math.sin(now * 0.002 + s.phase) * 0.06;
    s.mesh.position.set(s.position.x, (s.world === 'square' ? gridFloor(s.position.x, s.position.z) ?? s.mesh.position.y - 0.05 : s.layer * STOREY) + 0.05 + bob, s.position.z);
    s.mesh.rotation.y = s.heading ?? 0;
    const chasing = s.brain.mode === 'chase';
    for (const e of [s.mesh.userData.eyeL, s.mesh.userData.eyeR]) { e.material.color.set(chasing ? 0xff9a7a : 0xcfe0ff); e.material.opacity = s.stun > 0 ? 0.2 : chasing ? 1 : 0.7; }
    s.mesh.scale.y = 1 + Math.sin(now * 0.004 + s.phase) * 0.03;
  }
}

// ---------------------------------------------------------------- sound: all synthesized, no samples
const sound = (() => {
  // The town at night: a Christmas market winding down (JonLakeMusic, freesound 267400, CC0), fading as the lamps die,
  // muffled indoors. Everything else is synthesized and short; nothing hisses all the time.
  let ctx, master, market, marketGain, marketLP, breath, breathPan, heart = 0, buf;
  const noiseBuf = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const burst = (dur, freq, q, gain, type = 'bandpass') => {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  };
  const tone = (f0, f1, dur, gain, type = 'sine') => {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  async function loadMarket() {
    try {
      const res = await fetch(assetUrl(MARKET_ID, './assets/market-night.mp3'));
      const data = await ctx.decodeAudioData(await res.arrayBuffer());
      market = ctx.createBufferSource(); market.buffer = data; market.loop = true; market.loopStart = 0.06; market.loopEnd = data.duration - 0.03;
      marketLP = ctx.createBiquadFilter(); marketLP.type = 'lowpass'; marketLP.frequency.value = 18000;
      marketGain = ctx.createGain(); marketGain.gain.value = 0;
      market.connect(marketLP).connect(marketGain).connect(master); market.start(0, 0.06);
    } catch (e) { console.warn('market audio', e); }
  }
  return {
    start() {
      if (ctx) return ctx.resume();
      ctx = new AudioContext(); buf = noiseBuf();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      // a shade near you: a low, slow breath, only when one is close
      const ws = ctx.createBufferSource(); ws.buffer = buf; ws.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
      breath = ctx.createGain(); breath.gain.value = 0;
      breathPan = ctx.createStereoPanner();
      ws.connect(lp).connect(breath).connect(breathPan).connect(master); ws.start();
      loadMarket();
    },
    step(run) { burst(run ? 0.06 : 0.05, run ? 260 : 200, 0.9, run ? 0.09 : 0.045, 'lowpass'); },
    rustle() { burst(0.25, 900, 0.7, 0.07); },
    relight() { burst(0.45, 420, 0.6, 0.18, 'lowpass'); tone(220, 440, 0.25, 0.05, 'triangle'); },
    pick() { tone(880, 1320, 0.18, 0.08, 'triangle'); },
    full() { tone(220, 180, 0.25, 0.08, 'square'); },
    hiss() { tone(70, 50, 0.9, 0.18); },
    hit() { tone(90, 40, 0.45, 0.5); burst(0.3, 300, 0.7, 0.3, 'lowpass'); },
    flare() { burst(0.7, 600, 0.4, 0.28, 'lowpass'); tone(120, 60, 0.6, 0.2); },
    out() { tone(523, 784, 0.6, 0.12, 'triangle'); setTimeout(() => tone(659, 1046, 0.8, 0.1, 'triangle'), 180); },
    lost() { tone(220, 55, 2.2, 0.3, 'sawtooth'); },
    gutter() { burst(0.4, 220, 0.6, 0.1, 'lowpass'); },
    // near: metres to the nearest shade (0 = none close); live: the share of lamps still burning; indoors: muffled
    update(near, pan, warmth, dt, { live = 1, indoors = false, playing = true } = {}) {
      if (!ctx) return;
      const t = ctx.currentTime;
      breath.gain.setTargetAtTime(near && near < 8 ? 0.18 * (1 - near / 8) : 0, t, 0.3);
      breathPan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.1);
      if (marketGain) {
        const g = playing ? 0.75 * Math.pow(live, 1.3) * (indoors ? 0.35 : 1) * (near && near < 10 ? 0.6 : 1) : 0.25;
        marketGain.gain.setTargetAtTime(g, t, 1.2);
        marketLP.frequency.setTargetAtTime(indoors ? 650 : 18000, t, 0.4);
      }
      if (warmth < 45) { heart -= dt; if (heart <= 0) { heart = 0.45 + warmth / 90; tone(62, 40, 0.18, 0.3); setTimeout(() => tone(58, 38, 0.15, 0.22), 160); } }
    },
  };
})();

// ---------------------------------------------------------------- HUD
const toastEl = $('toast');
let toastT = 0;
const toast = (t, s = 2.6) => { toastEl.textContent = t; toastEl.classList.add('on'); toastT = s; };
const clockText = (t) => { const mins = Math.floor(23 * 60 + t / RAID_LEN * 300) % (24 * 60), h = Math.floor(mins / 60), m = mins % 60; return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h >= 12 && h < 24 ? 'pm' : 'am'}`; };
function drawHud() {
  $('clock').innerHTML = `${clockText(raid.t)}<small>${raid.phase}</small>`;
  const w = P.warm.value; $('warmth').firstChild.style.width = w + '%'; $('warmthN').textContent = Math.ceil(w);
  $('lantern').firstChild.style.width = (P.fuel / FUEL_MAX * 100) + '%';
  $('oilN').textContent = `${P.lantern ? 'lit' : 'dark'} · ${P.inv.count('oil')} flask${P.inv.count('oil') === 1 ? '' : 's'}`;
  const items = P.inv.items;
  $('pack').innerHTML = `<b>${value(items)}</b> worth · ${P.inv.load}/${P.inv.capacity} carried<ul>${listItems(items).map((t) => `<li>${t}</li>`).join('')}</ul>`;
  $('vignette').style.boxShadow = `inset 0 0 ${160 + (100 - w) * 2}px ${40 + (100 - w) * 1.2}px rgba(${w < 40 ? '40,0,0' : '0,0,0'},1)`;
}

// ---------------------------------------------------------------- the raid
const RAID_LEN = 420;
const PHASES = [{ name: 'evening', duration: 150 }, { name: 'midnight', duration: 150 }, { name: 'the small hours', duration: 120 }];
const BURN = { evening: 1, midnight: 1.6, 'the small hours': 2.6, 'no dawn yet': 4 };
let raid = { over: true, t: 0, phase: 'evening', danger: 0 };
let mode = 'menu', controls, last = performance.now(), action = null, focus = null;
const zonesSquare = () => [
  { position: { x: SQ.gate.x, z: SQ.gate.z }, radius: 2.4, kind: 'gate', label: 'through the Market Gate' },
  { position: SQ.boat, radius: 2.2, kind: 'boat', label: 'into the rowboat' },
  { position: SQ.hotelDoor, radius: 2.2, kind: 'hotel', label: 'into the Hôtel de Ville' },
];
let zoneNow = null;
function newRaid() {
  const seed = Number(Q.get('seed')) || Math.floor(Math.random() * 1e6);
  const rng = rngPart.attach(null, { seed });
  raid = { over: false, t: 0, phase: 'evening', danger: 0, seed, rng, spawnT: 6, hotelSeed: worldgen.hash(seed, 7) };
  for (const s of shades) { s.mesh.removeFromParent(); s.brain.dispose(); }
  shades.length = 0;
  // the lamps start the night with what they had left; containers are full again
  for (const l of W.square.lamps) setLamp(l, 60 + rng.next() * 360);
  for (const c of W.square.loot) { c.searched = false; c.item = rollLoot(c.table, rng); if (c.glint) c.glint.visible = true; }
  W.hotel.built = false; W.hotel.scene.clear(); W.hotel.lamps = []; W.hotel.loot = [];
  P.inv = invPart.attach(P, { capacity: 12, initial: { oil: 3 }, weights: WEIGHTS, onReject: (why) => { if (why === 'capacity') { toast('Your pack is full.'); sound.full(); } } });
  P.warm = healthPart.attach(P, { max: 100, invulnerability: 1.0, onDeath: () => endRaid(false) });
  P.fuel = 60; P.lantern = true;
  raid.clock = phasePart.attach(raid, { phases: PHASES, cycles: 1,
    onPhase: (s) => { raid.phase = s.name; raid.danger++; toast(s.name === 'midnight' ? 'Midnight. The lamps are burning faster.' : 'The small hours. Get out while you can.', 3.5); for (let k = 0; k < (s.name === 'midnight' ? 2 : 3); k++) spawnSomewhere(); },
    onComplete: () => { raid.phase = 'no dawn yet'; raid.danger++; toast('Four o\'clock. The last lamps are guttering.', 3.5); for (let k = 0; k < 4; k++) spawnSomewhere(); } });
  W.square.zones = zonesPart.attach(null, { zones: zonesSquare(), actors: () => (P.world === 'square' ? [{ position: { x: P.x, z: P.z } }] : []),
    onEnter: (_, z) => { zoneNow = z; }, onLeave: (_, z) => { if (zoneNow === z) zoneNow = null; } });
  enterSquare(SQ.spawn, 0);
  for (let k = 0; k < 3; k++) spawnSomewhere();
  $('result').textContent = '';
}
function rollLoot(table, rng) {
  if (table === 'register') return 'register';
  return rng.pick(TABLES[table].map(([value, weight]) => ({ value, weight })));
}
function setLamp(l, oil) {
  l.oil = oil;
  const on = oil > 0;
  if (l.idx >= 0) W.square.town.uniforms.uLamps.value[l.idx].w = on ? 1 : 0;
  for (const m of l.mats) m.emissiveIntensity = on ? (m.userData.base ??= m.emissiveIntensity) : 0.02;
}
function spawnSomewhere() {
  if (P.world === 'hotel' && W.hotel.built) {
    for (let k = 0; k < 20; k++) {
      const c = randomHotelCell(P.layer);
      if (Math.hypot(c.cx - P.x, c.cz - P.z) > 9 && !safeAt('hotel', c.cx, c.cz, c.z)) return spawnShade('hotel', { x: c.cx, z: c.cz }, c.z);
    }
  }
  const sp = W.square.spawns.filter(([x, z]) => Math.hypot(x - P.x, z - P.z) > 16 && !safeAt('square', x, z));
  if (!sp.length) return null;
  const [x, z] = sp[Math.floor(Math.random() * sp.length)];
  return spawnShade('square', { x, z });
}
function enterSquare(at, yaw) {
  P.world = 'square'; P.x = at.x; P.z = at.z; P.layer = 0; P.height = gridFloor(at.x, at.z) ?? W.square.town.floorAt(at.x, at.z, 3) ?? 0; eyeY = P.height;
  renderPass.scene = W.square.scene; W.square.scene.add(camera);
  controls?.setLook(yaw, 0);
}
function enterHotel() {
  if (!W.hotel.built) {
    W.hotel.hotel = hotelGen.generate({ seed: raid.hotelSeed, width: 11, height: 11, floors: 2, minCoverage: 0.55, ...worldgen });
    buildHotel(raid.hotelSeed);
    for (const c of W.hotel.loot) { c.item = rollLoot(c.table, raid.rng); }
    // the hotel keeps its own: two on each floor, wandering
    for (let layer = 0; layer < 2; layer++) for (let k = 0; k < 2 + Math.min(2, raid.danger); k++) { const c = randomHotelCell(layer); if (Math.hypot(c.cx - W.hotel.exit.x, c.cz - W.hotel.exit.z) > 7) spawnShade('hotel', { x: c.cx, z: c.cz }, layer); }
  }
  P.world = 'hotel'; P.x = W.hotel.exit.x; P.z = W.hotel.exit.z - 0.8; P.layer = 0; P.height = 0; eyeY = 0;
  renderPass.scene = W.hotel.scene; W.hotel.scene.add(camera);
  controls.setLook(0, 0);
  toast('The lobby smells of lamp oil and old carpet. Somewhere deeper, a desk lamp is still burning.', 4);
}
function transition(fn) {
  mode = 'fading'; $('fade').classList.add('on');
  setTimeout(() => { fn(); $('fade').classList.remove('on'); setTimeout(() => { if (mode === 'fading') mode = 'playing'; }, 300); }, 480);
}
function hurt(n) {
  if (raid.over) return;
  const lost = P.warm.damage(n);
  if (lost) { sound.hit(); toast(P.warm.value < 30 ? 'You can\'t feel your hands.' : 'Something cold goes through you.', 1.6); }
}
function endRaid(out, how = '') {
  if (raid.over) return;
  raid.over = true; action = null;
  const items = P.inv.items;
  save.raids++;
  let text;
  if (out) {
    const v = value(items);
    for (const [k, n] of Object.entries(items)) if (n > 0) save.stash[k] = (save.stash[k] ?? 0) + n;
    save.out++; save.best = Math.max(save.best, v);
    text = `You got out ${how} at ${clockText(raid.t)} with ${v} worth: ${listItems(items).join(', ') || 'nothing but your skin'}.`;
    sound.out();
  } else {
    save.lost++;
    text = `The dark kept you at ${clockText(raid.t)}. What you carried is down there with it${listItems(items).length ? ': ' + listItems(items).join(', ') : ''}.`;
    sound.lost();
  }
  persist();
  setTimeout(() => showMenu(text), out ? 400 : 1600);
}

// ---------------------------------------------------------------- interaction
function nearestFocus() {
  const world = P.world, best = { d: Infinity, f: null };
  for (const c of W[world].loot) {
    if (c.searched || c.layer !== P.layer) continue;
    const d = Math.hypot(c.x - P.x, c.z - P.z) - c.r;
    if (d < 1.1 && d < best.d) { best.d = d; best.f = { kind: 'loot', c, text: `E · search ${c.label}` }; }
  }
  for (const l of W[world].lamps) {
    if (l.layer !== P.layer) continue;
    const d = Math.hypot(l.x - P.x, l.z - P.z);
    if (d < 1.6 && d < best.d && l.oil < 30) { best.d = d; best.f = { kind: 'lamp', l, text: P.inv.count('oil') ? `E · ${isLit(l) ? 'top up' : 'relight'} the lamp (a flask)` : 'This lamp needs oil' }; }
  }
  if (world === 'square' && zoneNow) {
    const k = zoneNow.kind;
    best.f = { kind: k, text: k === 'hotel' ? 'E · go into the Hôtel de Ville' : `Hold E · get out ${zoneNow.label}` };
  }
  if (world === 'hotel' && P.layer === W.hotel.exit.layer && Math.hypot(W.hotel.exit.x - P.x, W.hotel.exit.z - P.z) < 1.3) best.f = { kind: 'exit', text: 'E · back out to the square' };
  return best.f;
}
function interact() {
  if (mode !== 'playing' || raid.over || !focus) return;
  if (focus.kind === 'loot') action = { kind: 'loot', c: focus.c, t: 0, at: performance.now(), need: focus.c.table === 'register' ? 2.4 : 1.3 };
  else if (focus.kind === 'gate' || focus.kind === 'boat') action = { kind: focus.kind, t: 0, at: performance.now(), need: focus.kind === 'gate' ? 3 : 2 };
  else if (focus.kind === 'lamp' && P.inv.transact({ oil: -1 })) { setLamp(focus.l, Math.min(focus.l.max, focus.l.oil + 140)); sound.relight(); toast('The lamp catches.'); }
  else if (focus.kind === 'hotel') transition(enterHotel);
  else if (focus.kind === 'exit') transition(() => enterSquare(SQ.hotelDoor, Math.PI));
}
function finishAction() {
  const a = action; action = null;
  if (a.kind === 'loot') {
    const item = a.c.item;
    if (!item) { a.c.searched = true; if (a.c.glint) a.c.glint.visible = false; toast(`Only rubbish: ${a.c.label}.`, 1.4); return; }
    if (P.inv.transact({ [item]: 1 })) { a.c.searched = true; if (a.c.glint) a.c.glint.visible = false; sound.pick(); toast(`You take the ${ITEMS[item].name}.`, 1.8); }
  } else endRaid(true, a.kind === 'gate' ? 'through the Market Gate' : 'in a rowboat down the canal');
}
function noise(radius) {
  for (const s of shades) if (s.world === P.world && s.layer === P.layer) s.brain.hear({ position: { x: P.x, z: P.z }, radius });
}
function flare() {
  if (mode !== 'playing' || raid.over) return;
  if (P.fuel < 12) { toast('Not enough oil in the lantern to flare.', 1.4); return; }
  P.fuel -= 12; sound.flare(); raid.flareT = 0.6;
  for (const s of shades) if (s.world === P.world && s.layer === P.layer && Math.hypot(s.position.x - P.x, s.position.z - P.z) < 7.5) s.stun = 3.5;
  noise(14);
}
function refill() {
  if (mode !== 'playing' || raid.over) return;
  if (P.fuel > FUEL_MAX - 20) return toast('The lantern is full.', 1.2);
  if (!P.inv.transact({ oil: -1 })) return toast('No oil left.', 1.2);
  P.fuel = Math.min(FUEL_MAX, P.fuel + 60); sound.relight(); toast('You fill the lantern.', 1.2);
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyF' && mode === 'playing') { P.lantern = !P.lantern; sound.rustle(); }
  if (e.code === 'KeyR') refill();
  if (e.code === 'Space') { e.preventDefault(); flare(); }
});
addEventListener('keyup', (e) => { if (e.code === 'KeyE' && action && action.kind !== 'loot') { if ((performance.now() - action.at) / 1000 >= action.need) finishAction(); else action = null; } });

// ---------------------------------------------------------------- frame
let stepT = 0, lightT = 0, eyeY = 0;
const lightPool = Array.from({ length: LOW ? 4 : 7 }, () => new THREE.PointLight(0xffa860, 0, 13, 1.6));
function assignLights(world) {
  const scene = W[world].scene;
  const lit = W[world].lamps.filter((l) => isLit(l) && l.layer === P.layer).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  lightPool.forEach((pl, i) => {
    if (pl.parent !== scene) scene.add(pl);
    const l = lit[i];
    pl.userData.lamp = l;
    if (l) { pl.position.set(l.x, l.y, l.z); pl.distance = world === 'hotel' ? 7 : 14; } else pl.intensity = 0;
  });
}
let frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  frames++;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (mode === 'playing' && !raid.over) {
    raid.t += dt;
    raid.clock.update(dt);
    P.warm.update(dt);
    const inp = controls.input, len = Math.hypot(inp.x, inp.z), run = inp.run && len > 0.1, speed = (run ? 4.3 : 2.3) * (P.inv.load > 9 ? 0.8 : 1) * dt;
    if (len > 0.01) {
      const sx = inp.x / Math.max(1, len) * speed, sz = inp.z / Math.max(1, len) * speed;
      if (P.world === 'hotel') { const n = Math.ceil(Math.max(Math.abs(sx), Math.abs(sz)) / 0.1); for (let k = 0; k < n; k++) { moveHotelAxis('x', sx / n); moveHotelAxis('z', sz / n); stairH(); } }
      else moveSquare(sx, sz, dt);
      stepT -= dt * (run ? 2.4 : 1.6);
      if (stepT <= 0) { stepT = 0.5; sound.step(run); if (run) noise(9); }
      if (action && action.kind !== 'loot') action = null;
      if (action?.kind === 'loot' && len > 0.5) action = null;
    }
    if (P.world === 'square' && len <= 0.01) moveSquare(0, 0, dt); // gravity and settling, standing still too
    camera.rotation.set(inp.pitch, inp.yaw, 0);
    const bob = len > 0.01 ? Math.sin(now * (run ? 0.016 : 0.011)) * (run ? 0.035 : 0.02) : 0;
    // the eye follows the feet smoothly: kerbs and cobbles shouldn't jolt the view
    eyeY = Math.abs(eyeY - P.height) > 1.5 ? P.height : eyeY + (P.height - eyeY) * Math.min(1, dt * 10);
    camera.position.set(P.x, eyeY + EYE + bob, P.z);
    // the lantern burns; lamps burn faster as the night goes on
    if (lanternOn()) { P.fuel = Math.max(0, P.fuel - dt); if (P.fuel === 0) toast('Your lantern sputters out.', 2); }
    const burn = BURN[raid.phase] ?? 1;
    for (const w of ['square', 'hotel']) for (const l of W[w].lamps) if (l.oil > 0) { l.oil -= dt * burn; if (l.oil <= 0) { setLamp(l, 0); if (w === P.world && Math.hypot(l.x - P.x, l.z - P.z) < 18) sound.gutter(); } }
    // the town darkens as the night goes; your lantern lights the bake around you
    const U = W.square.town.uniforms;
    U.uNight.value = Math.min(0.75, 0.08 + raid.t / RAID_LEN * 0.55 + raid.danger * 0.04);
    U.uLantern.value.set(P.x, P.height + 1.3, P.z, P.world === 'square' && lanternOn() ? 1 : 0);
    // warmth comes back in lamplight
    if (lightAt(P.world, P.x, P.z, P.layer)) P.warm.heal(4 * dt);
    // the dark keeps coming up out of the cellars
    raid.spawnT -= dt;
    if (raid.spawnT <= 0) { raid.spawnT = Math.max(14, 40 - raid.danger * 8); if (shades.filter((s) => s.world === P.world).length < 5 + raid.danger * 2) spawnSomewhere(); }
    // pigeons go up if you run at them, and everything hears it
    W.square.zones.update();
    focus = nearestFocus();
    if (action) {
      action.t = (now - action.at) / 1000; // real time: a slow frame rate shouldn't make searching slower
      if (action.kind === 'loot' && !action.noised) { action.noised = true; sound.rustle(); noise(6); }
      if (action.t >= action.need) finishAction();
    }
    updateShades(dt, now);
  } else if (mode === 'playing') {
    camera.position.y -= dt * 0.4;
  }
  // light: the nearest lamps get real lights, the rest glow
  lightT -= dt;
  if (lightT <= 0) { lightT = 0.25; assignLights(P.world); }
  const t = now * 0.001;
  for (const pl of lightPool) { const l = pl.userData.lamp; if (l && isLit(l)) { const f = l.oil < 15 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 13 + l.flicker)) : 0.92 + 0.08 * Math.sin(t * 7 + l.flicker); pl.intensity = (P.world === 'hotel' ? 1.1 : 4.5) * f; } }
  for (const w of ['square', 'hotel']) for (const l of W[w].lamps) { const on = isLit(l); l.halo.visible = on; l.pool.visible = on; if (on) { const f = l.oil < 15 ? 0.5 + 0.5 * Math.abs(Math.sin(t * 13 + l.flicker)) : 1; l.halo.material.opacity = 0.55 * f; l.pool.material.opacity = 0.2 * f; } }
  if (lanternLight) {
    const on = lanternOn() && (mode === 'playing' || mode === 'capture');
    raid.flareT = Math.max(0, (raid.flareT ?? 0) - dt);
    lanternLight.intensity = on ? ((P.world === 'hotel' ? 4.5 : 1.6) + Math.sin(t * 9) * 0.1) * (P.fuel < 10 ? 0.5 + 0.5 * Math.abs(Math.sin(t * 15)) : 1) + raid.flareT * 40 : raid.flareT * 40;
    lanternModel.traverse((m) => { if (m.userData.glow) m.userData.glow.emissiveIntensity = on ? 0.9 : 0.03; });
    lanternModel.position.y = -0.42 + Math.sin(now * 0.006) * 0.008;
  }
  if (mode === 'playing' && P.inv) {
    drawHud();
    $('prompt').textContent = action ? '' : focus?.text ?? '';
    $('progress').classList.toggle('hidden', !action);
    if (action) $('progress').firstChild.style.width = Math.min(100, action.t / action.need * 100) + '%';
    let near = Infinity, pan = 0;
    for (const s of shades) if (s.world === P.world && s.layer === P.layer) { const dx = s.position.x - P.x, dz = s.position.z - P.z, d = Math.hypot(dx, dz); if (d < near) { near = d; const yaw = controls.input.yaw; pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, d); } }
    const ls = W.square.lamps, live = ls.length ? ls.filter(isLit).length / ls.length : 1;
    sound.update(near < 12 ? near : 0, pan, P.warm.value, dt, { live, indoors: P.world === 'hotel', playing: !raid.over });
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.classList.remove('on'); }
  composer.render(dt);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- menu
function showMenu(result = '') {
  mode = 'menu'; controls?.clear(); document.exitPointerLock?.();
  $('hud').classList.add('hidden'); $('menu').classList.remove('hidden');
  if (result) $('result').textContent = result;
  const stash = Object.entries(save.stash).filter(([, n]) => n > 0);
  $('stash').innerHTML = stash.length ? stash.map(([k, n], i) => `<li style="--r:${((i * 37) % 7) - 3}deg">${ITEMS[k]?.name ?? k}${n > 1 ? ' ×' + n : ''}</li>`).join('') : '<li>empty, for now</li>';
  $('stats').innerHTML = `<b>${value(save.stash)}</b> in the stash · ${save.out} raids out, ${save.lost} lost${save.best ? ` · best haul ${save.best}` : ''}`;
  $('go').textContent = raid.over ? (save.raids ? 'Go back in' : 'Go in') : 'Back to the square';
  $('go').disabled = false;
}
$('go').onclick = () => {
  sound.start();
  if (raid.over) newRaid();
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  mode = 'playing'; last = performance.now();
  if (!touchDevice) canvas.requestPointerLock?.();
};
$('creditsBtn').onclick = () => $('credits').classList.toggle('hidden');

// ---------------------------------------------------------------- start
const NEED = ['lt-table-lantern', 'lt-luggage-stack', 'lt-crate-stack', 'lt-barrel', 'lt-cafe-chair'];
let done = 0;
status(`Building the square… 0/${NEED.length}`);
await Promise.all(NEED.map((id) => loadModel(id).then(() => status(`Building the square… ${++done}/${NEED.length}`))));
await buildSquare(rngPart.attach(null, { seed: 1 }));
controls = fps.attach(canvas, { onInteract: interact, onFire: () => {}, onMenu: () => { if (mode === 'playing') showMenu('Paused.'); } });
canvas.addEventListener('pointerdown', (e) => { if (mode === 'playing' && e.pointerType === 'mouse' && e.button === 0 && document.pointerLockElement === canvas) flare(); else if (mode === 'playing' && e.pointerType === 'mouse' && !touchDevice) canvas.requestPointerLock?.(); });
touch.attach(document.body, { buttons: [{ label: 'use', code: 'KeyE' }, { label: 'lamp', code: 'KeyF' }, { label: 'oil', code: 'KeyR' }, { label: 'flare', code: 'Space' }] });
attachLantern();
enterSquare(SQ.spawn, 0);
camera.position.set(SQ.spawn.x, P.height + EYE, SQ.spawn.z);
resize();
requestAnimationFrame(frame);
status(touchDevice ? 'Left thumb walks, right side looks.' : 'Click the square to look around; Esc to pause.');
showMenu();
window.lamplighter = { P, W, SQ, shades, setLamp, spawnShade, capture() { mode = 'capture'; $('menu').classList.add('hidden'); $('hud').classList.add('hidden'); }, set flare(v) { raid.flareT = v; }, teleport(x, z, yaw = 0, pitch = 0) { P.x = x; P.z = z; if (P.world === 'square') P.height = gridFloor(x, z) ?? W.square.town.floorAt(x, z, 4) ?? 0; eyeY = P.height; controls.setLook(yaw, pitch); }, get raid() { return raid; }, get mode() { return mode; }, get focus() { return focus; }, get frames() { return frames; }, waitFrames: (n = 3) => new Promise((r) => { const f0 = frames; const t = setInterval(() => { if (frames >= f0 + n) { clearInterval(t); r(); } }, 20); }), until: (fn, ms = 60000) => new Promise((r) => { const t0 = performance.now(), t = setInterval(() => { if (fn() || performance.now() - t0 > ms) { clearInterval(t); r(fn()); } }, 50); }), get action() { return action; }, get zone() { return zoneNow; }, newRaid, enterHotel, enterSquare, interact, controls: () => controls, camera, renderer };
