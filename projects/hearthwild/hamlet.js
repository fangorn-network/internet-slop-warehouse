// SPDX-License-Identifier: CC0-1.0
// The hamlet: timber-framed cottages with thatch, a well, a trader's stall, and villagers who keep to a daily round.
// Where everyone is follows from the time of day alone, so every peer sees the same villagers with nothing sent.
import * as THREE from 'three';
import { hash } from '../../parts/worldgen.js';
import { stoneTexture, barkTexture } from './tex.js';

const h01 = (...a) => hash(...a) / 4294967296;
function canvasTex(w, h, draw, repeat = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
const thatchTex = () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8a7348'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = h01(1, i) * w, y = h01(2, i) * h, l = 6 + h01(3, i) * 18, s = 100 + h01(4, i) * 80; g.strokeStyle = `rgba(${s},${s * 0.82},${s * 0.5},0.7)`; g.lineWidth = 1 + h01(5, i); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (h01(6, i) - 0.5) * 3, y + l); g.stroke(); } for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(40,30,15,0.25)'; g.fillRect(0, y, w, 3); } });
const plasterTex = () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const x = h01(11, i) * w, y = h01(12, i) * h, r = 2 + h01(13, i) * 14, s = h01(14, i) > 0.5 ? 'rgba(160,140,110,0.12)' : 'rgba(255,250,235,0.12)'; g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.fillStyle = 'rgba(90,80,60,0.18)'; g.fillRect(0, h - 26, w, 26); });
const canvasStripes = () => canvasTex(128, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e6dcc4' : '#9a3b2c'; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); });

function cottage(c, M) {
  const g = new THREE.Group(), w = c.w, d = c.d, wallH = 2.5, add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(w + 0.25, 0.45, d + 0.25), M.stone, 0, 0.1, 0);
  add(new THREE.BoxGeometry(w, wallH, d), M.plaster, 0, 0.32 + wallH / 2, 0);
  const beam = (x, z, along, len, y, rz = 0) => { const m = add(along ? new THREE.BoxGeometry(len, 0.16, 0.16) : new THREE.BoxGeometry(0.16, 0.16, len), M.timber, x, y, z); m.rotation.z = rz; return m; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.BoxGeometry(0.2, wallH, 0.2), M.timber, sx * w / 2, 0.32 + wallH / 2, sz * d / 2);
  for (const y of [0.4, 1.55, 0.32 + wallH]) for (const sz of [-1, 1]) beam(0, sz * (d / 2 + 0.02), true, w + 0.1, y);
  for (const y of [0.4, 0.32 + wallH]) for (const sx of [-1, 1]) beam(sx * (w / 2 + 0.02), 0, false, d + 0.1, y);
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const m = add(new THREE.BoxGeometry(0.13, 1.6, 0.13), M.timber, sx * w * 0.3, 1.6, sz * (d / 2 + 0.03)); m.rotation.z = sx * 0.55; }
  const door = add(new THREE.BoxGeometry(0.95, 1.85, 0.08), M.door, 0, 0.32 + 0.93, d / 2 + 0.05);
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.7, 0.55, 0.06), M.dark, sx * w * 0.3, 1.75, d / 2 + 0.04); add(new THREE.BoxGeometry(0.06, 0.55, 0.7), M.dark, sx * (w / 2 + 0.04), 1.75, 0); }
  // Thatched roof: a steep prism that overhangs the walls.
  const shape = new THREE.Shape(); shape.moveTo(-d / 2 - 0.55, 0); shape.lineTo(0, 2.4); shape.lineTo(d / 2 + 0.55, 0); shape.lineTo(-d / 2 - 0.55, 0);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: w + 0.7, bevelEnabled: false }); roofGeo.translate(0, 0, -(w + 0.7) / 2); roofGeo.rotateY(Math.PI / 2);
  const uv = roofGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
  add(roofGeo, M.thatch, 0, 0.32 + wallH - 0.05, 0);
  if (h01(c.x | 0, 3) > 0.4) add(new THREE.BoxGeometry(0.6, 1.6, 0.6), M.stone, w * 0.3, 0.32 + wallH + 1.6, -d * 0.1);
  g.position.set(c.x, c.y, c.z); g.rotation.y = c.yaw; g.userData.door = door; return g;
}

function well(p, y, M) {
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.9, 0.8, 18, 1, true), M.stone); ring.material = M.stoneDouble; ring.position.y = 0.4; g.add(ring);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.87, 0.09, 6, 18), M.stone); lip.rotation.x = Math.PI / 2; lip.position.y = 0.8; g.add(lip);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.8, 18), new THREE.MeshStandardMaterial({ color: 0x0c1412, roughness: 0.05 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.25; g.add(water);
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14), M.timber); post.position.set(s * 0.95, 1.05, 0); g.add(post); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 8), M.timber); bar.rotation.z = Math.PI / 2; bar.position.y = 1.65; g.add(bar);
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.9), M.thatch); r.position.set(0, 2.25, s * 0.3); r.rotation.x = s * 0.6; g.add(r); }
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 10), M.door); bucket.position.set(0.2, 1.1, 0); g.add(bucket);
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); g.position.set(p.x, y, p.z); return g;
}

function stall(p, y, M) {
  const g = new THREE.Group(), table = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.9), M.door); table.position.y = 0.9; g.add(table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, sz < 0 ? 2.3 : 0.9, 0.08), M.timber); leg.position.set(sx * 1.05, (sz < 0 ? 2.3 : 0.9) / 2, sz * 0.4); g.add(leg); }
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.5), new THREE.MeshStandardMaterial({ map: canvasStripes(), side: THREE.DoubleSide, roughness: 0.9 })); awning.position.set(0, 2.05, 0.2); awning.rotation.x = -Math.PI / 2 + 0.45; g.add(awning);
  const bread = new THREE.MeshStandardMaterial({ color: 0x9a6a32, roughness: 0.8 }), glass = new THREE.MeshStandardMaterial({ color: 0x8aa6a0, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.14, 4, 8), bread); l.rotation.z = Math.PI / 2; l.position.set(-0.8 + i * 0.17, 0.99, 0.15 - (i % 2) * 0.12); g.add(l); }
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.2, 10), glass); f.position.set(0.3 + i * 0.16, 1.04, 0.1); g.add(f); }
  const pelt = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x6a5642, roughness: 1, side: THREE.DoubleSide })); pelt.position.set(0.9, 1.7, -0.38); g.add(pelt);
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); g.position.set(p.x, y, p.z); g.rotation.y = p.yaw; return g;
}

/** A villager: legs that stride, a tunic, arms, a head, hair or a hood. */
function villager(look) {
  const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.7 }), cloth = new THREE.MeshStandardMaterial({ color: look.tunic, roughness: 0.95 }), hose = new THREE.MeshStandardMaterial({ color: look.hose, roughness: 0.9 }), hair = new THREE.MeshStandardMaterial({ color: look.hair, roughness: 0.9 });
  const legs = [-1, 1].map((s) => { const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.86, 0); const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.66, 3, 8), hose); l.position.y = -0.42; hip.add(l); g.add(hip); return hip; });
  const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.2, look.skirt ? 0.36 : 0.26, look.skirt ? 1.0 : 0.72, 12), cloth); tunic.position.y = look.skirt ? 0.95 : 1.15; g.add(tunic);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.3, 4, 10), cloth); chest.position.y = 1.3; chest.scale.z = 0.75; g.add(chest);
  const arms = [-1, 1].map((s) => { const sh = new THREE.Group(); sh.position.set(s * 0.25, 1.45, 0); const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.5, 3, 8), cloth); a.position.y = -0.3; sh.add(a); const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skin); hand.position.y = -0.6; sh.add(hand); g.add(sh); return sh; });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), skin); head.position.y = 1.7; head.scale.set(0.9, 1.05, 0.95); g.add(head);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10, 0, 6.28, 0, look.hood ? 2.0 : 1.4), look.hood ? cloth : hair); top.position.set(0, 1.72, -0.01); top.rotation.x = -0.25; g.add(top);
  g.traverse((o) => { o.castShadow = true; });
  return { root: g, legs, arms, phase: 0 };
}

const LOOKS = [
  { tunic: 0x6a3a2a, hose: 0x3a3028, skin: 0xd8a888, hair: 0x6a4a2a, skirt: true, hood: true },
  { tunic: 0x4a5a3a, hose: 0x4a3a2a, skin: 0xc89070, hair: 0x2a2018 },
  { tunic: 0x7a6a4a, hose: 0x3a3a3a, skin: 0xe0b498, hair: 0xb08a50, skirt: true },
  { tunic: 0x3a4a5a, hose: 0x5a4a3a, skin: 0xb88060, hair: 0x4a3020 },
];

/**
 * Daily rounds as [hour, place]. Places: 'home' (own door), 'in' (indoors, unseen), 'stall', 'well', 'field', 'door:N'.
 * Maud keeps the stall from seven till seven.
 */
export const ROUNDS = [
  [[0, 'in'], [6.5, 'home'], [7, 'stall'], [19, 'home'], [19.4, 'in']],
  [[0, 'in'], [6, 'home'], [6.4, 'well'], [7, 'field'], [11.5, 'well'], [12.3, 'home'], [13, 'field'], [17.5, 'well'], [18.2, 'home'], [20, 'in']],
  [[0, 'in'], [7.5, 'home'], [8, 'well'], [8.6, 'door:3'], [11, 'stall'], [11.8, 'home'], [14, 'well'], [14.5, 'door:0'], [16, 'home'], [21, 'in']],
  [[0, 'in'], [5.5, 'home'], [6, 'field'], [12, 'home'], [12.6, 'field'], [18.5, 'well'], [19, 'home'], [21.5, 'in']],
];
const WALK = 0.35; // hours spent walking into each new place

/** Where villager i is at `hours`: { x, z, yaw, moving, visible, at }. Pure. */
export function whereIs(hamlet, i, hours) {
  const round = ROUNDS[i], c = hamlet.cottages[i % hamlet.cottages.length];
  const place = (name) => {
    if (name === 'in' || name === 'home') return c.door;
    if (name === 'stall') return { x: hamlet.stall.x - Math.sin(hamlet.stall.yaw) * 0.9, z: hamlet.stall.z - Math.cos(hamlet.stall.yaw) * 0.9 };
    if (name === 'well') { const a = i * 1.7; return { x: hamlet.well.x + Math.cos(a) * 1.6, z: hamlet.well.z + Math.sin(a) * 1.6 }; }
    if (name === 'field') return { x: c.x - Math.sin(c.yaw) * 9 + Math.cos(c.yaw) * (i - 1.5) * 2, z: c.z - Math.cos(c.yaw) * 9 - Math.sin(c.yaw) * (i - 1.5) * 2 };
    if (name.startsWith('door:')) return hamlet.cottages[+name.slice(5) % hamlet.cottages.length].door;
    return c.door;
  };
  let k = 0; for (let j = 0; j < round.length; j++) if (hours >= round[j][0]) k = j;
  const [start, name] = round[k], prev = round[(k + round.length - 1) % round.length][1], a = place(prev), b = place(name);
  const t = Math.min(1, (hours - start) / WALK), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, moving = t < 1 && Math.hypot(b.x - a.x, b.z - a.z) > 0.5;
  const yaw = moving ? Math.atan2(b.x - a.x, b.z - a.z) : name === 'stall' ? hamlet.stall.yaw + Math.PI : name === 'well' ? Math.atan2(hamlet.well.x - b.x, hamlet.well.z - b.z) : name === 'home' ? c.yaw : Math.atan2(hamlet.x - b.x, hamlet.z - b.z);
  return { x, z, yaw, moving, visible: name !== 'in' || t < 1, at: name, owner: c.owner };
}

/** Build the hamlet into the scene. update(hours, dt) moves the villagers. */
export function buildHamlet(world, scene) {
  const H = world.hamlet, stoneT = stoneTexture(); stoneT.repeat.set(2, 1);
  const M = {
    stone: new THREE.MeshStandardMaterial({ map: stoneT, roughness: 0.9 }), stoneDouble: new THREE.MeshStandardMaterial({ map: stoneT, roughness: 0.9, side: THREE.DoubleSide }),
    plaster: new THREE.MeshStandardMaterial({ map: plasterTex(), roughness: 0.95 }), thatch: new THREE.MeshStandardMaterial({ map: thatchTex(), roughness: 1 }),
    timber: new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.85 }), door: new THREE.MeshStandardMaterial({ map: barkTexture('maple'), color: 0x8a6a4a, roughness: 0.85 }), dark: new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.9 }),
  };
  const group = new THREE.Group();
  for (const c of H.cottages) group.add(cottage(c, M));
  group.add(well(H.well, world.groundAt(H.well.x, H.well.z), M), stall(H.stall, world.groundAt(H.stall.x, H.stall.z), M));
  const wp = woodpileAt(H), pile = new THREE.Group(), logM = new THREE.MeshStandardMaterial({ map: barkTexture('maple'), roughness: 0.95 }), endM = new THREE.MeshStandardMaterial({ color: 0xb89a6a, roughness: 0.9 });
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.1, 7), [logM, endM, endM]); l.rotation.x = Math.PI / 2; l.position.set(-0.7 + i * 0.25 + row * 0.12, 0.12 + row * 0.21, 0); l.castShadow = true; pile.add(l); }
  const block = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.5, 12), [logM, endM, endM]); block.position.set(1.3, 0.25, 0.4); block.castShadow = true; pile.add(block);
  pile.position.set(wp.x, world.groundAt(wp.x, wp.z), wp.z); pile.rotation.y = wp.yaw; group.add(pile);
  scene.add(group);
  const folk = ROUNDS.map((_, i) => { const v = villager(LOOKS[i]); scene.add(v.root); return v; });
  return {
    group, folk,
    /** Villagers' current positions, for interaction and for animals to notice. */
    where: (hours) => ROUNDS.map((_, i) => whereIs(H, i, hours)),
    update(hours, dt) {
      folk.forEach((v, i) => {
        const p = whereIs(H, i, hours); v.root.visible = p.visible;
        if (!p.visible) return;
        v.root.position.set(p.x, world.groundAt(p.x, p.z), p.z); v.root.rotation.y = p.yaw;
        v.phase += (p.moving ? 9 : 0) * dt; const s = p.moving ? Math.sin(v.phase) * 0.5 : 0;
        v.legs[0].rotation.x = s; v.legs[1].rotation.x = -s; v.arms[0].rotation.x = -s * 0.7; v.arms[1].rotation.x = s * 0.7 + (p.at === 'stall' && !p.moving ? -0.5 : 0);
      });
    },
  };
}

/** Part contract: attach(scene, { world, hours }) → { update(dt), dispose() }. */
export function attach(scene, { world, hours = () => 12 } = {}) {
  const h = buildHamlet(world, scene);
  return { update(dt) { h.update(hours(), dt); }, dispose() { scene.remove(h.group); for (const v of h.folk) scene.remove(v.root); } };
}

/** The woodpile behind Osric's cottage (the second), where there's work to be had. */
export function woodpileAt(H) { const c = H.cottages[1 % H.cottages.length], back = c.yaw + Math.PI; return { x: c.x + Math.sin(back) * 3.6 + Math.cos(c.yaw) * 1.5, z: c.z + Math.cos(back) * 3.6 - Math.sin(c.yaw) * 1.5, yaw: c.yaw }; }
