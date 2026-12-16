// SPDX-License-Identifier: CC0-1.0
// Hearthwild props: the camp (fire, bedroll, pack, spit), rocks, the stone ring, and the herbs you can pick.
import * as THREE from 'three';
import { hash, rng } from '../../parts/worldgen.js';
import { ringStones } from './world.js';
import { leatherTexture, woolTexture, stoneTexture, barkTexture } from './tex.js';
import { shared } from './land.js';

const h01 = (...a) => hash(...a) / 4294967296;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Merge coloured primitive parts into one geometry with vertex colours. parts: [geo, hexColour, matrix?] */
export function merge(parts) {
  const P = [], N = [], C = [], I = [];
  for (const [geo0, hex, mat] of parts) {
    const geo = geo0.index ? geo0 : geo0; if (mat) geo.applyMatrix4(mat);
    const base = P.length / 3, c = new THREE.Color(hex), p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); }
    if (geo.index) for (const k of geo.index.array) I.push(base + k); else for (let i = 0; i < p.count; i++) I.push(base + i);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return g;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : s);

/** A lumpy rock: displaced icosphere, mossy on top. */
function rockGeometry(seed, { squash = 0.62, detail = 3 } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, R = rng(seed), f = [R() * 9, R() * 9, R() * 9];
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = Math.sin(v.x * 2.1 + f[0]) * Math.sin(v.y * 2.7 + f[1]) * Math.sin(v.z * 1.9 + f[2]) * 0.22 + Math.sin(v.x * 6 + f[1]) * Math.sin(v.z * 5.3 + f[2]) * 0.05;
    v.multiplyScalar(1 + n); v.y *= squash; if (v.y < -0.1) v.y = -0.1 + (v.y + 0.1) * 0.3; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const c = [], nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const m = Math.max(0, nn.getY(i) - 0.55) * 2.2; c.push(1 - m * 0.45, 1 - m * 0.25, 1 - m * 0.6); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}

export function makeRocks(world, scene) {
  const tex = stoneTexture(), mat = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.92, bumpMap: tex, bumpScale: 3 });
  const variants = 6, group = new THREE.Group();
  for (let v = 0; v < variants; v++) {
    const list = world.rocks.filter((r) => r.seed % variants === v); if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(rockGeometry(500 + v), mat, list.length);
    list.forEach((r, i) => mesh.setMatrixAt(i, at(r.x, r.y - r.s * 0.12, r.z, 0, r.yaw, 0, V(r.s * (1 + (r.seed % 7) / 14), r.s, r.s))));
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  }
  // Standing stones: tall, weathered, lichen-spotted, one long fallen.
  for (const g of world.rings) for (const [i, s] of ringStones(g).entries()) {
    const geo = new THREE.BoxGeometry(1.1, s.h, 0.62, 3, 8, 2), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const y = p.getY(k) / s.h + 0.5, taper = 1 - y * 0.28, n = Math.sin(p.getY(k) * 3 + i) * 0.05 + Math.sin(p.getX(k) * 9 + p.getY(k) * 5) * 0.025; p.setX(k, p.getX(k) * taper + n); p.setZ(k, p.getZ(k) * taper + n * 0.7); if (y > 0.95) p.setY(k, p.getY(k) - Math.abs(p.getX(k)) * 0.25); }
    geo.computeVertexNormals(); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(p.count * 3).fill(0.92), 3));
    const m = new THREE.Mesh(geo, mat), y = world.groundAt(s.x, s.z);
    if (s.fallen) { m.position.set(s.x, y + 0.25, s.z); m.rotation.set(Math.PI / 2 - 0.05, 0, s.yaw + 0.4); }
    else { m.position.set(s.x, y + s.h / 2 - 0.3, s.z); m.rotation.set((h01(i, 3) - 0.5) * 0.12, s.yaw + Math.PI / 2, (h01(i, 4) - 0.5) * 0.12); }
    m.castShadow = m.receiveShadow = true; group.add(m);
  }
  scene.add(group); return group;
}

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** A leather rucksack with a flap, two buckled straps and a blanket roll. Origin at its base. */
export function makePackModel() {
  const wmat = new THREE.MeshStandardMaterial({ map: woolTexture(), roughness: 1 });
  const lt = leatherTexture(), lmat = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: 0x2e1d10, roughness: 0.6 }), brass = new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.9, roughness: 0.35 });
  const pack = new THREE.Group(), body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 6, 14), lmat); body.scale.set(1.05, 1, 0.62); body.position.y = 0.3; pack.add(body);
  const flap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 8, 0, 6.28, 0, 1.4), lmat); flap.scale.set(1.02, 0.5, 0.68); flap.position.y = 0.47; pack.add(flap);
  for (const sx of [-0.08, 0.08]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.012), dark); st.position.set(sx, 0.42, 0.118); pack.add(st); const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.01), brass); b.position.set(sx, 0.32, 0.126); pack.add(b); }
  const blanket = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 10), wmat); blanket.rotation.z = Math.PI / 2; blanket.position.set(0, 0.6, 0); pack.add(blanket);
  pack.traverse((o) => { o.castShadow = true; });
  pack.name = 'pack'; return pack;
}

/** A stone-ringed tepee fire: noise-shader flames, smoke, embers and a flickering light. strength 0..1 dies it down. */
export function makeFire(scene, fire) {
  const group = new THREE.Group(), fy = fire.y, stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture(), vertexColors: true, roughness: 0.9 });
  const logMat = new THREE.MeshStandardMaterial({ map: barkTexture('maple'), roughness: 0.95 }), charMat = new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 1 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28, s = 0.16 + h01(i, 9) * 0.07, m = new THREE.Mesh(rockGeometry(80 + i, { squash: 0.7, detail: 1 }), stoneMat); m.scale.setScalar(s); m.position.set(fire.x + Math.cos(a) * 0.62, fy + 0.03, fire.z + Math.sin(a) * 0.62); m.castShadow = true; group.add(m); }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 1 })); ash.rotation.x = -Math.PI / 2; ash.position.set(fire.x, fy + 0.02, fire.z); group.add(ash);
  for (let i = 0; i < 5; i++) { // tepee of logs, charred where they meet
    const a = (i / 5) * 6.28 + 0.3, log = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.7, 7), logMat), tip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.22, 7), charMat);
    tip.position.y = 0.44; log.add(body, tip); log.position.set(fire.x + Math.cos(a) * 0.22, fy + 0.25, fire.z + Math.sin(a) * 0.22); log.lookAt(fire.x, fy + 1.4, fire.z); log.rotateX(Math.PI / 2); body.castShadow = true; group.add(log);
  }
  // Flames: crossed cards with a moving-noise shader; smoke, embers and a flickering light.
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: shared.time },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 u = vUv; float q = n(vec2(u.x*4., u.y*3. - uTime*3.1)) * .6 + n(vec2(u.x*9., u.y*7. - uTime*5.3)) * .4;
        float w = abs(u.x - .5) * (1.6 + u.y * 3.2); float f = clamp(1. - w * 2. - u.y * 1.15 + (q - .5) * 1.1, 0., 1.);
        vec3 c = mix(vec3(.9,.18,.02), vec3(1.,.78,.35), f * f); gl_FragColor = vec4(c * f * 1.6, f); }`,
  });
  const flames = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), flameMat); m.rotation.y = (i / 3) * Math.PI; m.position.y = 0.48; flames.add(m); }
  flames.position.set(fire.x, fy, fire.z); group.add(flames);
  const light = new THREE.PointLight(0xff8a3c, 6, 9, 2); light.position.set(fire.x, fy + 0.7, fire.z); group.add(light);
  const dot = softDot(), smokeMat = new THREE.SpriteMaterial({ map: dot, color: 0x9a948c, transparent: true, depthWrite: false, opacity: 0 }), smoke = [];
  for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(smokeMat.clone()); s.userData.t = i / 18; group.add(s); smoke.push(s); }
  const emberGeo = new THREE.BufferGeometry(), EM = 26, ep = new Float32Array(EM * 3), eSeed = Array.from({ length: EM }, (_, i) => h01(i, 77));
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.035, map: dot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); group.add(embers);
  scene.add(group); let strength = 1;
  return {
    group,
    set strength(k) { strength = k; flames.visible = k > 0.02; light.visible = k > 0.02; embers.visible = k > 0.1; },
    get strength() { return strength; },
    dispose() { scene.remove(group); },
    update(t, dt) {
      light.intensity = strength * 5 + strength * Math.sin(t * 13) * 0.8 + Math.sin(t * 29 + 1) * 0.6 + Math.sin(t * 7.3) * 0.5;
      flames.scale.set(0.4 + strength * 0.6, (0.3 + strength * 0.7) * (1 + Math.sin(t * 9) * 0.06), 0.4 + strength * 0.6);
      for (const s of smoke) {
        const k = (s.userData.t = (s.userData.t + dt * 0.11) % 1), drift = k * k * 2.2;
        s.position.set(fire.x + drift * 0.9 + Math.sin(k * 9 + s.id) * 0.15, fy + 0.9 + k * 4.2, fire.z + drift * 0.3); s.scale.setScalar(0.35 + k * 2.4); s.material.opacity = Math.sin(k * Math.PI) * 0.22 * Math.max(strength, 0.25) * (0.3 + 0.7 * shared.day.value); s.material.color.setScalar(0.15 + 0.45 * shared.day.value);
      }
      for (let i = 0; i < EM; i++) { const k = (t * (0.35 + eSeed[i] * 0.4) + eSeed[i]) % 1; ep[i * 3] = fire.x + Math.sin(eSeed[i] * 40 + k * 6) * 0.25 * k; ep[i * 3 + 1] = fy + 0.3 + k * 2.4; ep[i * 3 + 2] = fire.z + Math.cos(eSeed[i] * 30 + k * 5) * 0.25 * k; }
      emberGeo.attributes.position.needsUpdate = true;
    },
  };
}

/** The morning camp: a stone-ringed fire with a spit, a bedroll, a log to sit on, and your pack. */
export function makeCamp(world, scene) {
  const { fire, roll, yaw } = world.camp, group = new THREE.Group(), stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture(), vertexColors: true, roughness: 0.9 });
  const bark = barkTexture('maple'), logMat = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95 }), charMat = new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 1 });
  const fy = fire.y;
  // Spit: two forked sticks and a crossbar.
  const side = V(Math.cos(yaw), 0, -Math.sin(yaw));
  for (const sgn of [-1, 1]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.95, 5), logMat); s.position.set(fire.x + side.x * 0.75 * sgn, fy + 0.45, fire.z + side.z * 0.75 * sgn); s.castShadow = true; group.add(s); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.7, 5), logMat); bar.position.set(fire.x, fy + 0.9, fire.z); bar.quaternion.setFromUnitVectors(V(0, 1, 0), side); group.add(bar);
  // Sitting log.
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.6, 10), logMat), back = V(Math.sin(yaw + Math.PI), 0, Math.cos(yaw + Math.PI));
  seat.position.set(fire.x + back.x * 1.5 + side.x * 0.3, world.groundAt(fire.x + back.x * 1.5, fire.z + back.z * 1.5) + 0.15, fire.z + back.z * 1.5 + side.z * 0.3); seat.quaternion.setFromUnitVectors(V(0, 1, 0), side); seat.castShadow = seat.receiveShadow = true; group.add(seat);

  // Bedroll, slept in: a rumpled blanket with a rolled pillow end.
  const bedMat = new THREE.MeshStandardMaterial({ map: woolTexture(), roughness: 1 }), bed = new THREE.BoxGeometry(0.85, 0.07, 1.95, 10, 1, 20), bp = bed.attributes.position;
  for (let k = 0; k < bp.count; k++) bp.setY(k, bp.getY(k) + Math.sin(bp.getX(k) * 9 + bp.getZ(k) * 4) * 0.02 + Math.sin(bp.getZ(k) * 7) * 0.012);
  bed.computeVertexNormals(); const bedM = new THREE.Mesh(bed, bedMat), pillow = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.8, 12), bedMat);
  pillow.rotation.z = Math.PI / 2; pillow.position.set(0, 0.1, -0.88); const rollG = new THREE.Group(); rollG.add(bedM, pillow); rollG.position.set(roll.x, roll.y + 0.04, roll.z); rollG.rotation.y = roll.yaw + Math.PI; bedM.receiveShadow = true; pillow.castShadow = true; group.add(rollG);

  // The pack: a leather rucksack with a flap, straps and a blanket strapped on top.
  const pack = makePackModel();
  const packAt = { x: roll.x + side.x * 0.75, z: roll.z + side.z * 0.75 }; pack.position.set(packAt.x, world.groundAt(packAt.x, packAt.z), packAt.z); pack.rotation.set(-0.25, roll.yaw + 0.6, 0); group.add(pack);

  scene.add(group); const hearth = makeFire(scene, fire);
  return {
    group, pack, fire, hearth,
    packAt: { ...packAt, y: world.groundAt(packAt.x, packAt.z) },
    takePack() { pack.visible = false; },
    update(t, dt) { hearth.update(t, dt); },
  };
}

/* ---------------- Herbs ---------------- */
const cyl = (r, h, rt = r) => new THREE.CylinderGeometry(rt, r, h, 5).translate(0, h / 2, 0);
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);

export function herbGeometry(kind) {
  const R = rng(hash(kind.length, kind.charCodeAt(0))), parts = [];
  const stem = 0x4a6a2a, leaf = 0x3d6324;
  if (kind === 'yarrow') for (let s = 0; s < 4; s++) {
    const x = (R() - 0.5) * 0.12, z = (R() - 0.5) * 0.12, h = 0.5 + R() * 0.25; parts.push([cyl(0.006, h, 0.004), stem, at(x, 0, z, (R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15)]);
    for (let l = 0; l < 4; l++) parts.push([new THREE.BoxGeometry(0.012, 0.004, 0.14), leaf, at(x, 0.05 + l * 0.1, z, 0.3, R() * 6.28, 0)]);
    for (let f = 0; f < 22; f++) { const a = R() * 6.28, r = Math.sqrt(R()) * 0.065; parts.push([ball(0.013, 0), f % 5 ? 0xece6d4 : 0xd8cfb6, at(x + Math.cos(a) * r, h + 0.01 - r * r * 3, z + Math.sin(a) * r)]); }
  }
  if (kind === 'thistle') {
    parts.push([cyl(0.012, 0.85, 0.007), stem]);
    for (let l = 0; l < 7; l++) parts.push([new THREE.ConeGeometry(0.035, 0.22, 3), leaf, at(0, 0.08 + l * 0.09, 0, Math.PI / 2 - 0.4, l * 2.4, 0)]);
    for (let f = 0; f < 3; f++) { const x = (f - 1) * 0.07, y = 0.82 + (f % 2) * 0.06; parts.push([ball(0.032, 1), 0x4d6a2c, at(x, y, 0)]); parts.push([cyl(0.028, 0.045, 0.036), 0x8e3f8c, at(x, y + 0.02, 0)]); }
  }
  if (kind === 'clover') for (let s = 0; s < 9; s++) {
    const x = (R() - 0.5) * 0.3, z = (R() - 0.5) * 0.3, h = 0.06 + R() * 0.12;
    for (let l = 0; l < 3; l++) { const a = l * 2.09 + R(); parts.push([new THREE.CylinderGeometry(0.018, 0.018, 0.003, 6), 0x4c7a2e, at(x + Math.cos(a) * 0.016, h * 0.6, z + Math.sin(a) * 0.016)]); }
    if (s % 2) { parts.push([cyl(0.003, h), stem, at(x, 0, z)]); parts.push([new THREE.CapsuleGeometry(0.012, 0.022, 2, 6), 0xc7a8a8, at(x, h + 0.01, z)]); }
  }
  if (kind === 'meadowsweet') for (let s = 0; s < 3; s++) {
    const x = (R() - 0.5) * 0.2, z = (R() - 0.5) * 0.2, h = 0.8 + R() * 0.3; parts.push([cyl(0.007, h, 0.005), 0x6a4a3a, at(x, 0, z)]);
    for (let l = 0; l < 3; l++) parts.push([new THREE.BoxGeometry(0.05, 0.004, 0.16), leaf, at(x, 0.15 + l * 0.18, z, 0.2, R() * 6.28, 0)]);
    for (let f = 0; f < 34; f++) parts.push([ball(0.012 + R() * 0.01, 0), f % 4 ? 0xf0ead0 : 0xe4dcba, at(x + (R() - 0.5) * 0.12, h - R() * 0.22, z + (R() - 0.5) * 0.12)]);
  }
  if (kind === 'mushroom') for (let s = 0; s < 3; s++) {
    const x = (R() - 0.5) * 0.2, z = (R() - 0.5) * 0.2, k = 0.7 + R() * 0.6;
    parts.push([cyl(0.012 * k, 0.06 * k, 0.01 * k), 0xeee8dc, at(x, 0, z)]);
    parts.push([new THREE.SphereGeometry(0.05 * k, 12, 6, 0, 6.28, 0, 1.25), 0xe8dfcc, at(x, 0.055 * k, z, 0, 0, 0, V(1, 0.7, 1))]);
    parts.push([new THREE.CircleGeometry(0.047 * k, 12), 0x6a4c3c, at(x, 0.068 * k, z, Math.PI / 2)]);
  }
  if (kind === 'keys') {
    parts.push([cyl(0.008, 0.35, 0.004), 0x5a4632, at(0, 0.01, 0, Math.PI / 2, 0.4, 0)]);
    for (let s = 0; s < 5; s++) { const x = (R() - 0.5) * 0.3, z = (R() - 0.5) * 0.3, a = R() * 6.28; for (const w of [-1, 1]) parts.push([new THREE.SphereGeometry(0.03, 6, 4), 0xa48a5a, at(x + Math.cos(a + w * 0.4) * 0.03, 0.012, z + Math.sin(a + w * 0.4) * 0.03, 0, -a - w * 0.4, 0, V(1.4, 0.15, 0.45))]); }
  }
  if (kind === 'marigold') for (let s = 0; s < 5; s++) {
    const x = (R() - 0.5) * 0.3, z = (R() - 0.5) * 0.3, h = 0.15 + R() * 0.15;
    for (let l = 0; l < 3; l++) parts.push([new THREE.CylinderGeometry(0.05, 0.05, 0.004, 10), 0x2e5a22, at(x + (R() - 0.5) * 0.1, 0.06 + l * 0.03, z + (R() - 0.5) * 0.1, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4)]);
    parts.push([cyl(0.004, h), stem, at(x, 0, z)]);
    for (let p = 0; p < 5; p++) { const a = p * 1.256; parts.push([new THREE.SphereGeometry(0.018, 6, 4), 0xf2c21a, at(x + Math.cos(a) * 0.018, h + 0.01, z + Math.sin(a) * 0.018, 0, 0, 0, V(1, 0.4, 1))]); }
  }
  if (kind === 'resin') { // amber beads weeping from a scar of bark at the foot of a pine
    parts.push([new THREE.BoxGeometry(0.2, 0.32, 0.03), 0x5a4030, at(0, 0.25, 0, 0, 0, 0.05)]);
    for (let b = 0; b < 7; b++) parts.push([ball(0.016 + R() * 0.014, 1), b % 3 ? 0xd88a1a : 0xf0b040, at((R() - 0.5) * 0.15, 0.12 + R() * 0.3, 0.025)]);
  }
  if (kind === 'bilberry') for (let s = 0; s < 6; s++) {
    const x = (R() - 0.5) * 0.4, z = (R() - 0.5) * 0.4, h = 0.18 + R() * 0.15;
    parts.push([cyl(0.004, h), 0x4a6a2a, at(x, 0, z, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4)]);
    for (let l = 0; l < 6; l++) parts.push([new THREE.BoxGeometry(0.025, 0.003, 0.015), 0x3e6a26, at(x + (R() - 0.5) * 0.08, h * (0.3 + R() * 0.7), z + (R() - 0.5) * 0.08, 0, R() * 6.28, 0)]);
    for (let b = 0; b < 3; b++) parts.push([ball(0.008, 0), 0x22264a, at(x + (R() - 0.5) * 0.06, h * (0.3 + R() * 0.5), z + (R() - 0.5) * 0.06)]);
  }
  if (kind === 'deadwood') { // a fallen bough, bark gone silver-grey, with a few broken sticks around it
    const l = 1.3 + R() * 0.6, r = 0.05 + R() * 0.025, a = R() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
    parts.push([new THREE.CylinderGeometry(r * 0.6, r, l, 7), 0x8a7d6a, at(0, r * 0.9, 0, Math.PI / 2, a, 0)]);
    for (let b = 0; b < 3; b++) { const t = (R() - 0.3) * l * 0.6, bl = 0.35 + R() * 0.4; parts.push([new THREE.CylinderGeometry(r * 0.2, r * 0.4, bl, 5), 0x7d705d, at(sa * t + ca * bl * 0.3 * (b % 2 ? 1 : -1), r + 0.04, ca * t - sa * bl * 0.3 * (b % 2 ? 1 : -1), Math.PI / 2, a + (b % 2 ? 0.9 : -0.9), 0)]); }
    for (let s = 0; s < 4; s++) { const sl = 0.3 + R() * 0.4, sr = 0.012 + R() * 0.012; parts.push([new THREE.CylinderGeometry(sr * 0.7, sr, sl, 5), s % 2 ? 0x6e604e : 0x948672, at((R() - 0.5) * 0.9, sr, (R() - 0.5) * 0.9, Math.PI / 2, R() * 6.28, 0)]); }
  }
  if (kind === 'blackberry') {
    for (let c = 0; c < 7; c++) { const a = (c / 7) * 6.28 + R(), r = 0.45 + R() * 0.25; const curve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(Math.cos(a) * r * 0.4, 0.75 + R() * 0.2, Math.sin(a) * r * 0.4), V(Math.cos(a) * r, 0.15, Math.sin(a) * r)); parts.push([new THREE.TubeGeometry(curve, 8, 0.01, 4), 0x5c3a3a]);
      for (let l = 0; l < 7; l++) { const p = curve.getPoint(0.2 + l * 0.11); parts.push([new THREE.BoxGeometry(0.11, 0.008, 0.08), 0x2f5022, at(p.x, p.y + 0.02, p.z, R() - 0.5, R() * 6.28, R() - 0.5)]); if (l % 2) for (let b = 0; b < 3; b++) parts.push([ball(0.011, 0), b ? 0x1c0f1c : 0x5a1626, at(p.x + (R() - 0.5) * 0.05, p.y - 0.02, p.z + (R() - 0.5) * 0.05)]); }
    }
  }
  return merge(parts);
}

/** Herbs as instanced meshes per kind; picking one hides its instance. */
export function makeHerbs(world, scene) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xfff2c0, emissiveIntensity: 0 });
  const kinds = [...new Set(world.herbs.map((h) => h.kind))], index = new Map(), meshes = {};
  for (const kind of kinds) {
    const list = world.herbs.filter((h) => h.kind === kind), mesh = new THREE.InstancedMesh(herbGeometry(kind), mat, list.length);
    list.forEach((h, i) => { mesh.setMatrixAt(i, at(h.x, h.y - 0.02, h.z, 0, h.yaw, 0, 0.85 + h01(i, 5) * 0.4)); index.set(h.id, { mesh, i, h }); });
    mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); meshes[kind] = mesh;
  }
  const gone = new Map(), zero = new THREE.Matrix4().makeScale(0, 0, 0), place = (e) => at(e.h.x, e.h.y - 0.02, e.h.z, 0, e.h.yaw, 0, 0.85 + h01(e.i, 5) * 0.4);
  return {
    gone, // id → when it was picked (ms)
    remove(id, when = Date.now()) { const e = index.get(id); if (!e || gone.has(id)) return; gone.set(id, when); e.mesh.setMatrixAt(e.i, zero); e.mesh.instanceMatrix.needsUpdate = true; },
    restore(id) { const e = index.get(id); if (!e || !gone.has(id)) return; gone.delete(id); e.mesh.setMatrixAt(e.i, place(e)); e.mesh.instanceMatrix.needsUpdate = true; },
    nearest(x, z, r = 2.2) { let best = null, bd = r; for (const h of world.herbs) { if (gone.has(h.id)) continue; const d = Math.hypot(h.x - x, h.z - z); if (d < bd) { bd = d; best = h; } } return best; },
    owl(on, t) { mat.emissiveIntensity = on ? 0.18 + Math.sin(t * 2.5) * 0.08 : 0; },
  };
}

/** Part contract: attach(scene, { world }) → { camp, herbs, update(dt), dispose() }. Camp, rocks, standing stones, herbs. */
export function attach(scene, { world } = {}) {
  const before = new Set(scene.children), camp = makeCamp(world, scene), herbs = makeHerbs(world, scene); makeRocks(world, scene); let t = 0;
  return { camp, herbs, update(dt) { t += dt; shared.time.value = t; camp.update(t, dt); }, dispose() { for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o); } };
}

/** Ground cover from world.decor: ferns, heather and reeds, swaying a little. Not pickable. */
export function decorGeometry(kind) {
  const R = rng(hash(kind.length * 7, kind.charCodeAt(1))), parts = [];
  if (kind === 'fern') for (let f = 0; f < 9; f++) { // arching fronds of paired pinnae
    const a = (f / 9) * 6.28 + R() * 0.4, len = 0.55 + R() * 0.35, curve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(Math.cos(a) * len * 0.35, len * 0.75, Math.sin(a) * len * 0.35), V(Math.cos(a) * len, len * 0.25, Math.sin(a) * len));
    parts.push([new THREE.TubeGeometry(curve, 6, 0.005, 3), 0x3c5a22]);
    for (let k = 1; k < 9; k++) { const t = k / 9, p = curve.getPoint(t), w = 0.13 * (1 - t * 0.8); for (const sd of [-1, 1]) parts.push([new THREE.BoxGeometry(w, 0.003, 0.022), k % 2 ? 0x3f6e26 : 0x4a7a2c, at(p.x - Math.sin(a) * w * 0.5 * sd, p.y, p.z + Math.cos(a) * w * 0.5 * sd, 0, -a + Math.PI / 2, -0.3 * sd)]); }
  }
  if (kind === 'heather') for (let s = 0; s < 14; s++) { // a low woody mound with purple flower spikes
    const x = (R() - 0.5) * 0.6, z = (R() - 0.5) * 0.6, h = 0.18 + R() * 0.22;
    parts.push([new THREE.ConeGeometry(0.06, h, 5), R() < 0.5 ? 0x3a4a26 : 0x4a4a2a, at(x, h / 2, z)]);
    parts.push([new THREE.CylinderGeometry(0.018, 0.03, h * 0.5, 5), R() < 0.7 ? 0x8a4a8a : 0xa86aa0, at(x, h * 0.85, z)]);
  }
  if (kind === 'reeds') for (let s = 0; s < 18; s++) {
    const x = (R() - 0.5) * 0.5, z = (R() - 0.5) * 0.5, h = 1.1 + R() * 0.9;
    parts.push([new THREE.CylinderGeometry(0.004, 0.009, h, 4).translate(0, h / 2, 0), R() < 0.5 ? 0x6a7a3a : 0x7a8a46, at(x, 0, z, (R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15)]);
    if (s % 3 === 0) parts.push([new THREE.CapsuleGeometry(0.014, 0.12, 2, 5), 0x4a3424, at(x, h - 0.08, z)]);
  }
  return merge(parts);
}

export function makeDecor(world, scene) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => { s.uniforms.uTime = shared.time; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
    #else
      float ph = 0.;
    #endif
    float k = max(position.y, 0.); transformed.x += sin(uTime * 1.6 + ph) * .06 * k * k; transformed.z += cos(uTime * 1.3 + ph) * .04 * k * k;`); };
  const group = new THREE.Group();
  for (const kind of ['fern', 'heather', 'reeds']) {
    const list = world.decor.filter((d) => d.kind === kind); if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(decorGeometry(kind), mat, list.length);
    list.forEach((d, i) => mesh.setMatrixAt(i, at(d.x, d.y - 0.02, d.z, 0, d.yaw, 0, d.s)));
    mesh.receiveShadow = true; mesh.castShadow = kind !== 'heather'; group.add(mesh);
  }
  scene.add(group); return group;
}
