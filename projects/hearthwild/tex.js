// SPDX-License-Identifier: CC0-1.0
// Procedural canvas textures: tiling ground, bark, leaf clusters. Drawn once at load; no files to fetch.
import * as THREE from 'three';
import { hash } from '../../parts/worldgen.js';

const h01 = (...a) => hash(...a) / 4294967296;
/** Tileable value noise: lattice wraps every `period` cells. */
function tnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const c = (a, b) => h01(seed, ((xi + a) % period + period) % period, ((yi + b) % period + period) % period);
  return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
}
function tfbm(x, y, period, seed, oct = 4) { let s = 0, a = 1, n = 0; for (let o = 0; o < oct; o++) { s += a * tnoise(x, y, period, seed + o * 31); n += a; a *= 0.5; x *= 2; y *= 2; period *= 2; } return s / n; }

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTexture(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}
function paint(w, h, fn) {
  const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, gg, b, a = 255] = fn(x / w, y / h, x, y), o = (y * w + x) * 4; img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = a; }
  g.putImageData(img, 0, 0); return c;
}
const mix = (a, b, t) => a + (b - a) * t;
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (A, B, t) => [mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)];

/** Grass-floor ground: earthy green with thatch and soil showing through. */
export function groundTexture() {
  return toTexture(paint(512, 512, (u, v) => {
    const n = tfbm(u * 8, v * 8, 8, 3), f = tnoise(u * 90, v * 90, 90, 4), s = tnoise(u * 34, v * 34, 34, 5);
    let c = mix3([54, 72, 30], [88, 104, 44], n); c = mix3(c, [96, 80, 50], Math.max(0, s - 0.62) * 2.2); c = mix3(c, [30, 42, 18], f * 0.35);
    return c;
  }));
}

/** Packed dirt lane: brown, with grit, pebbles and darker hoof-churned patches. */
export function dirtTexture() {
  const c = paint(512, 512, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 11), g = tnoise(u * 160, v * 160, 160, 12), m = tfbm(u * 3, v * 3, 3, 13, 3);
    let col = mix3([112, 92, 66], [146, 124, 92], n); col = mix3(col, [82, 66, 48], Math.max(0, m - 0.55) * 1.8); col = mix3(col, [170, 152, 120], Math.max(0, g - 0.8) * 2.5);
    return col.map((x) => x * (0.92 + g * 0.12));
  });
  const g = c.getContext('2d');
  for (let i = 0; i < 260; i++) { // pebbles, drawn wrapped
    const x = h01(21, i) * 512, y = h01(22, i) * 512, r = 1 + h01(23, i) ** 3 * 6, l = 120 + h01(24, i) * 70;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.fillStyle = `rgba(${l * 0.6},${l * 0.55},${l * 0.48},0.55)`; g.beginPath(); g.ellipse(x + ox + 1, y + oy + 1.5, r, r * 0.7, h01(25, i) * 3, 0, 7); g.fill(); g.fillStyle = `rgb(${l},${l * 0.93},${l * 0.82})`; g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.7, h01(25, i) * 3, 0, 7); g.fill(); }
  }
  return toTexture(c);
}

/** Bark. Sycamore: pale cream with olive and grey plates flaking off. Maple: grey-brown with vertical furrows. */
export function barkTexture(species) {
  const c = paint(256, 512, (u, v) => {
    if (species === 'sycamore') {
      const a = tfbm(u * 4, v * 6, 4, 41), b = tfbm(u * 7, v * 9, 7, 42), d = tnoise(u * 60, v * 80, 60, 43);
      let col = [150, 144, 122];
      if (a > 0.47) col = mix3(col, [104, 100, 76], Math.min(1, (a - 0.47) * 8));
      if (b > 0.6) col = mix3(col, [150, 140, 120], Math.min(1, (b - 0.6) * 8));
      return col.map((x) => x * (0.88 + d * 0.16));
    }
    if (species === 'birch') {
      const n = tnoise(u * 30, v * 50, 30, 61), band = tnoise(u * 3, v * 40, 3, 62), blot = tfbm(u * 5, v * 7, 5, 63);
      let col = [228, 224, 214]; if (band > 0.78) col = mix3(col, [40, 36, 32], Math.min(1, (band - 0.78) * 8) * (0.5 + 0.5 * tnoise(u * 12, v * 4, 12, 64)));
      if (blot > 0.66) col = mix3(col, [52, 46, 40], Math.min(1, (blot - 0.66) * 6)); return col.map((x) => x * (0.92 + n * 0.1));
    }
    if (species === 'pine') { // Scots pine: grey-brown plates low down, papery orange higher up (v runs along the trunk)
      const plate = tfbm(u * 6, v * 10, 6, 71), crack = Math.abs(Math.sin((u + tfbm(u * 4, v * 3, 4, 72) * 0.4) * Math.PI * 7)), n = tnoise(u * 50, v * 70, 50, 73);
      const lowCol = mix3([62, 50, 42], [118, 100, 84], plate), highCol = mix3([168, 96, 56], [206, 132, 80], plate);
      return mix3(lowCol, highCol, smooth01(0.45, 0.7, tfbm(u * 2, v * 3, 2, 74, 3))).map((x) => x * (0.75 + Math.pow(crack, 0.3) * 0.25 + n * 0.08));
    }
    const furrow = Math.abs(Math.sin((u + tfbm(u * 3, v * 2, 3, 51) * 0.35) * Math.PI * 9)), n = tnoise(u * 40, v * 60, 40, 52);
    const ridge = Math.pow(furrow, 0.35);
    return mix3([42, 36, 30], [112, 104, 94], ridge * (0.75 + n * 0.25));
  });
  return toTexture(c);
}

/** A leaf outline: palmate with `lobes`, or oval when lobes is 0. */
function leafPath(g, size, lobes) {
  g.beginPath();
  if (!lobes) { g.ellipse(0, -size * 0.5, size * 0.28, size * 0.5, 0, 0, 7); return; }
  const tips = lobes, spread = 1.9;
  for (let k = 0; k <= tips * 2; k++) {
    const t = k / (tips * 2), a = -Math.PI / 2 - spread / 2 + t * spread + (k % 2 ? 0 : 0), isTip = k % 2 === 0;
    const centre = 1 - Math.abs(t - 0.5) * 1.1, r = isTip ? size * (0.55 + centre * 0.45) : size * 0.32;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    k ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.lineTo(size * 0.12, size * 0.08); g.lineTo(-size * 0.12, size * 0.08); g.closePath();
}

/** A card of overlapping leaves with twigs, alpha-cut. Returned as a texture for alphaTest foliage. */
export function leafCard(species) {
  const S = 512, c = canvas(S), g = c.getContext('2d');
  if (species === 'pine' || species === 'spruce') { // needle sprays: fans of fine needles along twigs
    const dark = species === 'spruce'; g.lineCap = 'round';
    for (let t = 0; t < (dark ? 18 : 13); t++) {
      const x0 = S * (0.15 + h01(81, t) * 0.7), y0 = S * (0.2 + h01(82, t) * 0.7), a = -Math.PI / 2 + (h01(83, t) - 0.5) * 2, len = S * (0.25 + h01(84, t) * 0.25);
      g.save(); g.translate(x0 + Math.cos(a) * len * 0.5, y0 + Math.sin(a) * len * 0.5); g.rotate(a); // a solid core of needles so the spray survives mipmapping
      g.fillStyle = dark ? 'rgb(30,58,40)' : 'rgb(50,82,46)'; g.beginPath(); g.ellipse(0, 0, len * 0.55, dark ? 16 : 22, 0, 0, 7); g.fill(); g.restore();
      g.strokeStyle = 'rgb(80,58,40)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); g.stroke();
      for (let k = 0; k < 70; k++) {
        const f = k / 70, px = x0 + Math.cos(a) * len * f, py = y0 + Math.sin(a) * len * f, side = k % 2 ? 1 : -1, na = a + side * (dark ? 0.9 : 0.55) + (h01(85, t, k) - 0.5) * 0.4, nl = (dark ? 24 : 36) * (1 - f * 0.4);
        const sh = 0.7 + h01(86, t, k) * 0.5; g.strokeStyle = dark ? `rgb(${28 * sh},${58 * sh},${40 * sh})` : `rgb(${52 * sh},${86 * sh},${48 * sh})`; g.lineWidth = dark ? 3.5 : 3;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); g.stroke();
      }
    }
    const t = toTexture(c, { repeat: false }); t.generateMipmaps = true; return t;
  }
  const spec = { maple: { n: 120, size: 34, lobes: 5, hue: [62, 98, 34], var: 26 }, sycamore: { n: 80, size: 44, lobes: 5, hue: [92, 122, 46], var: 30 }, shrub: { n: 260, size: 15, lobes: 0, hue: [46, 78, 30], var: 22 }, birch: { n: 190, size: 17, lobes: 0, hue: [96, 136, 52], var: 30 } }[species];
  g.strokeStyle = 'rgb(72,58,40)'; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { g.lineWidth = 3 - i * 0.2; g.beginPath(); g.moveTo(S / 2, S); g.quadraticCurveTo(S * (0.2 + h01(61, i) * 0.6), S * 0.6, S * (0.08 + h01(62, i) * 0.84), S * (0.06 + h01(63, i) * 0.5)); g.stroke(); }
  for (let i = 0; i < spec.n; i++) {
    const a = h01(64, species.length, i) * Math.PI * 2, r = Math.sqrt(h01(65, species.length, i)) * S * 0.42, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.95;
    const sz = spec.size * (0.7 + h01(66, i) * 0.6), shade = 0.72 + h01(67, i) * 0.5, sun = h01(68, i) < 0.25 ? 1.18 : 1, v = (h01(69, i) - 0.5) * spec.var;
    g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2 + (h01(70, i) - 0.5) * 1.2);
    leafPath(g, sz, spec.lobes);
    const [R, G, B] = spec.hue; g.fillStyle = `rgb(${(R + v) * shade * sun},${(G + v * 0.6) * shade * sun},${(B + v * 0.3) * shade})`; g.fill();
    g.strokeStyle = `rgba(30,40,14,0.35)`; g.lineWidth = 1; g.stroke();
    g.strokeStyle = `rgba(220,230,170,0.18)`; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -sz * 0.8); g.stroke();
    g.restore();
  }
  const t = toTexture(c, { repeat: false }); t.generateMipmaps = true; return t;
}

/** Leather for the pack, wool for the bedroll, weathered stone. */
export function leatherTexture() { return toTexture(paint(256, 256, (u, v) => { const n = tfbm(u * 10, v * 10, 10, 81), s = tnoise(u * 120, v * 120, 120, 82); return mix3([70, 44, 26], [116, 76, 44], n).map((x) => x * (0.9 + s * 0.15)); })); }
export function woolTexture() { return toTexture(paint(256, 256, (u, v, x, y) => { const check = ((Math.floor(u * 6) + Math.floor(v * 6)) % 2) * 0.12, n = tnoise(u * 80, v * 80, 80, 91); return mix3([96, 40, 32], [132, 64, 44], check + n * 0.3).map((c) => c * (0.9 + ((x + y) % 3) * 0.04)); })); }
export function stoneTexture() { return toTexture(paint(256, 256, (u, v) => { const n = tfbm(u * 6, v * 6, 6, 101), s = tnoise(u * 70, v * 70, 70, 102), l = tfbm(u * 9, v * 9, 9, 103, 3); let c = mix3([92, 90, 84], [150, 146, 136], n); if (l > 0.62) c = mix3(c, [150, 156, 96], Math.min(1, (l - 0.62) * 6)); return c.map((x) => x * (0.85 + s * 0.25)); })); }
export function waterNormal() { return toTexture(paint(256, 256, (u, v) => { const e = 1 / 256, h = (a, b) => tfbm(a * 8, b * 8, 8, 111, 3); const dx = h(u + e, v) - h(u - e, v), dy = h(u, v + e) - h(u, v - e); return [128 - dx * 1800, 128 - dy * 1800, 255]; }), { srgb: false }); }
