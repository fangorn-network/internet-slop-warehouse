// projects/hearthwild/trees.js
import * as THREE4 from "three";

// parts/worldgen.js
function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s += 1831565813;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash(...ints) {
  let h = 2166136261;
  for (const n of ints) {
    h = Math.imul(h ^ (n | 0), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 739982445);
    h ^= h >>> 12;
  }
  return h >>> 0;
}
function withRotations(tiles) {
  return tiles.flatMap((t) => {
    if (!t.rotate) return [t];
    if (!Array.isArray(t.sockets)) throw Error(`Tile ${t.id}: rotate needs sockets`);
    const out = [], seen = /* @__PURE__ */ new Set();
    for (let r = 0; r < 4; r++) {
      const sockets = [0, 1, 2, 3].map((d) => t.sockets[(d + 4 - r) % 4]).concat(t.sockets.slice(4).map((s) => String(s).replaceAll("%", r))), key = sockets.join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...t, id: r ? `${t.id}@${r}` : t.id, base: t.id, rotation: r, sockets });
    }
    return out;
  });
}

// projects/hearthwild/tex.js
import * as THREE from "three";
var h01 = (...a) => hash(...a) / 4294967296;
function tnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const c = (a, b) => h01(seed, ((xi + a) % period + period) % period, ((yi + b) % period + period) % period);
  return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
}
function tfbm(x, y, period, seed, oct = 4) {
  let s = 0, a = 1, n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * tnoise(x, y, period, seed + o * 31);
    n += a;
    a *= 0.5;
    x *= 2;
    y *= 2;
    period *= 2;
  }
  return s / n;
}
function canvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
function toTexture(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function paint(w, h, fn) {
  const c = canvas(w, h), g = c.getContext("2d"), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b, a = 255] = fn(x / w, y / h, x, y), o = (y * w + x) * 4;
    img.data[o] = r;
    img.data[o + 1] = gg;
    img.data[o + 2] = b;
    img.data[o + 3] = a;
  }
  g.putImageData(img, 0, 0);
  return c;
}
var mix = (a, b, t) => a + (b - a) * t;
var smooth01 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var mix3 = (A, B, t) => [mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)];
function barkTexture(species) {
  const c = paint(256, 512, (u, v) => {
    if (species === "sycamore") {
      const a = tfbm(u * 4, v * 6, 4, 41), b = tfbm(u * 7, v * 9, 7, 42), d = tnoise(u * 60, v * 80, 60, 43);
      let col = [150, 144, 122];
      if (a > 0.47) col = mix3(col, [104, 100, 76], Math.min(1, (a - 0.47) * 8));
      if (b > 0.6) col = mix3(col, [150, 140, 120], Math.min(1, (b - 0.6) * 8));
      return col.map((x) => x * (0.88 + d * 0.16));
    }
    if (species === "birch") {
      const n2 = tnoise(u * 30, v * 50, 30, 61), band = tnoise(u * 3, v * 40, 3, 62), blot = tfbm(u * 5, v * 7, 5, 63);
      let col = [228, 224, 214];
      if (band > 0.78) col = mix3(col, [40, 36, 32], Math.min(1, (band - 0.78) * 8) * (0.5 + 0.5 * tnoise(u * 12, v * 4, 12, 64)));
      if (blot > 0.66) col = mix3(col, [52, 46, 40], Math.min(1, (blot - 0.66) * 6));
      return col.map((x) => x * (0.92 + n2 * 0.1));
    }
    if (species === "pine") {
      const plate = tfbm(u * 6, v * 10, 6, 71), crack = Math.abs(Math.sin((u + tfbm(u * 4, v * 3, 4, 72) * 0.4) * Math.PI * 7)), n2 = tnoise(u * 50, v * 70, 50, 73);
      const lowCol = mix3([62, 50, 42], [118, 100, 84], plate), highCol = mix3([168, 96, 56], [206, 132, 80], plate);
      return mix3(lowCol, highCol, smooth01(0.45, 0.7, tfbm(u * 2, v * 3, 2, 74, 3))).map((x) => x * (0.75 + Math.pow(crack, 0.3) * 0.25 + n2 * 0.08));
    }
    const furrow = Math.abs(Math.sin((u + tfbm(u * 3, v * 2, 3, 51) * 0.35) * Math.PI * 9)), n = tnoise(u * 40, v * 60, 40, 52);
    const ridge = Math.pow(furrow, 0.35);
    return mix3([42, 36, 30], [112, 104, 94], ridge * (0.75 + n * 0.25));
  });
  return toTexture(c);
}
function leafPath(g, size, lobes) {
  g.beginPath();
  if (!lobes) {
    g.ellipse(0, -size * 0.5, size * 0.28, size * 0.5, 0, 0, 7);
    return;
  }
  const tips = lobes, spread = 1.9;
  for (let k = 0; k <= tips * 2; k++) {
    const t = k / (tips * 2), a = -Math.PI / 2 - spread / 2 + t * spread + (k % 2 ? 0 : 0), isTip = k % 2 === 0;
    const centre = 1 - Math.abs(t - 0.5) * 1.1, r = isTip ? size * (0.55 + centre * 0.45) : size * 0.32;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    k ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.lineTo(size * 0.12, size * 0.08);
  g.lineTo(-size * 0.12, size * 0.08);
  g.closePath();
}
function leafCard(species) {
  const S = 512, c = canvas(S), g = c.getContext("2d");
  if (species === "pine" || species === "spruce") {
    const dark = species === "spruce";
    g.lineCap = "round";
    for (let t3 = 0; t3 < (dark ? 18 : 13); t3++) {
      const x0 = S * (0.15 + h01(81, t3) * 0.7), y0 = S * (0.2 + h01(82, t3) * 0.7), a = -Math.PI / 2 + (h01(83, t3) - 0.5) * 2, len = S * (0.25 + h01(84, t3) * 0.25);
      g.save();
      g.translate(x0 + Math.cos(a) * len * 0.5, y0 + Math.sin(a) * len * 0.5);
      g.rotate(a);
      g.fillStyle = dark ? "rgb(30,58,40)" : "rgb(50,82,46)";
      g.beginPath();
      g.ellipse(0, 0, len * 0.55, dark ? 16 : 22, 0, 0, 7);
      g.fill();
      g.restore();
      g.strokeStyle = "rgb(80,58,40)";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
      g.stroke();
      for (let k = 0; k < 70; k++) {
        const f = k / 70, px = x0 + Math.cos(a) * len * f, py = y0 + Math.sin(a) * len * f, side = k % 2 ? 1 : -1, na = a + side * (dark ? 0.9 : 0.55) + (h01(85, t3, k) - 0.5) * 0.4, nl = (dark ? 24 : 36) * (1 - f * 0.4);
        const sh = 0.7 + h01(86, t3, k) * 0.5;
        g.strokeStyle = dark ? `rgb(${28 * sh},${58 * sh},${40 * sh})` : `rgb(${52 * sh},${86 * sh},${48 * sh})`;
        g.lineWidth = dark ? 3.5 : 3;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl);
        g.stroke();
      }
    }
    const t2 = toTexture(c, { repeat: false });
    t2.generateMipmaps = true;
    return t2;
  }
  const spec = { maple: { n: 120, size: 34, lobes: 5, hue: [62, 98, 34], var: 26 }, sycamore: { n: 80, size: 44, lobes: 5, hue: [92, 122, 46], var: 30 }, shrub: { n: 260, size: 15, lobes: 0, hue: [46, 78, 30], var: 22 }, birch: { n: 190, size: 17, lobes: 0, hue: [96, 136, 52], var: 30 } }[species];
  g.strokeStyle = "rgb(72,58,40)";
  g.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    g.lineWidth = 3 - i * 0.2;
    g.beginPath();
    g.moveTo(S / 2, S);
    g.quadraticCurveTo(S * (0.2 + h01(61, i) * 0.6), S * 0.6, S * (0.08 + h01(62, i) * 0.84), S * (0.06 + h01(63, i) * 0.5));
    g.stroke();
  }
  for (let i = 0; i < spec.n; i++) {
    const a = h01(64, species.length, i) * Math.PI * 2, r = Math.sqrt(h01(65, species.length, i)) * S * 0.42, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.95;
    const sz = spec.size * (0.7 + h01(66, i) * 0.6), shade = 0.72 + h01(67, i) * 0.5, sun = h01(68, i) < 0.25 ? 1.18 : 1, v = (h01(69, i) - 0.5) * spec.var;
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2 + (h01(70, i) - 0.5) * 1.2);
    leafPath(g, sz, spec.lobes);
    const [R, G, B] = spec.hue;
    g.fillStyle = `rgb(${(R + v) * shade * sun},${(G + v * 0.6) * shade * sun},${(B + v * 0.3) * shade})`;
    g.fill();
    g.strokeStyle = `rgba(30,40,14,0.35)`;
    g.lineWidth = 1;
    g.stroke();
    g.strokeStyle = `rgba(220,230,170,0.18)`;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -sz * 0.8);
    g.stroke();
    g.restore();
  }
  const t = toTexture(c, { repeat: false });
  t.generateMipmaps = true;
  return t;
}

// projects/hearthwild/land.js
import * as THREE3 from "three";

// projects/hearthwild/world.js
var CELL = 24;
var N = 30;
var SIZE = CELL * N;
var HALF = SIZE / 2;
var RES = 720;
var STEP = SIZE / RES;
var HRES = 480;
var HSTEP = SIZE / HRES;
var BRES = 360;
var BSTEP = SIZE / BRES;
var BG = 4;
var REGION = SIZE / BG;
var TILES = withRotations([
  { id: "meadow", sockets: ["g", "g", "g", "g"], weight: 10 },
  { id: "straight", sockets: ["p", "g", "p", "g"], weight: 3, rotate: true },
  { id: "bend", sockets: ["p", "p", "g", "g"], weight: 2.2, rotate: true },
  { id: "fork", sockets: ["p", "p", "p", "g"], weight: 0.4, rotate: true },
  { id: "end", sockets: ["p", "g", "g", "g"], weight: 0.15, rotate: true },
  { id: "camp", sockets: ["p", "g", "g", "g"], weight: 1e-6, rotate: true },
  { id: "pond", sockets: ["g", "g", "g", "g"], weight: 0.35 },
  { id: "stones", sockets: ["g", "g", "g", "g"], weight: 0.12 }
]);
var BY = new Map(TILES.map((t) => [t.id, t]));
var CAMP_CELL = { x: 5, y: 22 };
var campIndex = CAMP_CELL.y * N + CAMP_CELL.x;

// projects/hearthwild/hamlet.js
import * as THREE2 from "three";

// projects/hearthwild/land.js
var WIND = new THREE3.Vector2(1, 0.35).normalize();
var shared = { time: { value: 0 }, cam: { value: new THREE3.Vector3() }, day: { value: 1 } };

// projects/hearthwild/trees.js
var SPECIES = {
  sycamore: { trunk: 6.2, radius: 0.4, limbs: 3, limbLen: 7.5, angle: 0.62, ratio: 0.66, depth: 3, up: 0.1, gnarl: 0.32, lateral: 0.55, card: 2.4, cards: 3 },
  maple: { trunk: 2.8, radius: 0.34, limbs: 4, limbLen: 5.6, angle: 0.72, ratio: 0.68, depth: 3, up: 0.07, gnarl: 0.42, lateral: 0.7, card: 1.9, cards: 3 },
  shrub: { trunk: 0, radius: 0.06, limbs: 6, limbLen: 2.1, angle: 0.5, ratio: 0.6, depth: 2, up: 0.12, gnarl: 0.55, lateral: 0.6, card: 1.05, cards: 3 },
  birch: { trunk: 5.5, radius: 0.17, limbs: 4, limbLen: 4.2, angle: 0.42, ratio: 0.62, depth: 3, up: 0.16, gnarl: 0.25, lateral: 0.55, card: 1.25, cards: 3 },
  pine: { trunk: 10.5, radius: 0.3, limbs: 5, limbLen: 3.6, angle: 0.95, ratio: 0.6, depth: 2, up: 0.2, gnarl: 0.3, lateral: 0.7, card: 2.5, cards: 5 },
  spruce: { conical: true, height: 15, radius: 0.28, card: 1.9 }
};
function grow(species, seed) {
  const S = SPECIES[species], R = rng(seed), branches = [], leaves = [];
  const perp = (d) => {
    const a = Math.abs(d.y) < 0.9 ? new THREE4.Vector3(0, 1, 0) : new THREE4.Vector3(1, 0, 0);
    return a.cross(d).normalize();
  };
  const child = (d, angle, spin) => {
    const ax = perp(d).applyAxisAngle(d, spin);
    return d.clone().applyAxisAngle(ax, angle).normalize();
  };
  let golden = R() * 6.28;
  function branch(start, dir, len, rad, depth) {
    const n = depth === 0 ? 5 : 4, nodes = [{ p: start.clone(), r: rad }];
    let p = start.clone(), d = dir.clone();
    for (let i = 1; i <= n; i++) {
      d.x += (R() - 0.5) * S.gnarl;
      d.z += (R() - 0.5) * S.gnarl;
      d.y += (R() - 0.5) * S.gnarl * 0.4 + S.up * (depth ? 1 : 0.2);
      if (depth >= 2) d.y -= 0.06 * depth;
      d.normalize();
      p = p.clone().addScaledVector(d, len / n);
      const r = rad * (1 - i / n * (depth === 0 ? 0.35 : 0.7));
      nodes.push({ p, r });
      if (depth < S.depth && depth > 0 && i < n && R() < S.lateral) branch(p, child(d, S.angle * (0.7 + R() * 0.6), golden += 2.4), len * S.ratio * (0.6 + R() * 0.4), r * 0.62, depth + 1);
      if (depth === S.depth) {
        for (let c = 0; c < S.cards; c++) if (i >= 2 || R() < 0.4) leaves.push(p.clone().add(new THREE4.Vector3((R() - 0.5) * 0.9, (R() - 0.3) * 0.6, (R() - 0.5) * 0.9)));
      }
    }
    branches.push({ nodes, depth });
    if (depth < S.depth) {
      const kids = depth === 0 ? S.limbs : 2 + (R() < 0.5 ? 1 : 0), end = nodes.at(-1);
      for (let k = 0; k < kids; k++) {
        const a = depth === 0 ? S.angle * (0.6 + R() * 0.6) : S.angle * (0.5 + R() * 0.7);
        branch(end.p, child(d, a, golden += 2.4), (depth === 0 ? S.limbLen : len * S.ratio) * (0.75 + R() * 0.45), end.r * (depth === 0 ? 0.72 : 0.68), depth + 1);
      }
    } else for (let c = 0; c < 2; c++) leaves.push(nodes.at(-1).p.clone().add(new THREE4.Vector3((R() - 0.5) * 0.6, R() * 0.4, (R() - 0.5) * 0.6)));
  }
  if (S.conical) {
    const H = S.height * (0.85 + R() * 0.3), trunk = [];
    for (let i = 0; i <= 10; i++) trunk.push({ p: new THREE4.Vector3((R() - 0.5) * 0.05, -0.3 + i / 10 * H, (R() - 0.5) * 0.05), r: S.radius * (1 - i / 10 * 0.9) });
    branches.push({ nodes: trunk, depth: 0 });
    for (let y = 1.6; y < H - 0.6; y += 0.55 + R() * 0.25) {
      const len = (1 - y / H) * 3.8 + 0.4, whorl = 4 + (R() * 2 | 0), spin = R() * 6.28;
      for (let k = 0; k < whorl; k++) {
        const a = spin + k / whorl * 6.28, dir = new THREE4.Vector3(Math.cos(a), -0.12 - R() * 0.15, Math.sin(a)).normalize(), start = new THREE4.Vector3(0, y, 0), nodes = [{ p: start, r: 0.045 * (1 - y / H) + 0.015 }];
        const end = start.clone().addScaledVector(dir, len);
        end.y -= len * 0.15;
        nodes.push({ p: start.clone().lerp(end, 0.5).add(new THREE4.Vector3(0, len * 0.04, 0)), r: nodes[0].r * 0.6 }, { p: end, r: 8e-3 });
        branches.push({ nodes, depth: 3 });
        for (let c = 0; c < Math.ceil(len / 0.55); c++) leaves.push(start.clone().lerp(end, 0.25 + c / Math.ceil(len / 0.55) * 0.7).add(new THREE4.Vector3((R() - 0.5) * 0.3, (R() - 0.3) * 0.25, (R() - 0.5) * 0.3)));
      }
    }
    for (let c = 0; c < 3; c++) leaves.push(new THREE4.Vector3(0, H - 0.4 + c * 0.25, 0));
    return { branches, leaves, R };
  }
  if (species === "shrub") for (let s = 0; s < S.limbs; s++) {
    const a = s / S.limbs * 6.28 + R();
    branch(new THREE4.Vector3(Math.cos(a) * 0.15, -0.1, Math.sin(a) * 0.15), new THREE4.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(), S.limbLen * (0.7 + R() * 0.5), S.radius, 1);
  }
  else branch(new THREE4.Vector3(0, -0.4, 0), new THREE4.Vector3((R() - 0.5) * 0.1, 1, (R() - 0.5) * 0.1).normalize(), S.trunk, S.radius, 0);
  return { branches, leaves, R };
}
function barkGeometry(branches) {
  const P = [], N2 = [], U = [], I = [];
  for (const { nodes, depth } of branches) {
    const sides = [10, 7, 5, 3][Math.min(3, depth)], base = P.length / 3;
    let v = 0;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i], b = nodes[Math.min(i + 1, nodes.length - 1)], c = nodes[Math.max(i - 1, 0)];
      const t = b.p.clone().sub(c.p).normalize(), n1 = (Math.abs(t.y) < 0.9 ? new THREE4.Vector3(0, 1, 0) : new THREE4.Vector3(1, 0, 0)).cross(t).normalize(), n2 = t.clone().cross(n1);
      if (i) v += a.p.distanceTo(nodes[i - 1].p) / (a.r * 6.28 * 1.5);
      for (let s = 0; s <= sides; s++) {
        const ang = s / sides * Math.PI * 2, nx = n1.x * Math.cos(ang) + n2.x * Math.sin(ang), ny = n1.y * Math.cos(ang) + n2.y * Math.sin(ang), nz = n1.z * Math.cos(ang) + n2.z * Math.sin(ang);
        const flare = depth === 0 && i === 0 ? 1.5 : 1;
        P.push(a.p.x + nx * a.r * flare, a.p.y + ny * a.r * flare, a.p.z + nz * a.r * flare);
        N2.push(nx, ny, nz);
        U.push(s / sides, v);
      }
    }
    for (let i = 0; i < nodes.length - 1; i++) for (let s = 0; s < sides; s++) {
      const a = base + i * (sides + 1) + s, b = a + sides + 1;
      I.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE4.BufferGeometry();
  g.setAttribute("position", new THREE4.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE4.Float32BufferAttribute(N2, 3));
  g.setAttribute("uv", new THREE4.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
function leafGeometry(leaves, size, R) {
  const P = [], N2 = [], U = [], I = [], centre = leaves.reduce((c, p) => c.add(p), new THREE4.Vector3()).divideScalar(leaves.length || 1);
  centre.y -= 1;
  for (const p of leaves) {
    const s = size * (0.75 + R() * 0.5), out = p.clone().sub(centre).normalize();
    const n = out.clone().add(new THREE4.Vector3((R() - 0.5) * 1.6, (R() - 0.2) * 1.2, (R() - 0.5) * 1.6)).normalize(), t = new THREE4.Vector3(0, 1, 0).cross(n).normalize();
    if (t.lengthSq() < 0.01) t.set(1, 0, 0);
    const b = n.clone().cross(t), base = P.length / 3, rot = R() * 6.28, ct = Math.cos(rot), st = Math.sin(rot);
    const T = t.clone().multiplyScalar(ct).addScaledVector(b, st), B = b.clone().multiplyScalar(ct).addScaledVector(t, -st);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const q = p.clone().addScaledVector(T, (u - 0.5) * s).addScaledVector(B, (v - 0.5) * s);
      P.push(q.x, q.y, q.z);
      N2.push(out.x, out.y, out.z);
      U.push(u, v);
    }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE4.BufferGeometry();
  g.setAttribute("position", new THREE4.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE4.Float32BufferAttribute(N2, 3));
  g.setAttribute("uv", new THREE4.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
function windy(mat, leaf) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = "uniform float uTime;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .11;
      #else
        float ph = 0.;
      #endif
      float hy = max(position.y - 1.2, 0.);
      float sw = (sin(uTime * .8 + ph) * .6 + sin(uTime * 1.9 + ph * 1.7) * .25) * .0022 * hy * hy;
      transformed.x += sw; transformed.z += sw * .6 * sin(ph * 3.);
      ${leaf ? "transformed += normal * sin(uTime * 4.7 + position.x * 2.3 + position.z * 1.9 + ph) * .05 * min(hy, 1.);" : ""}`);
    if (leaf) s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal *= faceDirection;");
  };
}
var VARIANTS = 4;
function makeTrees(world, scene) {
  const out = [], meshes = [];
  for (const species of Object.keys(SPECIES)) {
    const bark = barkTexture(species === "shrub" ? "maple" : species === "spruce" ? "pine" : species), leafTex = leafCard(species);
    bark.repeat.set(1, 1);
    const barkMat = new THREE4.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 2, roughness: 0.95 });
    const leafMat = new THREE4.MeshStandardMaterial({ map: leafTex, alphaTest: 0.42, alphaToCoverage: true, side: THREE4.DoubleSide, roughness: 0.72 });
    windy(barkMat, false);
    windy(leafMat, true);
    const shadowBark = new THREE4.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), shadowLeaf = new THREE4.MeshBasicMaterial({ map: leafTex, alphaTest: 0.42, colorWrite: false, depthWrite: false, side: THREE4.DoubleSide });
    for (let v = 0; v < VARIANTS; v++) {
      const list = world.trees.filter((t) => t.species === species && t.variant === v);
      if (!list.length) continue;
      const { branches, leaves, R } = grow(species, 1e3 + v * 7919 + species.length * 31);
      const lodBranches = branches.filter((b) => b.depth <= (SPECIES[species].conical ? 0 : 1)), lodLeaves = leaves.filter((_, i) => i % 3 === 0);
      const parts = [[barkGeometry(branches), barkGeometry(lodBranches), barkMat, shadowBark], [leafGeometry(leaves, SPECIES[species].card, R), leafGeometry(lodLeaves, SPECIES[species].card * 1.6, R), leafMat, shadowLeaf]];
      for (const [geo, lodGeo, mat, smat] of parts) {
        const main = new THREE4.InstancedMesh(geo, mat, list.length), lod = new THREE4.InstancedMesh(lodGeo, mat, list.length), caster = new THREE4.InstancedMesh(geo, smat, list.length);
        main.receiveShadow = lod.receiveShadow = true;
        main.frustumCulled = lod.frustumCulled = caster.frustumCulled = false;
        caster.castShadow = true;
        scene.add(main, lod, caster);
        meshes.push({ main, lod, caster, list, tall: SPECIES[species].conical || species === "pine" ? 1.4 : 1 });
      }
    }
  }
  const m = new THREE4.Matrix4(), q = new THREE4.Quaternion(), up = new THREE4.Vector3(0, 1, 0), s = new THREE4.Vector3(), p = new THREE4.Vector3();
  const frustum = new THREE4.Frustum(), sphere = new THREE4.Sphere(), pv = new THREE4.Matrix4();
  let wait = 0;
  return {
    meshes,
    update(dt, camera, far = 300, shadowR = 52) {
      if ((wait -= dt) > 0) return;
      wait = 0.2;
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv);
      const cx = camera.position.x, cz = camera.position.z;
      for (const { main, lod, caster, list, tall } of meshes) {
        let a = 0, b = 0, c = 0;
        for (const t of list) {
          const d = Math.hypot(t.x - cx, t.z - cz);
          if (d > far + 20) continue;
          m.compose(p.set(t.x, t.y - 0.1, t.z), q.setFromAxisAngle(up, t.yaw), s.setScalar(t.scale));
          sphere.center.set(t.x, t.y + 7 * t.scale * tall, t.z);
          sphere.radius = 11 * t.scale * tall;
          if (d < shadowR) caster.setMatrixAt(b++, m);
          if (frustum.intersectsSphere(sphere)) d < 80 ? main.setMatrixAt(a++, m) : lod.setMatrixAt(c++, m);
        }
        main.count = a;
        lod.count = c;
        caster.count = b;
        main.instanceMatrix.needsUpdate = lod.instanceMatrix.needsUpdate = caster.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
function makeTreeModel(species = "maple", variant = 0) {
  const S = SPECIES[species], { branches, leaves, R } = grow(species, 1e3 + variant * 7919 + species.length * 31), g = new THREE4.Group();
  const bark = new THREE4.Mesh(barkGeometry(branches), new THREE4.MeshStandardMaterial({ map: barkTexture(species === "shrub" ? "maple" : species), roughness: 0.95 }));
  const leaf = new THREE4.Mesh(leafGeometry(leaves, S.card, R), new THREE4.MeshStandardMaterial({ map: leafCard(species), alphaTest: 0.42, side: THREE4.DoubleSide, roughness: 0.72 }));
  bark.name = `${species}-bark`;
  leaf.name = `${species}-leaves`;
  g.name = species;
  g.add(bark, leaf);
  return g;
}
function attach(scene, { world } = {}) {
  const before = new Set(scene.children), t = makeTrees(world, scene);
  return { update(dt, camera) {
    shared.time.value += dt;
    t.update(dt, camera);
  }, dispose() {
    for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o);
  } };
}
export {
  attach,
  makeTreeModel,
  makeTrees
};
