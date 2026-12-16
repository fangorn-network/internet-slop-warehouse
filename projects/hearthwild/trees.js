// SPDX-License-Identifier: CC0-1.0
// Procedural broadleaf trees: a branching skeleton grown from a seed, bark tubes, leaf-cluster cards whose normals
// point out of the crown (so a tree shades like a volume, not a pile of planes), and wind in the vertex shader.
import * as THREE from 'three';
import { rng } from '../../parts/worldgen.js';
import { barkTexture, leafCard } from './tex.js';
import { shared } from './land.js';

const SPECIES = {
  sycamore: { trunk: 6.2, radius: 0.4, limbs: 3, limbLen: 7.5, angle: 0.62, ratio: 0.66, depth: 3, up: 0.1, gnarl: 0.32, lateral: 0.55, card: 2.4, cards: 3 },
  maple: { trunk: 2.8, radius: 0.34, limbs: 4, limbLen: 5.6, angle: 0.72, ratio: 0.68, depth: 3, up: 0.07, gnarl: 0.42, lateral: 0.7, card: 1.9, cards: 3 },
  shrub: { trunk: 0, radius: 0.06, limbs: 6, limbLen: 2.1, angle: 0.5, ratio: 0.6, depth: 2, up: 0.12, gnarl: 0.55, lateral: 0.6, card: 1.05, cards: 3 },
  birch: { trunk: 5.5, radius: 0.17, limbs: 4, limbLen: 4.2, angle: 0.42, ratio: 0.62, depth: 3, up: 0.16, gnarl: 0.25, lateral: 0.55, card: 1.25, cards: 3 },
  pine: { trunk: 10.5, radius: 0.3, limbs: 5, limbLen: 3.6, angle: 0.95, ratio: 0.6, depth: 2, up: 0.2, gnarl: 0.3, lateral: 0.7, card: 2.5, cards: 5 },
  spruce: { conical: true, height: 15, radius: 0.28, card: 1.9 },
};

function grow(species, seed) {
  const S = SPECIES[species], R = rng(seed), branches = [], leaves = [];
  const perp = (d) => { const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); return a.cross(d).normalize(); };
  const child = (d, angle, spin) => { const ax = perp(d).applyAxisAngle(d, spin); return d.clone().applyAxisAngle(ax, angle).normalize(); };
  let golden = R() * 6.28;
  function branch(start, dir, len, rad, depth) {
    const n = depth === 0 ? 5 : 4, nodes = [{ p: start.clone(), r: rad }];
    let p = start.clone(), d = dir.clone();
    for (let i = 1; i <= n; i++) {
      d.x += (R() - 0.5) * S.gnarl; d.z += (R() - 0.5) * S.gnarl; d.y += (R() - 0.5) * S.gnarl * 0.4 + S.up * (depth ? 1 : 0.2);
      if (depth >= 2) d.y -= 0.06 * depth; // fine twigs droop
      d.normalize(); p = p.clone().addScaledVector(d, len / n);
      const r = rad * (1 - (i / n) * (depth === 0 ? 0.35 : 0.7)); nodes.push({ p, r });
      if (depth < S.depth && depth > 0 && i < n && R() < S.lateral) branch(p, child(d, S.angle * (0.7 + R() * 0.6), (golden += 2.4)), len * S.ratio * (0.6 + R() * 0.4), r * 0.62, depth + 1);
      if (depth === S.depth) for (let c = 0; c < S.cards; c++) if (i >= 2 || R() < 0.4) leaves.push(p.clone().add(new THREE.Vector3((R() - 0.5) * 0.9, (R() - 0.3) * 0.6, (R() - 0.5) * 0.9)));
    }
    branches.push({ nodes, depth });
    if (depth < S.depth) {
      const kids = depth === 0 ? S.limbs : 2 + (R() < 0.5 ? 1 : 0), end = nodes.at(-1);
      for (let k = 0; k < kids; k++) {
        const a = depth === 0 ? S.angle * (0.6 + R() * 0.6) : S.angle * (0.5 + R() * 0.7);
        branch(end.p, child(d, a, (golden += 2.4)), (depth === 0 ? S.limbLen : len * S.ratio) * (0.75 + R() * 0.45), end.r * (depth === 0 ? 0.72 : 0.68), depth + 1);
      }
    } else for (let c = 0; c < 2; c++) leaves.push(nodes.at(-1).p.clone().add(new THREE.Vector3((R() - 0.5) * 0.6, R() * 0.4, (R() - 0.5) * 0.6)));
  }
  if (S.conical) {
    const H = S.height * (0.85 + R() * 0.3), trunk = [];
    for (let i = 0; i <= 10; i++) trunk.push({ p: new THREE.Vector3((R() - 0.5) * 0.05, -0.3 + (i / 10) * H, (R() - 0.5) * 0.05), r: S.radius * (1 - i / 10 * 0.9) });
    branches.push({ nodes: trunk, depth: 0 });
    for (let y = 1.6; y < H - 0.6; y += 0.55 + R() * 0.25) {
      const len = (1 - y / H) * 3.8 + 0.4, whorl = 4 + ((R() * 2) | 0), spin = R() * 6.28;
      for (let k = 0; k < whorl; k++) {
        const a = spin + (k / whorl) * 6.28, dir = new THREE.Vector3(Math.cos(a), -0.12 - R() * 0.15, Math.sin(a)).normalize(), start = new THREE.Vector3(0, y, 0), nodes = [{ p: start, r: 0.045 * (1 - y / H) + 0.015 }];
        const end = start.clone().addScaledVector(dir, len); end.y -= len * 0.15; nodes.push({ p: start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, len * 0.04, 0)), r: nodes[0].r * 0.6 }, { p: end, r: 0.008 });
        branches.push({ nodes, depth: 3 });
        for (let c = 0; c < Math.ceil(len / 0.55); c++) leaves.push(start.clone().lerp(end, 0.25 + (c / Math.ceil(len / 0.55)) * 0.7).add(new THREE.Vector3((R() - 0.5) * 0.3, (R() - 0.3) * 0.25, (R() - 0.5) * 0.3)));
      }
    }
    for (let c = 0; c < 3; c++) leaves.push(new THREE.Vector3(0, H - 0.4 + c * 0.25, 0));
    return { branches, leaves, R };
  }
  if (species === 'shrub') for (let s = 0; s < S.limbs; s++) { const a = (s / S.limbs) * 6.28 + R(); branch(new THREE.Vector3(Math.cos(a) * 0.15, -0.1, Math.sin(a) * 0.15), new THREE.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(), S.limbLen * (0.7 + R() * 0.5), S.radius, 1); }
  else branch(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3((R() - 0.5) * 0.1, 1, (R() - 0.5) * 0.1).normalize(), S.trunk, S.radius, 0);
  return { branches, leaves, R };
}

function barkGeometry(branches) {
  const P = [], N = [], U = [], I = [];
  for (const { nodes, depth } of branches) {
    const sides = [10, 7, 5, 3][Math.min(3, depth)], base = P.length / 3; let v = 0;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i], b = nodes[Math.min(i + 1, nodes.length - 1)], c = nodes[Math.max(i - 1, 0)];
      const t = b.p.clone().sub(c.p).normalize(), n1 = (Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).cross(t).normalize(), n2 = t.clone().cross(n1);
      if (i) v += a.p.distanceTo(nodes[i - 1].p) / (a.r * 6.28 * 1.5);
      for (let s = 0; s <= sides; s++) {
        const ang = (s / sides) * Math.PI * 2, nx = n1.x * Math.cos(ang) + n2.x * Math.sin(ang), ny = n1.y * Math.cos(ang) + n2.y * Math.sin(ang), nz = n1.z * Math.cos(ang) + n2.z * Math.sin(ang);
        const flare = depth === 0 && i === 0 ? 1.5 : 1; // root flare
        P.push(a.p.x + nx * a.r * flare, a.p.y + ny * a.r * flare, a.p.z + nz * a.r * flare); N.push(nx, ny, nz); U.push(s / sides, v);
      }
    }
    for (let i = 0; i < nodes.length - 1; i++) for (let s = 0; s < sides; s++) { const a = base + i * (sides + 1) + s, b = a + sides + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return g;
}

function leafGeometry(leaves, size, R) {
  const P = [], N = [], U = [], I = [], centre = leaves.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(leaves.length || 1);
  centre.y -= 1; // normals point out and a little up, like a dome
  for (const p of leaves) {
    const s = size * (0.75 + R() * 0.5), out = p.clone().sub(centre).normalize();
    const n = out.clone().add(new THREE.Vector3((R() - 0.5) * 1.6, (R() - 0.2) * 1.2, (R() - 0.5) * 1.6)).normalize(), t = new THREE.Vector3(0, 1, 0).cross(n).normalize(); if (t.lengthSq() < 0.01) t.set(1, 0, 0);
    const b = n.clone().cross(t), base = P.length / 3, rot = R() * 6.28, ct = Math.cos(rot), st = Math.sin(rot);
    const T = t.clone().multiplyScalar(ct).addScaledVector(b, st), B = b.clone().multiplyScalar(ct).addScaledVector(t, -st);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = p.clone().addScaledVector(T, (u - 0.5) * s).addScaledVector(B, (v - 0.5) * s); P.push(q.x, q.y, q.z); N.push(out.x, out.y, out.z); U.push(u, v); }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return g;
}

function windy(mat, leaf) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .11;
      #else
        float ph = 0.;
      #endif
      float hy = max(position.y - 1.2, 0.);
      float sw = (sin(uTime * .8 + ph) * .6 + sin(uTime * 1.9 + ph * 1.7) * .25) * .0022 * hy * hy;
      transformed.x += sw; transformed.z += sw * .6 * sin(ph * 3.);
      ${leaf ? 'transformed += normal * sin(uTime * 4.7 + position.x * 2.3 + position.z * 1.9 + ph) * .05 * min(hy, 1.);' : ''}`);
    if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;');
  };
}

const VARIANTS = 4;

/** All trees of the world as distance-culled instanced meshes, plus near shadow casters. */
export function makeTrees(world, scene) {
  const out = [], meshes = [];
  for (const species of Object.keys(SPECIES)) {
    const bark = barkTexture(species === 'shrub' ? 'maple' : species === 'spruce' ? 'pine' : species), leafTex = leafCard(species);
    bark.repeat.set(1, 1);
    const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.72 });
    windy(barkMat, false); windy(leafMat, true);
    const shadowBark = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), shadowLeaf = new THREE.MeshBasicMaterial({ map: leafTex, alphaTest: 0.42, colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    for (let v = 0; v < VARIANTS; v++) {
      const list = world.trees.filter((t) => t.species === species && t.variant === v);
      if (!list.length) continue;
      const { branches, leaves, R } = grow(species, 1000 + v * 7919 + species.length * 31);
      // Far trees use a light version: only the big limbs, and every third leaf card, grown larger to fill the crown.
      const lodBranches = branches.filter((b) => b.depth <= (SPECIES[species].conical ? 0 : 1)), lodLeaves = leaves.filter((_, i) => i % 3 === 0);
      const parts = [[barkGeometry(branches), barkGeometry(lodBranches), barkMat, shadowBark], [leafGeometry(leaves, SPECIES[species].card, R), leafGeometry(lodLeaves, SPECIES[species].card * 1.6, R), leafMat, shadowLeaf]];
      for (const [geo, lodGeo, mat, smat] of parts) {
        const main = new THREE.InstancedMesh(geo, mat, list.length), lod = new THREE.InstancedMesh(lodGeo, mat, list.length), caster = new THREE.InstancedMesh(geo, smat, list.length);
        main.receiveShadow = lod.receiveShadow = true; main.frustumCulled = lod.frustumCulled = caster.frustumCulled = false; caster.castShadow = true;
        scene.add(main, lod, caster); meshes.push({ main, lod, caster, list, tall: SPECIES[species].conical || species === 'pine' ? 1.4 : 1 });
      }
    }
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), p = new THREE.Vector3();
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere(), pv = new THREE.Matrix4();
  let wait = 0;
  return {
    meshes,
    update(dt, camera, far = 300, shadowR = 52) {
      if ((wait -= dt) > 0) return; wait = 0.2;
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      const cx = camera.position.x, cz = camera.position.z;
      for (const { main, lod, caster, list, tall } of meshes) {
        let a = 0, b = 0, c = 0;
        for (const t of list) {
          const d = Math.hypot(t.x - cx, t.z - cz);
          if (d > far + 20) continue;
          m.compose(p.set(t.x, t.y - 0.1, t.z), q.setFromAxisAngle(up, t.yaw), s.setScalar(t.scale));
          sphere.center.set(t.x, t.y + 7 * t.scale * tall, t.z); sphere.radius = 11 * t.scale * tall;
          if (d < shadowR) caster.setMatrixAt(b++, m);
          if (frustum.intersectsSphere(sphere)) (d < 80 ? main.setMatrixAt(a++, m) : lod.setMatrixAt(c++, m));
        }
        main.count = a; lod.count = c; caster.count = b; main.instanceMatrix.needsUpdate = lod.instanceMatrix.needsUpdate = caster.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/** One tree as a plain Group (bark + leaves), for export or hand placement. species: maple | sycamore | shrub. */
export function makeTreeModel(species = 'maple', variant = 0) {
  const S = SPECIES[species], { branches, leaves, R } = grow(species, 1000 + variant * 7919 + species.length * 31), g = new THREE.Group();
  const bark = new THREE.Mesh(barkGeometry(branches), new THREE.MeshStandardMaterial({ map: barkTexture(species === 'shrub' ? 'maple' : species), roughness: 0.95 }));
  const leaf = new THREE.Mesh(leafGeometry(leaves, S.card, R), new THREE.MeshStandardMaterial({ map: leafCard(species), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72 }));
  bark.name = `${species}-bark`; leaf.name = `${species}-leaves`; g.name = species; g.add(bark, leaf); return g;
}

/** Part contract: attach(scene, { world }) → { update(dt, camera), dispose() }. Needs world.trees [{ x, y, z, species, variant, scale, yaw }]. */
export function attach(scene, { world } = {}) {
  const before = new Set(scene.children), t = makeTrees(world, scene);
  return { update(dt, camera) { shared.time.value += dt; t.update(dt, camera); }, dispose() { for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o); } };
}
