import * as T from 'three';
import { hash, rng } from '../../parts/worldgen.js';
import { microDetail } from './fog-walk/micro-detail.js';

// The homestead: salvage, skills, crafting and building. You strip the dead town for materials, carry what
// you can, and build a camp that is still there when you come back: fire pit, lean-to, bedroll, crate,
// barricades, a rain catcher and a workbench that unlocks better recipes. Everything persists per seed.
// Skills level the RuneScape way (99 levels, the classic experience curve) and gate heaps, builds and recipes.

export const SALVAGE = {
  wood: 'Scrap wood', nails: 'Bent nails', metal: 'Sheet metal', cord: 'Cord', cloth: 'Rags', tarp: 'Tarp', stone: 'Fieldstone',
};
export const SKILLS = { scavenging: 'Scavenging', building: 'Building', crafting: 'Crafting', firemaking: 'Firemaking' };
const CARRY = 48;
const CLAIM_RADIUS = 22;

const HEAPS = {
  fence: { name: 'Collapsed fence', level: 1, xp: 16, hours: 1 / 6, yields: { wood: [2, 4], nails: [1, 3] } },
  laundry: { name: 'Rotted laundry pile', level: 1, xp: 14, hours: 1 / 6, yields: { cloth: [1, 3], cord: [0, 2] } },
  rubble: { name: 'Fieldstone rubble', level: 1, xp: 12, hours: 1 / 6, yields: { stone: [2, 5] } },
  panel: { name: 'Stripped car panels', level: 5, xp: 30, hours: 1 / 4, yields: { metal: [1, 3], cord: [0, 1], nails: [0, 2] } },
  tarp: { name: 'Fallen awning', level: 8, xp: 38, hours: 1 / 4, yields: { tarp: [1, 1], cord: [1, 2], metal: [0, 1] } },
};

export const BUILDS = {
  firepit: { name: 'Fire pit', level: 1, xp: 40, needs: { stone: 5, wood: 1 }, size: [1.4, 1.4],
    note: 'A ring of fieldstone. Light kindling in it to make camp here.' },
  leanTo: { name: 'Lean-to', level: 2, xp: 70, needs: { wood: 6, tarp: 1, cord: 2 }, size: [2.6, 1.9],
    note: 'Keeps the rain off and holds a fire’s heat. Sit under it by the pit.' },
  bedroll: { name: 'Bedroll', level: 3, xp: 45, needs: { cloth: 3, wood: 1 }, size: [.9, 2.0],
    note: 'Sleep here and you will wake here. Needs a lit fire to get through the night.' },
  barricade: { name: 'Barricade', level: 4, xp: 55, needs: { wood: 4, nails: 3 }, size: [2.3, .3], solid: true,
    note: 'Pallet slats nailed to two posts. Blocks the way.' },
  crate: { name: 'Storage crate', level: 5, xp: 80, needs: { wood: 5, nails: 4 }, size: [1.15, .75], solid: true,
    note: 'Holds any amount of salvage, so you can travel light.' },
  catcher: { name: 'Rain catcher', level: 7, xp: 90, needs: { tarp: 1, metal: 2, cord: 1 }, size: [1.3, 1.3], solid: true,
    note: 'A tarp funnel over a drum. Collects drinking water as the hours pass, much faster in rain.' },
  workbench: { name: 'Workbench', level: 10, xp: 140, needs: { wood: 8, metal: 3, nails: 6 }, size: [1.9, .85], solid: true,
    note: 'A bench with a vice. Unlocks flares, clubs and better patches.' },
  wall: { name: 'Sheet-metal wall', level: 14, xp: 120, needs: { metal: 4, wood: 2, nails: 4 }, size: [2.4, .22], solid: true,
    note: 'Corrugated roofing on posts. Cuts the wind and the view.' },
};

export const RECIPES = {
  kindling: { name: 'Bundle kindling', level: 1, xp: 10, needs: { wood: 2 }, gives: { pack: 'wood' },
    note: 'Dry splits tied with a strip of rag. Lights a fire.' },
  bandage: { name: 'Tear bandages', level: 2, xp: 18, needs: { cloth: 2 }, gives: { heal: 16 },
    note: 'Boiled rag strips. Restores some health.' },
  club: { name: 'Pipe club', level: 6, xp: 40, bench: true, needs: { metal: 3, cord: 1 }, gives: { pack: 'rod' },
    note: 'A length of pipe with a cord grip.' },
  flare: { name: 'Pack a flare cartridge', level: 12, xp: 60, bench: true, needs: { metal: 1, cloth: 1, nails: 1 }, gives: { pack: 'flare' },
    note: 'Re-crimp a spent hull around a road flare core.' },
};

// RuneScape's experience table: level L needs floor(sum_{l<L} floor(l + 300 * 2^(l/7)) / 4).
const TABLE = [0, 0];
for (let level = 1, points = 0; level < 99; level++) {
  points += Math.floor(level + 300 * 2 ** (level / 7));
  TABLE[level + 1] = Math.floor(points / 4);
}
export const levelOf = xp => { let level = 1; while (level < 99 && xp >= TABLE[level + 1]) level++; return level; };
export const xpFor = level => TABLE[Math.min(99, Math.max(1, level))];

const surface = microDetail();
surface.wrapS = surface.wrapT = T.RepeatWrapping;
const mat = (color, roughness = .9, metalness = 0, extra = {}) => new T.MeshStandardMaterial({
  color, roughness, metalness, roughnessMap: surface, bumpMap: surface, bumpScale: .6, ...extra,
});
const M = {
  wood: mat('#6b5b48'), grey: mat('#7a736a'), dark: mat('#3f3830'), stone: mat('#6e6a63', .95), ash: mat('#29251f', 1),
  tarp: mat('#4c5440', .78, 0, { side: T.DoubleSide }), cloth: mat('#6f6252', .97), metal: mat('#6f716d', .5, .65, { side: T.DoubleSide }),
  rust: mat('#5a3a26', .85, .2), cord: mat('#8c7d62', .95), drum: mat('#3e4a45', .55, .5), water: mat('#20262a', .08, 0),
};

function box(root, material, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  root.add(mesh);
  return mesh;
}
function rod(root, material, r, length, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(new T.CylinderGeometry(r * .9, r, length, 7), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  root.add(mesh);
  return mesh;
}
function sheet(root, material, w, d, segments, shape) {
  const geometry = new T.PlaneGeometry(w, d, segments, segments);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, shape(p.getX(i), p.getY(i)));
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  root.add(mesh);
  return mesh;
}

// Models are small and procedural; every piece is built from the same weathered materials as the town.
function model(kind, seed = 1) {
  const r = rng(seed), root = new T.Group();
  const jitter = (a = .05) => (r() - .5) * 2 * a;
  if (kind === 'firepit') {
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2 + jitter(.1), s = .16 + r() * .08;
      const stone = new T.Mesh(new T.DodecahedronGeometry(s, 0), M.stone);
      stone.scale.set(1, .62 + r() * .2, .9);
      stone.position.set(Math.cos(a) * .52, s * .45, Math.sin(a) * .52);
      stone.rotation.set(r() * 3, r() * 3, r() * 3);
      root.add(stone);
    }
    const ash = new T.Mesh(new T.CircleGeometry(.42, 18), M.ash);
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = .02;
    root.add(ash);
    for (let i = 0; i < 4; i++) rod(root, M.dark, .03, .5, jitter(.15), .06, jitter(.15), Math.PI / 2, r() * 3, .2);
  } else if (kind === 'leanTo') {
    for (const x of [-1.15, 1.15]) {
      rod(root, M.wood, .045, 1.75, x, .86, -.75, -.06, 0, jitter(.03));
      rod(root, M.wood, .04, .45, x, .2, .85, 0, 0, jitter(.05));
    }
    rod(root, M.wood, .045, 2.55, 0, 1.7, -.78, 0, 0, Math.PI / 2);
    const tarp = sheet(root, M.tarp, 2.6, 1.95, 10, (x, y) => -.07 * Math.cos(x * 1.2) * Math.cos(y * 1.6) + jitter(.012));
    tarp.position.set(0, 1.08, .06);
    tarp.rotation.x = -Math.PI / 2 + .74;
    for (const x of [-1.2, 1.2]) rod(root, M.cord, .006, 1.1, x * 1.15, 1.25, -1.15, .6, 0, x > 0 ? -.35 : .35);
    for (let i = 0; i < 5; i++) box(root, M.grey, .25, .03, .5, jitter(.9), .015, .2 + jitter(.3), 0, r() * 3);
  } else if (kind === 'bedroll') {
    box(root, M.cloth, .78, .05, 1.8, 0, .03, .1, 0, jitter(.03));
    const roll = rod(root, M.cloth, .14, .78, 0, .14, -.85, 0, 0, Math.PI / 2);
    roll.scale.set(1, 1, .85);
    for (const x of [-.25, .25]) rod(root, M.cord, .148, .03, x, .14, -.85, 0, 0, Math.PI / 2);
  } else if (kind === 'barricade') {
    for (const x of [-1.05, 1.05]) box(root, M.wood, .1, 1.35, .1, x, .66, 0, jitter(.03), 0, jitter(.04));
    for (let i = 0; i < 6; i++) {
      box(root, i % 2 ? M.grey : M.wood, 2.25 + jitter(.12), .11, .025, jitter(.05), .22 + i * .2, .06, 0, 0, jitter(.05));
    }
    box(root, M.grey, .09, 1.5, .025, jitter(.2), .7, .09, 0, 0, .75);
  } else if (kind === 'crate') {
    const w = 1.1, d = .7, h = .62;
    for (let i = 0; i < 5; i++) {
      box(root, i % 2 ? M.wood : M.grey, w, .115, .025, 0, .07 + i * .122, d / 2, 0, 0, jitter(.01));
      box(root, i % 2 ? M.grey : M.wood, w, .115, .025, 0, .07 + i * .122, -d / 2);
      box(root, M.wood, .025, .115, d, w / 2, .07 + i * .122, 0);
      box(root, M.wood, .025, .115, d, -w / 2, .07 + i * .122, 0);
    }
    box(root, M.dark, w - .02, .02, d - .02, 0, .02, 0);
    for (let i = 0; i < 4; i++) box(root, i % 2 ? M.wood : M.grey, w + .04, .025, .18, 0, h + .02, -.27 + i * .18, 0, 0, jitter(.02));
    for (const x of [-.45, .45]) box(root, M.rust, .03, h, .04, x, h / 2, d / 2 + .02);
  } else if (kind === 'catcher') {
    const drum = new T.Mesh(new T.CylinderGeometry(.29, .29, .86, 18, 1, true), M.drum);
    drum.position.y = .43;
    root.add(drum);
    for (const y of [.12, .43, .74]) rod(root, M.rust, .3, .025, 0, y, 0);
    const water = new T.Mesh(new T.CircleGeometry(.28, 18), M.water);
    water.rotation.x = -Math.PI / 2;
    water.position.y = .7;
    water.name = 'water';
    root.add(water);
    for (const [x, z] of [[-.6, -.6], [.6, -.6], [.6, .6], [-.6, .6]]) rod(root, M.wood, .03, 1.5, x, .75, z);
    const funnel = sheet(root, M.tarp, 1.25, 1.25, 12, (x, y) => -.32 * Math.exp(-(x * x + y * y) * 3.6) + .02 * (x * x + y * y));
    funnel.rotation.x = -Math.PI / 2;
    funnel.position.y = 1.38;
  } else if (kind === 'workbench') {
    box(root, M.wood, 1.85, .07, .8, 0, .9, 0);
    for (const [x, z] of [[-.85, -.35], [.85, -.35], [.85, .35], [-.85, .35]]) box(root, M.grey, .08, .87, .08, x, .44, z);
    box(root, M.wood, 1.7, .03, .65, 0, .25, 0);
    box(root, M.rust, .22, .1, .14, .78, .99, .38);
    box(root, M.rust, .04, .04, .3, .78, .99, .52);
    box(root, M.metal, .5, .01, .35, -.3, .94, -.05, 0, .2);
    rod(root, M.dark, .015, .3, .2, .955, .1, Math.PI / 2, 0, 1.2);
    box(root, M.drum, .3, .16, .18, -.65, .33, .1);
  } else if (kind === 'wall') {
    for (const x of [-1.15, 1.15]) box(root, M.wood, .1, 1.95, .1, x, .97, 0);
    for (const y of [.4, 1.55]) box(root, M.wood, 2.35, .07, .05, 0, y, -.06);
    const metal = sheet(root, M.metal, 2.4, 1.85, 40, x => .025 * Math.sin(x * 26));
    metal.geometry.attributes.position.needsUpdate = true;
    metal.position.set(0, 1.0, .01);
  }
  root.traverse(mesh => { if (mesh.isMesh) { mesh.castShadow = mesh.receiveShadow = true; } });
  return root;
}

function heapModel(kind, seed) {
  const r = rng(seed), root = new T.Group();
  const jitter = (a = .3) => (r() - .5) * 2 * a;
  if (kind === 'fence') {
    for (let i = 0; i < 9; i++) box(root, i % 3 ? M.grey : M.wood, .09, .025, 1.4 + jitter(.3), jitter(.5), .03 + i * .025, jitter(.4), jitter(.15), r() * 3, jitter(.1));
    box(root, M.wood, .09, .09, 1.6, jitter(.3), .1, jitter(.3), 0, r() * 3, .1);
  } else if (kind === 'laundry') {
    for (let i = 0; i < 6; i++) {
      const lump = new T.Mesh(new T.IcosahedronGeometry(.18 + r() * .1, 1), M.cloth);
      lump.scale.set(1.4, .45, 1);
      lump.position.set(jitter(.35), .06 + r() * .08, jitter(.35));
      lump.rotation.y = r() * 3;
      root.add(lump);
    }
  } else if (kind === 'rubble') {
    for (let i = 0; i < 10; i++) {
      const stone = new T.Mesh(new T.DodecahedronGeometry(.1 + r() * .14, 0), M.stone);
      stone.position.set(jitter(.5), .05 + r() * .1, jitter(.5));
      stone.rotation.set(r() * 3, r() * 3, r() * 3);
      root.add(stone);
    }
  } else if (kind === 'panel') {
    box(root, M.metal, 1.1, .03, .85, 0, .1, 0, jitter(.3), r() * 3, jitter(.2));
    box(root, M.rust, .9, .03, .6, jitter(.3), .05, jitter(.3), jitter(.1), r() * 3, 0);
    rod(root, M.dark, .2, .12, jitter(.6), .1, jitter(.6), Math.PI / 2 + jitter(.3), 0, 0);
  } else if (kind === 'tarp') {
    const tarp = sheet(root, M.tarp, 1.8, 1.4, 8, () => r() * .12);
    tarp.rotation.x = -Math.PI / 2;
    tarp.position.y = .04;
    rod(root, M.metal, .025, 2.2, jitter(.4), .06, jitter(.4), Math.PI / 2, r() * 3, 0);
  }
  root.traverse(mesh => { if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true; });
  return root;
}

const ghostOk = new T.MeshBasicMaterial({ color: '#9fd18a', transparent: true, opacity: .38, depthWrite: false, fog: false });
const ghostBad = new T.MeshBasicMaterial({ color: '#d9725f', transparent: true, opacity: .38, depthWrite: false, fog: false });

export function createHomestead(scene, seed, { ground, canBuild, settlement, ui, terrainRevision, restoredGround }) {
  const key = `greywater-homestead:1:${seed}`;
  let data;
  try { data = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch {}
  const needsRegrade=data && data.terrainRevision!==terrainRevision;
  data = {
    terrainRevision,
    salvage: Object.fromEntries(Object.keys(SALVAGE).map(k => [k, Number.isFinite(data?.salvage?.[k]) ? data.salvage[k] : 0])),
    stored: Object.fromEntries(Object.keys(SALVAGE).map(k => [k, Number.isFinite(data?.stored?.[k]) ? data.stored[k] : 0])),
    xp: Object.fromEntries(Object.keys(SKILLS).map(k => [k, Number.isFinite(data?.xp?.[k]) ? data.xp[k] : 0])),
    pieces: Array.isArray(data?.pieces) ? data.pieces.filter(p => BUILDS[p?.kind] && ['x', 'y', 'z', 'yaw'].every(k => Number.isFinite(p[k]))) : [],
    searched: Array.isArray(data?.searched) ? data.searched.slice(-4000) : [],
  };
  const searched = new Set(data.searched);
  const save = () => {
    data.searched = [...searched];
    try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
  };
  const group = new T.Group();
  group.name = 'Homestead';
  scene.add(group);
  const meshes = new Map();
  let nextId = data.pieces.reduce((m, p) => Math.max(m, p.id ?? 0), 0) + 1;
  for (const piece of data.pieces) {
    piece.id ??= nextId++;
    if (needsRegrade && restoredGround) piece.y=restoredGround(piece);
    show(piece);
  }

  function show(piece) {
    const root = model(piece.kind, piece.id * 7919);
    root.position.set(piece.x, piece.y, piece.z);
    root.rotation.y = piece.yaw;
    root.userData.piece = piece;
    group.add(root);
    meshes.set(piece.id, root);
    refreshWater(piece);
  }
  function refreshWater(piece) {
    const water = meshes.get(piece.id)?.getObjectByName('water');
    if (water) water.visible = (piece.water ?? 0) >= .5;
  }

  const level = skill => levelOf(data.xp[skill]);
  function award(skill, xp) {
    const before = level(skill);
    data.xp[skill] += xp;
    const after = level(skill);
    if (after > before) ui.say(`${SKILLS[skill]} level ${after}.`);
  }
  const carried = () => Object.values(data.salvage).reduce((a, b) => a + b, 0);
  const has = needs => Object.entries(needs).every(([k, n]) => data.salvage[k] >= n);
  const take = needs => { for (const [k, n] of Object.entries(needs)) data.salvage[k] -= n; };
  const list = needs => Object.entries(needs).map(([k, n]) => `${n} ${SALVAGE[k].toLowerCase()}`).join(', ');
  const stock = (from = data.salvage) => Object.entries(from).filter(([, n]) => n > 0).map(([k, n]) => `${SALVAGE[k]} ${n}`).join(' · ') || 'nothing';

  // Salvage heaps sit on the road shoulders of every streamed block: roads are always clear of buildings.
  function dress(state, { roadAt, surfaceAt }) {
    const { data: block } = state;
    const r = rng(hash(seed, block.cx, block.cz, 4421));
    const kinds = Object.keys(HEAPS);
    const heaps = [];
    for (let i = 0; i < 7; i++) {
      const alongX = r() < .5, along = (r() < .5 ? -1 : 1) * (7 + r() * 23), side = (r() < .5 ? -1 : 1) * (3.2 + r() * 1.4);
      const x = block.ox + (alongX ? along : side), z = block.oz + (alongX ? side : along);
      if (!roadAt(state, x, z)) continue;
      const id = `heap:${block.cx}:${block.cz}:${i}`;
      if (searched.has(id)) continue;
      const kind = kinds[Math.floor(r() * (block.terrain?.urban ? kinds.length : 3))];
      const y = surfaceAt(state, x, z);
      if (!Number.isFinite(y)) continue;
      const heap = heapModel(kind, hash(seed, block.cx, block.cz, i));
      heap.position.set(x, y, z);
      heap.rotation.y = r() * Math.PI * 2;
      state.root.add(heap);
      heaps.push({ id, kind, x, y, z, mesh: heap });
    }
    state.heaps = heaps;
  }

  function search(heap) {
    const spec = HEAPS[heap.kind];
    if (level('scavenging') < spec.level) return ui.say(`${spec.name} · Scavenging ${spec.level} needed to get anything out of it.`);
    if (carried() >= CARRY) return ui.say(`You can carry ${CARRY} pieces of salvage. Store some in a crate.`);
    const r = rng(hash(seed, heap.id.length, ...heap.id.split(':').slice(1).map(Number)));
    const bonus = level('scavenging') / 40;
    const found = [];
    for (const [k, [lo, hi]] of Object.entries(spec.yields)) {
      const n = Math.min(CARRY - carried(), Math.floor(lo + r() * (hi - lo + 1 + bonus)));
      if (n > 0) { data.salvage[k] += n; found.push(`${n} ${SALVAGE[k].toLowerCase()}`); }
    }
    searched.add(heap.id);
    heap.mesh.removeFromParent();
    heap.searched = true;
    ui.passTime(spec.hours);
    award('scavenging', spec.xp);
    save();
    ui.say(found.length ? `${spec.name}: ${found.join(', ')}.` : `${spec.name}: nothing worth carrying.`);
  }

  // Placement: a ghost of the piece sits 2.6 m ahead, snapped to a quarter metre and rotated with the wheel.
  let placing = null;
  function startPlacing(kind) {
    ui.close();
    const ghost = model(kind);
    ghost.traverse(mesh => { if (mesh.isMesh) { mesh.material = ghostOk; mesh.castShadow = false; } });
    scene.add(ghost);
    placing = { kind, ghost, yaw: placing?.yaw ?? 0, ok: false, reason: '' };
    ui.say(`Placing ${BUILDS[kind].name} · H to build · wheel to turn · Esc to cancel`);
  }
  function stopPlacing() {
    placing?.ghost.removeFromParent();
    placing = null;
  }
  const origin = () => data.pieces.find(piece=>!settlement?.(piece.x,piece.z));
  function footprintHits(kind, x, z, yaw, ignore) {
    const [w, d] = BUILDS[kind].size;
    const radius = Math.hypot(w, d) / 2;
    return data.pieces.some(p => {
      if (p === ignore) return false;
      const [pw, pd] = BUILDS[p.kind].size;
      return Math.hypot(p.x - x, p.z - z) < (radius + Math.hypot(pw, pd) / 2) * .72;
    });
  }
  function aim(camera, player) {
    if (!placing) return;
    const forward = camera.getWorldDirection(new T.Vector3());
    forward.y = 0;
    forward.normalize();
    const x = Math.round((player.x + forward.x * 2.6) * 4) / 4, z = Math.round((player.z + forward.z * 2.6) * 4) / 4;
    const y = ground(x, z);
    let reason = Number.isFinite(y) ? canBuild(x, z, y, BUILDS[placing.kind].size) : 'Too far off.';
    const home = origin();
    if (!reason && home && !settlement?.(x,z) && Math.hypot(home.x - x, home.z - z) > CLAIM_RADIUS) reason = `Build within ${CLAIM_RADIUS} m of your camp.`;
    if (!reason && footprintHits(placing.kind, x, z, placing.yaw)) reason = 'Something is already there.';
    placing.ok = !reason;
    placing.reason = reason;
    placing.at = { x, y: Number.isFinite(y) ? y : player.y, z };
    placing.ghost.position.set(x, placing.at.y, z);
    placing.ghost.rotation.y = placing.yaw;
    const look = placing.ok ? ghostOk : ghostBad;
    placing.ghost.traverse(mesh => { if (mesh.isMesh) mesh.material = look; });
  }
  function place() {
    if (!placing) return;
    const spec = BUILDS[placing.kind];
    if (!placing.ok) return ui.say(placing.reason || 'You cannot build there.');
    if (!has(spec.needs)) { stopPlacing(); return ui.say(`You need ${list(spec.needs)}.`); }
    take(spec.needs);
    const piece = { id: nextId++, kind: placing.kind, ...placing.at, yaw: placing.yaw };
    data.pieces.push(piece);
    show(piece);
    award('building', spec.xp);
    ui.passTime(1 / 3);
    save();
    ui.say(`${spec.name} built.${data.pieces.length === 1 ? ' This is your camp now.' : ''}`);
    if (!has(spec.needs)) stopPlacing();
  }

  function craft(id, atBench) {
    const recipe = RECIPES[id];
    if (recipe.bench && !atBench) return ui.say('That needs a workbench.');
    if (level('crafting') < recipe.level) return ui.say(`Crafting ${recipe.level} needed.`);
    if (!has(recipe.needs)) return ui.say(`You need ${list(recipe.needs)}.`);
    if (recipe.gives.pack && !ui.stash(recipe.gives.pack)) return ui.say('Your pack is full.');
    take(recipe.needs);
    if (recipe.gives.heal) ui.heal(recipe.gives.heal);
    award('crafting', recipe.xp);
    ui.passTime(1 / 6);
    save();
    ui.say(`${recipe.name}: done.`);
  }

  function campMenu(atBench = false) {
    const items = [];
    for (const [id, spec] of Object.entries(BUILDS)) {
      const locked = level('building') < spec.level;
      items.push({ label: spec.name, note: `${locked ? `Building ${spec.level} · ` : ''}${list(spec.needs)} · ${spec.note}`,
        actions: [['Place', () => startPlacing(id), locked || !has(spec.needs)]] });
    }
    for (const [id, recipe] of Object.entries(RECIPES)) {
      const locked = level('crafting') < recipe.level;
      items.push({ label: recipe.name, note: `${recipe.bench ? 'Workbench · ' : ''}${locked ? `Crafting ${recipe.level} · ` : ''}${list(recipe.needs)} · ${recipe.note}`,
        actions: [['Craft', () => { craft(id, atBench); campMenu(atBench); }, locked || !has(recipe.needs) || (recipe.bench && !atBench)]] });
    }
    ui.open(atBench ? 'Workbench' : 'Build and craft', `Carrying ${carried()}/${CARRY}: ${stock()}`, items);
  }

  function skillsMenu() {
    const items = Object.entries(SKILLS).map(([id, name]) => {
      const lv = level(id), xp = Math.floor(data.xp[id]);
      return { label: `${name} ${lv}`, note: lv >= 99 ? `${xp} xp` : `${xp} xp · ${xpFor(lv + 1) - xp} to level ${lv + 1}`, actions: [] };
    });
    ui.open('Skills', `Total level ${Object.keys(SKILLS).reduce((s, k) => s + level(k), 0)}`, items);
  }

  function crateMenu(piece) {
    const items = Object.keys(SALVAGE).filter(k => data.salvage[k] || data.stored[k]).map(k => ({
      label: SALVAGE[k], note: `Carrying ${data.salvage[k]} · In crate ${data.stored[k]}`,
      actions: [
        ['Store', () => { data.stored[k] += data.salvage[k]; data.salvage[k] = 0; save(); crateMenu(piece); }, !data.salvage[k]],
        ['Take', () => {
          const n = Math.min(data.stored[k], CARRY - carried());
          data.stored[k] -= n; data.salvage[k] += n; save(); crateMenu(piece);
        }, !data.stored[k] || carried() >= CARRY],
      ],
    }));
    ui.open('Storage crate', `Carrying ${carried()}/${CARRY}`, items, [
      ['Store everything', () => { for (const k of Object.keys(SALVAGE)) { data.stored[k] += data.salvage[k]; data.salvage[k] = 0; } save(); crateMenu(piece); }],
    ]);
  }

  function pieceMenu(piece) {
    const spec = BUILDS[piece.kind];
    const refund = Object.fromEntries(Object.entries(spec.needs).map(([k, n]) => [k, Math.floor(n / 2)]));
    const buttons = [['Dismantle', () => {
      for (const [k, n] of Object.entries(refund)) data.salvage[k] += n;
      data.pieces = data.pieces.filter(p => p !== piece);
      meshes.get(piece.id)?.removeFromParent();
      meshes.delete(piece.id);
      save();
      ui.close();
      ui.say(`${spec.name} taken down: ${list(refund) || 'nothing salvageable'}.`);
    }]];
    if (piece.kind === 'catcher') buttons.unshift(['Drink and fill', () => {
      const cups = Math.floor(piece.water ?? 0);
      if (!cups) return ui.say('The drum is dry.');
      piece.water -= ui.collectWater(cups);
      refreshWater(piece);
      save();
      ui.close();
    }]);
    if (piece.kind === 'crate') buttons.unshift(['Open', () => crateMenu(piece)]);
    if (piece.kind === 'workbench') buttons.unshift(['Work', () => campMenu(true)]);
    if (piece.kind === 'firepit') buttons.unshift(['Light', () => { ui.close(); if (ui.light(piece)) { award('firemaking', 25); save(); } }]);
    if (piece.kind === 'bedroll') buttons.unshift(['Sleep', () => { ui.close(); ui.sleep(piece, nearKind(piece, 'leanTo', 3.2)); }]);
    ui.open(spec.name, piece.kind === 'catcher' ? `${(piece.water ?? 0).toFixed(1)} of 3 bottles collected` : spec.note, [], buttons);
  }

  const nearKind = (at, kind, reach) => data.pieces.some(p => p.kind === kind && Math.hypot(p.x - at.x, p.z - at.z) < reach);
  function local(piece, x, z) {
    const dx = x - piece.x, dz = z - piece.z, c = Math.cos(piece.yaw), s = Math.sin(piece.yaw);
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }

  return {
    dress, save, skillsMenu,
    recovered: id => searched.has(id),
    recover(id, supplies) {
      if (searched.has(id)) return false;
      const count=Object.values(supplies).reduce((sum,n)=>sum+n,0);
      if (carried()+count>CARRY) return false;
      for (const [key,amount] of Object.entries(supplies)) data.salvage[key]+=amount;
      searched.add(id);
      award('scavenging',16);
      save();
      return true;
    },
    get placing() { return Boolean(placing); },
    get placingReason() { return placing?.reason ?? ''; },
    get pieces() { return data.pieces; },
    get salvage() { return data.salvage; },
    level,
    openMenu() { if (placing) stopPlacing(); campMenu(false); },
    cancel() { if (!placing) return false; stopPlacing(); ui.say('Building cancelled.'); return true; },
    rotate(step) { if (placing) placing.yaw += step * Math.PI / 8; },
    place,
    update(dt, camera, player, { hours = 0, raining = false } = {}) {
      aim(camera, player);
      for (const piece of data.pieces) {
        if (piece.kind !== 'catcher' || !hours) continue;
        const before = Math.floor(piece.water ?? 0);
        piece.water = Math.min(3, (piece.water ?? 0) + hours * (raining ? 1.2 : .25));
        if (Math.floor(piece.water) !== before) { refreshWater(piece); save(); }
      }
    },
    nearby(player, state) {
      let best = null, reach = 1.7;
      for (const piece of data.pieces) {
        const d = Math.hypot(piece.x - player.x, piece.z - player.z) - Math.max(...BUILDS[piece.kind].size) / 2;
        if (Math.abs(piece.y - player.y) < 1.2 && d < reach) { reach = d; best = { piece }; }
      }
      if (best) return best;
      for (const heap of state?.heaps ?? []) {
        if (!heap.searched && Math.abs(heap.y - player.y) < 1 && Math.hypot(heap.x - player.x, heap.z - player.z) < 1.5) return { heap };
      }
      return null;
    },
    label(target) {
      if (target.heap) return `E · Search ${HEAPS[target.heap.kind].name.toLowerCase()}`;
      return `E · ${BUILDS[target.piece.kind].name}`;
    },
    use(target) { if (target.heap) search(target.heap); else pieceMenu(target.piece); },
    // Under a lean-to: dry, and a nearby fire reaches further.
    sheltered(player) {
      return data.pieces.some(p => {
        if (p.kind !== 'leanTo' || Math.abs(p.y - player.y) > 1) return false;
        const q = local(p, player.x, player.z);
        return Math.abs(q.x) < 1.25 && q.z > -.9 && q.z < 1;
      });
    },
    blocks(x, z, y) {
      return data.pieces.some(p => {
        if (!BUILDS[p.kind].solid || Math.abs(p.y - y) > .6) return false;
        const q = local(p, x, z), [w, d] = BUILDS[p.kind].size;
        return Math.abs(q.x) < w / 2 + .18 && Math.abs(q.z) < d / 2 + .18;
      });
    },
  };
}
