// papercraft-kit: xikhar/papercraft (paperkit-3d, paperkit-2d, paper-motion) at 5eea4eb, bundled unchanged; attach() wrapper added.
// MIT License
// 
// Copyright (c) 2026 Shikhar
// 
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// 
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
// 
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

// ../cartagena/src/vendor/paperkit/paperkit-3d.js
import * as THREE from "three";

// ../cartagena/src/vendor/paperkit/paperkit-2d.js
function rng(seed = 1) {
  let a = seed >>> 0 || 2654435769;
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function toRGB(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function toHex(rgb) {
  return "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
function mix(a, b, t) {
  const A = toRGB(a), B = toRGB(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
}
function shade(c, k) {
  return k < 0 ? mix(c, "#2b1a0e", Math.min(1, -k)) : mix(c, "#fff7e8", Math.min(1, k));
}
function rgba(c, a) {
  const [r, g, b] = toRGB(c);
  return `rgba(${r},${g},${b},${a})`;
}
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined" && typeof document === "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
function tileNoise(size, cells, r) {
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size);
  const s = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * s, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = y0 % cells * cells, r1 = (y0 + 1) % cells * cells;
    for (let x = 0; x < size; x++) {
      const fx = x * s, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cells, c1 = (x0 + 1) % cells;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}
function edgeNoise(r, period = 64) {
  const v = Array.from({ length: period }, () => r() * 2 - 1);
  return (t) => {
    const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f);
    const a = v[(i % period + period) % period], b = v[((i + 1) % period + period) % period];
    return a + (b - a) * s;
  };
}
function paperSheet({ size = 512, color = "#f3ead9", seed = 7, fibres = 1, mottle = 0.07, grain = 0.045, tooth = 0.07, inclusions = 1, direction = 0.35 } = {}) {
  const r = rng(seed);
  const c = makeCanvas(size, size);
  const g = c.getContext("2d");
  g.fillStyle = color;
  g.fillRect(0, 0, size, size);
  const lo = tileNoise(size, 6, r), mid = tileNoise(size, 24, r), th = tileNoise(size, Math.max(8, Math.round(size / 5)), r);
  const img = g.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0, p = 0; i < lo.length; i++, p += 4) {
    const m = 1 + mottle * ((lo[i] - 0.5) * 1.4 + (mid[i] - 0.5) * 0.6) + tooth * (th[i] - 0.5) * 2 + grain * (r() - 0.5) * 2;
    d[p] *= m;
    d[p + 1] *= m;
    d[p + 2] *= m * 0.995;
  }
  g.putImageData(img, 0, 0);
  const n = Math.round(size * size / 260 * fibres);
  const lightF = rgba(mix(color, "#ffffff", 0.7), 0.24), darkF = rgba(shade(color, -0.45), 0.14);
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size;
    const a = r() < direction ? 0.15 * (r() - 0.5) : r() * Math.PI;
    const len = 3 + r() * r() * 30, bend = (r() - 0.5) * len * 0.5;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    g.strokeStyle = r() < 0.72 ? lightF : darkF;
    g.lineWidth = 0.6 + r() * 1;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      if (x + ox + len < 0 || x + ox - len > size || y + oy + len < 0 || y + oy - len > size) continue;
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + dx * 0.5 - dy / len * bend, y + oy + dy * 0.5 + dx / len * bend, x + ox + dx, y + oy + dy);
      g.stroke();
    }
  }
  const k = Math.round(size * size / 9e3 * inclusions);
  for (let i = 0; i < k; i++) {
    g.fillStyle = r() < 0.6 ? rgba(shade(color, -0.6), 0.25 + r() * 0.3) : rgba("#ffffff", 0.35);
    g.beginPath();
    g.ellipse(r() * size, r() * size, 0.4 + r() * 0.9, 0.3 + r() * 0.6, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}
function normalMap(sheet, strength = 2) {
  const w = sheet.width, h = sheet.height;
  const src = sheet.getContext("2d").getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0, p = 0; i < L.length; i++, p += 4) L[i] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
  const c = makeCanvas(w, h);
  const g = c.getContext("2d");
  const img = g.createImageData(w, h), d = img.data;
  const at = (x, y) => L[(y + h) % h * w + (x + w) % w];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l;
    ny /= l;
    nz /= l;
    const p = (y * w + x) * 4;
    d[p] = (nx * 0.5 + 0.5) * 255;
    d[p + 1] = (ny * 0.5 + 0.5) * 255;
    d[p + 2] = (nz * 0.5 + 0.5) * 255;
    d[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
var shape = {
  /** Trace any union of drawn primitives into a cut outline: shape.fromDrawing(g => { ... }, { w, h }). */
  fromDrawing: (...a) => fromDrawing(...a),
  /** Rectangle standing on y = 0. */
  rect(w, h) {
    return [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
  },
  /** Low scalloped mound on a FLAT base (bushes, rocks, hedges, snow drifts, coral heads): stands on its fold line,
   *  never balanced on a point. w = width, h = height (bushes ~0.4 w, rocks ~0.55 w). */
  mound(r, { w = 3, h = 1.2, lobes = 7, depth = 0.18, n = 120 } = {}) {
    const ph = r() * Math.PI, k = Math.max(1, lobes) / 2, out = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI, rr = 1 - depth * (1 - Math.pow(Math.abs(Math.sin(a * k * 2 + ph)), 0.6)) + (r() - 0.5) * 0.01;
      out.push([Math.cos(a) * (w / 2) * rr, Math.max(0, Math.sin(a)) * h * rr]);
    }
    out[0][1] = 0;
    out[n][1] = 0;
    return out;
  },
  /**
   * Lobed radial outline: tree canopies, bushes, clouds, suns (lobes + spiky), flowers.
   * stalk: { w, base } joins the shape to a strip down to y = base (a cloud or sun on a paper stick, a lollipop tree trunk).
   */
  radial(r, { cx = 0, cy = 0, rx = 1, ry = 1, lobes = 7, depth = 0.14, spiky = false, wobble = 0.05, n = 180, stalk = null } = {}) {
    const phase = r() * Math.PI * 2, wob = edgeNoise(r, 16);
    const R = (t) => {
      const s = Math.abs(Math.sin((lobes * t + phase) / 2));
      const lobe = spiky ? 1 - depth + depth * 2 * Math.pow(1 - s, 6) - depth * 0.6 : 1 - depth + depth * Math.pow(s, 0.55);
      return lobe * (1 + wobble * wob(t / (Math.PI * 2) * 16));
    };
    if (!stalk) {
      const pts2 = [];
      for (let i = 0; i < n; i++) {
        const t = i / n * Math.PI * 2;
        pts2.push([cx + Math.cos(t) * rx * R(t), cy + Math.sin(t) * ry * R(t)]);
      }
      return pts2;
    }
    const half = stalk.w / 2;
    const dt = Math.asin(Math.min(0.95, half / rx));
    const t0 = -Math.PI / 2 + dt, t1 = Math.PI * 1.5 - dt;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n;
      pts.push([cx + Math.cos(t) * rx * R(t), cy + Math.sin(t) * ry * R(t)]);
    }
    const yJoin = Math.min(pts[0][1], pts[pts.length - 1][1]);
    pts.push([cx - half, Math.min(yJoin, cy - ry * 0.6)], [cx - half * 1.25, stalk.base], [cx + half * 1.25, stalk.base], [cx + half, Math.min(yJoin, cy - ry * 0.6)]);
    return pts;
  },
  /** Rolling hill strip from x = -w/2..w/2, flat bottom on y = 0, crest around y = h. */
  hill(r, { w = 12, h = 3, bumps = 3, n = 140 } = {}) {
    const a = Array.from({ length: 3 }, () => r() * 6.28), k = [bumps, bumps * 2.3, bumps * 5.1], amp = [0.55, 0.22, 0.06];
    const top = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = -w / 2 + u * w;
      let y = h * 0.72;
      for (let j = 0; j < 3; j++) y += h * 0.28 * amp[j] * Math.sin(u * Math.PI * k[j] + a[j]) / 0.55;
      const edge = Math.sin(Math.PI / 2 * Math.min(1, Math.min(u, 1 - u) * 6)) ** 0.5;
      top.push([x, Math.max(h * 0.12, y * (0.55 + 0.45 * edge))]);
    }
    return [[-w / 2, 0], ...top, [w / 2, 0]];
  },
  /** Scalloped wave strip (water cut-outs), flat bottom on y = 0. */
  waves(r, { w = 8, h = 0.6, crests = 6, n = 120 } = {}) {
    const top = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, ph = u * crests % 1;
      top.push([-w / 2 + u * w, h * (0.45 + 0.55 * Math.pow(Math.sin(ph * Math.PI), 0.7)) * (0.9 + 0.1 * Math.sin(u * 9 + r()))]);
    }
    return [[-w / 2, 0], ...top, [w / 2, 0]];
  }
};
function tracePath(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
var _tooth = null;
function neutralTooth(size = 256, seed = 17) {
  if (_tooth) return _tooth;
  const r = rng(seed), c = makeCanvas(size, size), g = c.getContext("2d");
  const a = tileNoise(size, Math.round(size / 5), r), b = tileNoise(size, Math.round(size / 18), r);
  const img = g.createImageData(size, size), d = img.data;
  for (let i = 0, p = 0; i < a.length; i++, p += 4) {
    const v = 128 + ((a[i] - 0.5) * 0.7 + (b[i] - 0.5) * 0.5 + (r() - 0.5) * 0.25) * 150;
    d[p] = d[p + 1] = d[p + 2] = v;
    d[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.lineCap = "round";
  for (let i = 0; i < size * size / 300; i++) {
    const x = r() * size, y = r() * size, an = r() * Math.PI, l = 3 + r() * 12;
    g.strokeStyle = r() < 0.6 ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.25)";
    g.lineWidth = 0.8 + r() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l);
    g.stroke();
  }
  return _tooth = c;
}
var _scr = [];
function scratch(i, W, H) {
  let c = _scr[i];
  if (!c) c = _scr[i] = makeCanvas(W, H);
  else if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const x = c.getContext("2d", { willReadFrequently: true });
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = "source-over";
  x.globalAlpha = 1;
  x.shadowColor = "rgba(0,0,0,0)";
  x.shadowBlur = 0;
  x.shadowOffsetX = 0;
  x.shadowOffsetY = 0;
  x.clearRect(0, 0, W, H);
  return c;
}
var _felt = null;
function feltPattern() {
  if (_felt) return _felt;
  const S = 256, r = rng(91), a = tileNoise(S, 9, r), b = tileNoise(S, 24, r), c = makeCanvas(S, S), g = c.getContext("2d");
  const img = g.createImageData(S, S), d = img.data;
  for (let i = 0, p = 0; i < a.length; i++, p += 4) {
    const v = a[i] * 0.6 + b[i] * 0.4 - 0.5, k = Math.min(1, Math.abs(v) * 2.4);
    d[p] = d[p + 1] = d[p + 2] = v > 0 ? 30 : 255;
    d[p + 3] = Math.round(k * 40);
  }
  g.putImageData(img, 0, 0);
  g.lineCap = "round";
  for (let i = 0; i < 520; i++) {
    const x = r() * S, y = r() * S, an = r() * Math.PI, l = 3 + r() * 10;
    g.strokeStyle = r() < 0.55 ? "rgba(255,250,238,0.2)" : "rgba(40,22,6,0.14)";
    g.lineWidth = 0.7 + r() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l);
    g.stroke();
  }
  return _felt = c;
}
function appliquePart(g, M, W, H, o, r) {
  const ll = Math.hypot(o.light[0], o.light[1]) || 1, lx = o.light[0] / ll, ly = -o.light[1] / ll;
  const d = o.depth;
  if (o.felt > 0) {
    const mg = M.getContext("2d"), pat = mg.createPattern(feltPattern(), "repeat");
    if (pat.setTransform) pat.setTransform(new DOMMatrix().translateSelf(Math.floor(r() * 256), Math.floor(r() * 256)));
    mg.save();
    mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.globalCompositeOperation = "source-atop";
    mg.globalAlpha = Math.min(1, o.felt);
    mg.fillStyle = pat;
    mg.fillRect(0, 0, W, H);
    mg.restore();
  }
  const band = (dx, dy, color) => {
    const E = scratch(1, W, H), eg = E.getContext("2d");
    eg.drawImage(M, 0, 0);
    eg.globalCompositeOperation = "destination-out";
    eg.drawImage(M, dx, dy);
    eg.globalCompositeOperation = "source-in";
    eg.fillStyle = color;
    eg.fillRect(0, 0, W, H);
    return E;
  };
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (o.shadow > 0) {
    g.shadowColor = o.shadowColor;
    g.shadowBlur = d * 1.6 * o.shadow;
    g.shadowOffsetX = -lx * d * 1.1 * o.shadow;
    g.shadowOffsetY = -ly * d * 1.1 * o.shadow;
  }
  g.globalAlpha = o.alpha;
  g.drawImage(M, 0, 0);
  g.shadowColor = "rgba(0,0,0,0)";
  g.shadowBlur = 0;
  g.shadowOffsetX = 0;
  g.shadowOffsetY = 0;
  if (o.shade > 0) {
    const w = d * 1.8 * o.shade;
    g.globalAlpha = o.alpha * 0.16;
    g.drawImage(band(lx * w, ly * w, o.shadeColor), 0, 0);
    g.globalAlpha = o.alpha * 0.2;
    g.drawImage(band(lx * w * 0.45, ly * w * 0.45, o.shadeColor), 0, 0);
  }
  if (o.rim > 0) {
    const w = d * 1.15 * o.rim, R = scratch(1, W, H), rg = R.getContext("2d");
    rg.drawImage(M, 0, 0);
    rg.globalCompositeOperation = "destination-in";
    for (let k = 0; k < 4; k++) rg.drawImage(M, Math.cos(k * Math.PI / 2 + Math.PI / 4) * w, Math.sin(k * Math.PI / 2 + Math.PI / 4) * w);
    const E = scratch(2, W, H), eg = E.getContext("2d");
    eg.drawImage(M, 0, 0);
    eg.globalCompositeOperation = "destination-out";
    eg.drawImage(R, 0, 0);
    eg.globalCompositeOperation = "source-in";
    eg.fillStyle = o.rimColor;
    eg.fillRect(0, 0, W, H);
    g.globalAlpha = o.alpha * 0.85;
    g.drawImage(E, 0, 0);
  }
  if (o.lip > 0) {
    const w = d * 0.9 * o.lip;
    g.globalAlpha = o.alpha * 0.5;
    g.drawImage(band(-lx * w, -ly * w, o.lipColor), 0, 0);
  }
  g.restore();
}
function pathOf(pts) {
  const p = new Path2D();
  pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y));
  p.closePath();
  return p;
}
var _toothA = null;
var _softLUT = /* @__PURE__ */ new Map();
function softLightLUT(a) {
  let L = _softLUT.get(a);
  if (L) return L;
  L = new Uint8Array(65536);
  for (let s = 0; s < 256; s++) for (let b = 0; b < 256; b++) L[s << 8 | b] = Math.round(255 * (a * softLight(b / 255, s / 255) + (1 - a) * (b / 255)));
  _softLUT.set(a, L);
  return L;
}
function softLight(cb, cs) {
  if (cs <= 0.5) return cb - (1 - 2 * cs) * cb * (1 - cb);
  const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
  return cb + (2 * cs - 1) * (d - cb);
}
function applyTooth(g, W, H, a) {
  const tc = neutralTooth(), S = tc.width;
  if (!_toothA) {
    const d2 = tc.getContext("2d").getImageData(0, 0, S, S).data;
    _toothA = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) _toothA[i] = d2[i * 4];
  }
  const T = _toothA, L = softLightLUT(a), A = Math.round(a * 255), pow2 = (S & S - 1) === 0, mk = S - 1;
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let y = 0, p = 0; y < H; y++) {
    const row = (pow2 ? y & mk : y % S) * S;
    for (let x = 0; x < W; x++, p += 4) {
      const al = d[p + 3], cs = T[row + (pow2 ? x & mk : x % S)];
      if (al === 255) {
        const o = cs << 8;
        d[p] = L[o | d[p]];
        d[p + 1] = L[o | d[p + 1]];
        d[p + 2] = L[o | d[p + 2]];
        continue;
      }
      if (al === 0) {
        d[p] = d[p + 1] = d[p + 2] = cs;
        d[p + 3] = A;
        continue;
      }
      const ab = al / 255, ao = a + ab * (1 - a), s = cs / 255;
      for (let c = 0; c < 3; c++) {
        const b = d[p + c] / 255, bl = (1 - ab) * s + ab * softLight(b, s);
        d[p + c] = Math.round(255 * (a * bl + ab * b * (1 - a)) / ao);
      }
      d[p + 3] = Math.round(255 * ao);
    }
  }
  g.putImageData(img, 0, 0);
}
var _onPrint = null;
function printCard(pts, { pxPerUnit = 64, scale = 1, sheet = null, seed = 1, paint = null, maxPx = 2048, bleed = null, tooth = 0.45, effects = 1, holes = null } = {}) {
  const t0 = performance.now();
  const box = bbox(pts);
  const ppu = Math.min(pxPerUnit * scale, maxPx * scale / Math.max(box.w, box.h));
  const W = Math.max(2, Math.ceil(box.w * ppu)), H = Math.max(2, Math.ceil(box.h * ppu));
  const c = makeCanvas(W, H), g = c.getContext("2d", { willReadFrequently: true });
  const r = rng(seed);
  g.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
  const px = scale / ppu;
  const U = Math.min(box.w, box.h);
  const depthPx = (k = 1) => Math.max(1.2 * scale, Math.min(16 * scale, 0.1 * ppu * k));
  const P = {
    g,
    r,
    box,
    px,
    pts,
    U,
    clip() {
      g.save();
      tracePath(g, pts);
      g.clip();
    },
    unclip() {
      g.restore();
    },
    fill(color) {
      g.fillStyle = color;
      g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h + 2);
    },
    /** Vertical (angle 0) or angled two-colour gradient across the card. */
    gradient(c0, c1, angle = 0) {
      const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, L = Math.max(box.w, box.h) / 2;
      const gr = g.createLinearGradient(cx - Math.sin(angle) * L, cy - Math.cos(angle) * L, cx + Math.sin(angle) * L, cy + Math.cos(angle) * L);
      gr.addColorStop(0, c0);
      gr.addColorStop(1, c1);
      g.fillStyle = gr;
      g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h + 2);
    },
    /** A soft printed shadow inside the outline on the (dx, dy) side (default lower-right), the way illustrators
     *  shade cut shapes lit from the upper left. dx, dy are fractions of the card's smaller side; blurPx is in print
     *  pixels (canvas shadows ignore the transform). */
    innerShade(color, { dx = 0.02, dy = -0.03, blurPx = 10, alpha = 0.5 } = {}) {
      g.save();
      g.shadowColor = rgba(color, alpha);
      g.shadowBlur = blurPx * scale;
      g.shadowOffsetX = -dx * U * ppu;
      g.shadowOffsetY = dy * U * ppu;
      g.beginPath();
      g.rect(box.x0 - box.w, box.y0 - box.h, box.w * 3, box.h * 3);
      for (let i = pts.length - 1; i >= 0; i--) (i === pts.length - 1 ? g.moveTo : g.lineTo).call(g, pts[i][0], pts[i][1]);
      g.closePath();
      g.fillStyle = "#000";
      g.fill("evenodd");
      g.restore();
    },
    /** Pattern marks, clipped. Organic: 'leaf' | 'dab' | 'dot' | 'tick' | 'scallop' | 'scale' | 'wave' | 'hatch'.
     *  Built: 'brick' | 'panel' (grooved plates) | 'rivet' | 'stripe' | 'window' (lit grid; `lit` share, `dark` colour).
     *  size is a FRACTION of the card's smaller side (0.03-0.12 typical); width is a stroke width in print pixels;
     *  light = highlight / lip colour for scale, rivet, panel. */
    marks(kind, { color = "#000", alpha = 0.5, size: sizeRel = 0.06, units = false, density = 1, angle = 0, region = box, width = 1.2, light = "rgba(255,248,232,0.55)", lit = 0.7, dark = null } = {}) {
      const size = Math.max(units ? sizeRel : sizeRel * U, 2 * px);
      const F = new Path2D(), S = new Path2D(), LF = new Path2D(), LS = new Path2D(), DF = new Path2D();
      const arcP = (P2d, x, y, rad, a0 = 0, a1 = Math.PI * 2, ccw = false) => {
        P2d.moveTo(x + Math.cos(a0) * rad, y + Math.sin(a0) * rad);
        P2d.arc(x, y, rad, a0, a1, ccw);
      };
      const { x0, y0, x1, y1 } = region;
      if (["hatch", "tick", "wave", "scallop", "brick", "scale", "panel", "rivet", "stripe", "window"].includes(kind)) {
        const gap = size * 1.6 / density;
        let row = 0;
        for (let y = y0 + gap * 0.5; y < y1 + gap; y += gap, row++) {
          const off = kind === "panel" || kind === "window" ? 0 : row % 2 * gap * 0.5;
          if (kind === "hatch") {
            S.moveTo(x0 - 1, y);
            S.lineTo(x1 + 1, y + Math.tan(angle) * (x1 - x0 + 2));
          } else if (kind === "stripe") F.rect(x0 - 1, y, x1 - x0 + 2, gap * 0.38);
          else for (let x = x0 - gap + off; x < x1 + gap; x += gap) {
            const jx = (r() - 0.5) * gap * 0.3, jy = (r() - 0.5) * gap * 0.25;
            if (kind === "tick") {
              S.moveTo(x + jx, y + jy);
              S.lineTo(x + jx + size * 0.15, y + jy + size);
            } else if (kind === "wave") arcP(S, x + jx, y, size * 0.6, Math.PI * 0.15, Math.PI * 0.85);
            else if (kind === "scallop") arcP(S, x, y, gap * 0.52, Math.PI, 0, true);
            else if (kind === "scale") {
              arcP(F, x, y, gap * 0.56, Math.PI, 0, true);
              arcP(LS, x, y + gap * 0.08, gap * 0.42, Math.PI * 0.85, Math.PI * 0.15, true);
            } else if (kind === "panel") {
              S.rect(x, y, gap * 0.96, gap * 0.9);
              LS.moveTo(x + width * px * 1.5, y + gap * 0.9 - width * px * 1.5);
              LS.lineTo(x + width * px * 1.5, y + width * px * 1.5);
              LS.lineTo(x + gap * 0.96, y + width * px * 1.5);
            } else if (kind === "rivet") {
              arcP(F, x, y, size * 0.16);
              arcP(LF, x - size * 0.05, y + size * 0.05, size * 0.065);
            } else if (kind === "window") (r() < lit ? F : DF).rect(x + gap * 0.25, y + gap * 0.15, gap * 0.5, gap * 0.62);
            else S.rect(x, y, gap * 0.92, gap * 0.42);
          }
        }
      } else {
        const n = Math.round((x1 - x0) * (y1 - y0) / (size * size) * 0.55 * density);
        for (let i = 0; i < n; i++) {
          const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), a = angle + (r() - 0.5) * 1.6, s = size * (0.6 + r() * 0.7);
          if (kind === "leaf") {
            F.moveTo(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5);
            F.ellipse(x, y, s * 0.5, s * 0.2, a, 0, Math.PI * 2);
          } else if (kind === "dab") {
            F.moveTo(x + Math.cos(a) * s * 0.35, y + Math.sin(a) * s * 0.35);
            F.ellipse(x, y, s * 0.35, s * 0.28, a, 0, Math.PI * 2);
          } else arcP(F, x, y, s * 0.12);
        }
      }
      g.save();
      g.globalAlpha = alpha;
      g.lineCap = "round";
      g.lineWidth = width * px;
      g.fillStyle = color;
      g.fill(F);
      g.strokeStyle = color;
      g.stroke(S);
      if (kind === "window") {
        g.fillStyle = dark || shade(color, -0.6);
        g.fill(DF);
      }
      g.fillStyle = light;
      g.fill(LF);
      g.strokeStyle = light;
      g.lineWidth = width * (kind === "scale" ? 1.5 : 1) * px;
      g.stroke(LS);
      g.restore();
    },
    /** Any extra drawing in shape units: P.draw(g => { ... }). Flat print: no layer effects. */
    draw(fn) {
      g.save();
      fn(g, P);
      g.restore();
    },
    /**
     * One cut-paper layer laid on the print (see "applique" above). shape: a Path2D or an outline [[x, y], ...] in
     * shape units filled with `color`, or a function (g, P) that FILLS the part itself (several fills, transforms,
     * gradients, several colours: all of it becomes ONE layer, and every separate part in it still gets its own lip and
     * shadow, so batch non-overlapping parts: all the leaves of a crown, all the planks of a fence). Options (multipliers,
     * 0 = off): shadow (short soft warm shadow on what lies below), lip (pale highlight on the lit edges), shade (darker
     * band on the far edges), rim (even pale cut edge all round: big layers such as pine tiers, shingle rows, bands),
     * felt (the layer's own mottle, opt-in); depth = effect size, 1 = 0.1 shape units (about 2 px on screen at the templates' framing); light = toward the key.
     */
    layer(shape2, color = "#000", {
      shadow = 1,
      lip = 1,
      shade: shade2 = 1,
      rim = 0,
      felt = 0,
      depth = 1,
      alpha = 1,
      light = [-0.55, 0.83],
      shadowColor = null,
      lipColor = null,
      shadeColor = null,
      rimColor = null
    } = {}) {
      const M = scratch(0, W, H), mg2 = M.getContext("2d", { willReadFrequently: true });
      mg2.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
      mg2.fillStyle = color;
      mg2.strokeStyle = color;
      mg2.lineCap = "round";
      mg2.lineJoin = "round";
      if (typeof shape2 === "function") shape2(mg2, P);
      else mg2.fill(shape2 instanceof Path2D ? shape2 : pathOf(shape2));
      if (!effects) {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = alpha;
        g.drawImage(M, 0, 0);
        g.restore();
        return;
      }
      appliquePart(g, M, W, H, {
        shadow,
        lip,
        shade: shade2,
        rim,
        felt,
        depth: depthPx(depth),
        alpha,
        light,
        shadowColor: shadowColor || "rgba(58,30,10,0.42)",
        lipColor: lipColor || "#fff3d8",
        shadeColor: shadeColor || "#2e1608",
        rimColor: rimColor || "#f5e4c0"
      }, r);
    },
    /**
     * Draw a piece part by part, back to front: every fill (fill, fillRect) becomes its own cut-paper layer (P.layer
     * effects, colours from the part's fillStyle); strokes, text and images print flat. fn(g, ink): ink(colour) returns
     * the colour for a layered part, ink(colour, 'print') for a flat printed detail (eyes, stripes, tiny dots).
     * opts: P.layer options for every part.
     */
    parts(fn, opts = {}) {
      const M = scratch(0, W, H), mg2 = M.getContext("2d", { willReadFrequently: true });
      mg2.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
      mg2.lineCap = "round";
      mg2.lineJoin = "round";
      let mode = "layer";
      const o = {
        shadow: 1,
        lip: 1,
        shade: 1,
        rim: 0,
        felt: 0,
        alpha: 1,
        light: [-0.55, 0.83],
        shadowColor: "rgba(58,30,10,0.42)",
        lipColor: "#fff3d8",
        shadeColor: "#2e1608",
        rimColor: "#f5e4c0",
        ...opts
      };
      o.depth = depthPx(opts.depth ?? 1);
      const flush = (kind) => {
        if (kind === "layer" && effects) appliquePart(g, M, W, H, o, r);
        else {
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.drawImage(M, 0, 0);
          g.restore();
        }
        mg2.save();
        mg2.setTransform(1, 0, 0, 1, 0, 0);
        mg2.clearRect(0, 0, W, H);
        mg2.restore();
      };
      const proxy = new Proxy(mg2, {
        get(t, k) {
          if (k === "fill" || k === "fillRect") return (...a) => {
            t[k](...a);
            flush(mode);
          };
          if (k === "stroke" || k === "strokeRect" || k === "fillText" || k === "drawImage") return (...a) => {
            t[k](...a);
            flush("print");
          };
          const v = t[k];
          return typeof v === "function" ? v.bind(t) : v;
        },
        set(t, k, v) {
          t[k] = v;
          return true;
        }
      });
      fn(proxy, (c2, how) => {
        mode = how === "print" ? "print" : "layer";
        return c2;
      });
    },
    /** Overlay the felt mottle on everything printed so far (the base sheet of a piece: crowns, walls, bodies). */
    felt(amount = 0.6) {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "source-atop";
      g.globalAlpha = Math.min(1, amount);
      const pat = g.createPattern(feltPattern(), "repeat");
      if (pat.setTransform) pat.setTransform(new DOMMatrix().translateSelf(Math.floor(r() * 256), Math.floor(r() * 256)));
      g.fillStyle = pat;
      g.fillRect(0, 0, W, H);
      g.restore();
    },
    /** Mark parts of the print as lit (windows, lamps, screens): draw them in white (brightness = glow) into a
     *  separate emissive canvas, in shape units. makeCard turns it into an emissive map you can switch at runtime. */
    glow(fn) {
      if (!P.glowCanvas) {
        P.glowCanvas = makeCanvas(W, H);
        const gc2 = P.glowCanvas.getContext("2d");
        gc2.fillStyle = "#000";
        gc2.fillRect(0, 0, W, H);
      }
      const gc = P.glowCanvas.getContext("2d");
      gc.save();
      gc.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
      gc.fillStyle = gc.strokeStyle = "#fff";
      fn(gc, P);
      gc.restore();
    },
    /**
     * The cut edge as it reads in the shipped frames: a thin dark-brown line right at the silhouette (the card's
     * thickness and printed outline, ~1.5-2.5 px on screen) and a pale highlight just inside it ONLY on the edges that
     * face the light (upper left by default), fading to nothing on the shaded side. Never an even band all round
     * (that reads as an outline effect or a sticker), never white, never torn. width = the pale band at its widest, in
     * SHAPE units (~1.5 % of the piece's height); light = direction toward the key in shape space (y up).
     */
    rim({ width = 0.016 * box.h, color = "auto", dark = "auto", darkWidth = null, light = [-0.55, 0.83], wobble = 0.25, alpha = 1, skip = null } = {}) {
      if (color === "auto" || dark === "auto") {
        const s8 = makeCanvas(4, 4), sg2 = s8.getContext("2d", { willReadFrequently: true });
        sg2.drawImage(c, 0, 0, 4, 4);
        const d = sg2.getImageData(0, 0, 4, 4).data;
        let sr2 = 0, sgg = 0, sb2 = 0, sa2 = 0;
        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3] / 255;
          sr2 += d[i] * a;
          sgg += d[i + 1] * a;
          sb2 += d[i + 2] * a;
          sa2 += a;
        }
        const mean2 = toHex(sa2 > 0 ? [sr2 / sa2, sgg / sa2, sb2 / sa2] : [200, 190, 170]);
        if (color === "auto") color = mix(mean2, "#fff3d6", 0.78);
        if (dark === "auto") dark = mix(shade(mean2, -0.55), "#4a2812", 0.5);
      }
      const ll = Math.hypot(light[0], light[1]) || 1, lx = light[0] / ll, ly = light[1] / ll;
      const nz = edgeNoise(r, 61);
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = color;
      const discs = new Path2D();
      let s = 0;
      const cuts = [[pts, 1, skip], ...(holes || []).map((h) => [h, -1, null])];
      for (const [poly, side, sk] of cuts) {
        let area = 0;
        for (let i = 0; i < poly.length; i++) {
          const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
          area += x0 * y1 - x1 * y0;
        }
        const sgn = (area >= 0 ? 1 : -1) * side;
        for (let i = 0; i < poly.length; i++) {
          const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
          const len = Math.hypot(x1 - x0, y1 - y0);
          if (len < 1e-9) continue;
          if (sk && sk(x0, y0, x1, y1)) {
            s += len;
            continue;
          }
          const nx = sgn * (y1 - y0) / len, ny = -sgn * (x1 - x0) / len;
          const facing = Math.max(0, nx * lx + ny * ly);
          const n = Math.max(1, Math.ceil(len / (width * 0.45)));
          for (let j = 0; j < n; j++) {
            const t = j / n, w = width * (0.08 + 1.3 * facing) * (1 + wobble * nz(s / width * 0.35));
            if (w > px * 0.6) {
              const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
              discs.moveTo(cx + w, cy);
              discs.arc(cx, cy, w, 0, Math.PI * 2);
            }
            s += len / n;
          }
        }
      }
      g.fill(discs);
      g.strokeStyle = dark;
      g.globalAlpha = alpha * 0.9;
      g.lineJoin = "round";
      g.lineWidth = 2 * (darkWidth ?? Math.max(width * 0.42, 1.3 * px));
      for (const [poly, , sk] of cuts) {
        if (sk) {
          g.beginPath();
          let open = false;
          for (let i = 0; i < poly.length; i++) {
            const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
            if (sk(x0, y0, x1, y1)) {
              open = false;
              continue;
            }
            if (!open) {
              g.moveTo(x0, y0);
              open = true;
            }
            g.lineTo(x1, y1);
          }
          g.lineCap = "round";
        } else tracePath(g, poly);
        g.stroke();
      }
      g.restore();
    },
    /** Optional faint ink key line just inside the cut (off by default in this style; use for busy grounds only). */
    outline(color, { widthPx = 1.4, misregPx = [0.8, -0.6], alpha = 0.35 } = {}) {
      g.save();
      g.translate(misregPx[0] * px, -misregPx[1] * px);
      tracePath(g, pts);
      g.strokeStyle = rgba(color, alpha);
      g.lineWidth = widthPx * 2 * px;
      g.lineJoin = "round";
      g.stroke();
      g.restore();
    },
    /** Multiply the paper sheet over the print so fibres show through the ink. */
    paper(sh = sheet, strength = 1) {
      if (!sh) return;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "multiply";
      g.globalAlpha = strength;
      const pat = g.createPattern(sh, "repeat");
      if (scale !== 1 && pat.setTransform) pat.setTransform(new DOMMatrix().scale(scale));
      g.fillStyle = pat;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
  };
  P.clip();
  if (paint) paint(P);
  else P.fill("#efe6d2");
  P.unclip();
  P.paper(sheet, 1);
  if (tooth > 0) applyTooth(g, W, H, Math.min(1, tooth));
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "destination-in";
  g.setTransform(ppu, 0, 0, -ppu, -box.x0 * ppu, box.y1 * ppu);
  tracePath(g, pts);
  g.fillStyle = "#000";
  g.fill();
  if (holes && holes.length) {
    g.globalCompositeOperation = "destination-out";
    for (const h of holes) {
      tracePath(g, h);
      g.fill();
    }
  }
  g.restore();
  const m = makeCanvas(8, 8), mg = m.getContext("2d", { willReadFrequently: true });
  mg.drawImage(c, 0, 0, 8, 8);
  const md = mg.getImageData(0, 0, 8, 8).data;
  let sr = 0, sg = 0, sb = 0, sa = 0;
  for (let i = 0; i < md.length; i += 4) {
    const a = md[i + 3] / 255;
    sr += md[i] * a;
    sg += md[i + 1] * a;
    sb += md[i + 2] * a;
    sa += a;
  }
  const mean = sa > 0 ? toHex([sr / sa, sg / sa, sb / sa]) : "#cbb89a";
  if (bleed) {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "destination-over";
    g.fillStyle = bleed;
    g.fillRect(0, 0, W, H);
    g.restore();
  }
  if (_onPrint) _onPrint(performance.now() - t0, W, H);
  return { canvas: c, box, pxPerUnit: ppu, mean, glow: P.glowCanvas || null };
}
function fromDrawing(draw, { w = 2, h = 2, res = 80, simplify = 0.8, name = "" } = {}) {
  const pad = 2, W = Math.ceil(w * res) + pad * 2, H = Math.ceil(h * res) + pad * 2;
  const c = makeCanvas(W, H), g = c.getContext("2d", { willReadFrequently: true });
  g.setTransform(res, 0, 0, -res, pad + w / 2 * res, H - pad);
  g.fillStyle = "#000";
  draw(g);
  const d = g.getImageData(0, 0, W, H).data, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 127;
  const lab = new Int32Array(W * H);
  let best = 0, bestN = 0, all = 0, nLab = 0, sx = -1, sy = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y) || lab[y * W + x]) continue;
    nLab++;
    let n = 0, top = y * W + x;
    const stack = [top];
    lab[top] = nLab;
    while (stack.length) {
      const p = stack.pop(), px = p % W, py = (p - px) / W;
      n++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const nx = px + dx, ny = py + dy, q = ny * W + nx;
        if (inside(nx, ny) && !lab[q]) {
          lab[q] = nLab;
          stack.push(q);
          if (q < top) top = q;
        }
      }
    }
    all += n;
    if (n > bestN) {
      bestN = n;
      best = nLab;
      sx = top % W;
      sy = (top - sx) / W;
    }
  }
  if (sx < 0) return [];
  {
    let edge = 0;
    for (let i = 0; i < W; i++) edge += (inside(i, 0) ? 1 : 0) + (inside(i, H - 1) ? 1 : 0);
    for (let j = 0; j < H; j++) edge += (inside(0, j) ? 1 : 0) + (inside(W - 1, j) ? 1 : 0);
    if (edge > (W + H) * 0.02) console.warn(`papercraft fromDrawing${name ? ' "' + name + '"' : ""} (${w} x ${h}): the drawing runs off its box and is cut there: give it a bigger w / h`);
  }
  if (all - bestN > all * 0.01) console.warn(`papercraft fromDrawing${name ? ' "' + name + '"' : ""} (${w} x ${h}): ${nLab} separate parts; ${Math.round((1 - bestN / all) * 100)} % of the filled area was dropped, the largest part kept (overlap the parts, or cut them as separate cards)`);
  const N = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const out = [[sx, sy]];
  let cx = sx, cy = sy, dir = 7, guard = W * H * 4;
  const mine = (x, y) => inside(x, y) && lab[y * W + x] === best;
  do {
    let found = false;
    for (let k = 0; k < 8; k++) {
      const nd = (dir + 6 + k) % 8, nx = cx + N[nd][0], ny = cy + N[nd][1];
      if (mine(nx, ny)) {
        cx = nx;
        cy = ny;
        dir = nd;
        found = true;
        break;
      }
    }
    if (!found) break;
    out.push([cx, cy]);
  } while ((cx !== sx || cy !== sy) && --guard > 0);
  const rdp = (pts, e) => {
    if (pts.length < 3) return pts;
    let dmax = 0, idx = 0;
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const dd = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
      if (dd > dmax) {
        dmax = dd;
        idx = i;
      }
    }
    return dmax > e ? [...rdp(pts.slice(0, idx + 1), e).slice(0, -1), ...rdp(pts.slice(idx), e)] : [pts[0], pts[pts.length - 1]];
  };
  let far = 0, fd = -1;
  for (let i = 0; i < out.length; i++) {
    const dd = (out[i][0] - sx) ** 2 + (out[i][1] - sy) ** 2;
    if (dd > fd) {
      fd = dd;
      far = i;
    }
  }
  const simp = [...rdp(out.slice(0, far + 1), simplify).slice(0, -1), ...rdp(out.slice(far), simplify)];
  return simp.slice(0, -1).map(([x, y]) => [(x + 0.5 - pad) / res - w / 2, (H - pad - (y + 0.5)) / res]).map(([x, y]) => [x, Math.abs(y) < 1.5 / res ? 0 : y]);
}

// ../cartagena/src/vendor/paperkit/paper-motion.js
var Spring = class {
  constructor({ value = 0, hz = 2.2, zeta = 0.55 } = {}) {
    this.x = value;
    this.v = 0;
    this.target = value;
    this.hz = hz;
    this.zeta = zeta;
  }
  step(dt) {
    const w = 2 * Math.PI * this.hz, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-w * w * (this.x - this.target) - 2 * this.zeta * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  set(target) {
    this.target = target;
  }
  /** Jump to a value at rest (replays, captures, scrubbing). */
  reset(x = 0) {
    this.x = x;
    this.v = 0;
    this.target = x;
    return this;
  }
  get p() {
    return this.x;
  }
  get settled() {
    return Math.abs(this.x - this.target) < 1e-3 && Math.abs(this.v) < 1e-3;
  }
};
var FlapSpring = class {
  constructor({ p = 0, size = 0.4, jitter = 0, quiverJitter = jitter } = {}) {
    const t = Math.min(1, Math.max(0, (size - 0.12) / 0.58));
    const fs = (1.14 + (0.88 - 1.14) * t) * (1 + jitter * 0.03), wob = 1 + t;
    Object.assign(this, {
      fs,
      p,
      v: 0,
      target: p,
      locked: p >= 1,
      atRest: true,
      kUp: 62 * fs * fs,
      cUp: 5 * fs * (1 - 0.5 * t),
      wL: 2 * Math.PI * 4.5 * (1 + quiverJitter * 0.03),
      zL: 0.04 / Math.sqrt(wob),
      dragL: 3.5 / Math.sqrt(wob),
      fricL: 2.2 * fs * (1 + 0.8 * t),
      // every size quivers at 4.5 Hz
      kDn: 10 * fs * fs,
      cDn: 4.5 * fs,
      gDn: 5 * fs * fs,
      antic: 1.2 * fs,
      rest: 0.25,
      minBounce: 0.5 * fs
    });
  }
  /** Jump to p at rest: 0 = lying flat, 1 = standing (replays, captures, scrubbing). */
  reset(p = 0) {
    Object.assign(this, { p, v: 0, target: p, locked: p >= 1, atRest: true });
    return this;
  }
  set(target) {
    if (target === this.target) return;
    if (target === 0 && this.atRest && this.p >= 1) this.v = this.antic;
    this.target = target;
    this.atRest = false;
    if (target === 0) this.locked = false;
  }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n && !this.atRest; i++) {
      let a;
      if (this.target === 1) {
        if (!this.locked && this.p >= 1) this.locked = true;
        a = this.locked ? -this.wL * this.wL * (this.p - 1) - (2 * this.zL * this.wL + this.dragL * Math.abs(this.v) + this.fricL / (Math.abs(this.v) + 0.05)) * this.v : this.kUp * (1 - this.p) - this.cUp * this.v;
      } else {
        a = -this.kDn * this.p - this.cDn * this.v - this.gDn;
        if (this.v > 0) a -= this.cUp * this.v * Math.min(1, this.p);
        if (this.p > 1) a -= this.wL * this.wL * (this.p - 1) + 2 * this.zL * this.wL * this.v;
      }
      this.v += a * h;
      this.p += this.v * h;
      if (this.p <= 0 && this.target === 0) {
        this.p = 0;
        this.v = this.v < -this.minBounce ? -this.v * this.rest : 0;
        if (this.v === 0) this.atRest = true;
      }
      if (this.target === 1 && Math.abs(this.p - 1) < 2e-3 && Math.abs(this.v) < 0.024) {
        this.p = 1;
        this.v = 0;
        this.atRest = true;
      }
    }
    return this.p;
  }
};
function windSway(t, x, z, { amp = 1.5, hz = 0.6, phase = 0, dir = 0.52, heroHeight = 0.6 } = {}) {
  const k = 0.6 / heroHeight;
  x *= k;
  z *= k;
  const dx = Math.cos(dir), dz = Math.sin(dir);
  const a = (x * dx + z * dz) * (2 * Math.PI / 14) - t * (2 * Math.PI / 9) + 1.7 * Math.sin((z * dx - x * dz) * (2 * Math.PI / 14) * 0.6);
  const b = (x * 0.31 - z * 0.95) * (2 * Math.PI / 8) - t * (2 * Math.PI / 5.3);
  const g = 0.5 + 0.32 * Math.sin(a) + 0.18 * Math.sin(b);
  const ph = hz * 2 * Math.PI * t + phase - (x * dx + z * dz) * (2 * Math.PI / 5);
  const e = 0.35 + 0.65 * g;
  return amp * Math.PI / 180 * (0.5 * (g - 0.3) + e * (0.55 * Math.sin(ph) + 0.1 * Math.sin(2.31 * ph + 1.7)));
}
var WalkField = class {
  constructor({ step = 0.75, radius = 0 } = {}) {
    this.items = [];
    this.blocks = [];
    this.solids = [];
    this.step = step;
    this.radius = radius;
    this._side = 0;
    this._free = 0;
  }
  add(surface) {
    this.items.push(surface);
    return surface;
  }
  block(fn) {
    this.blocks.push(fn);
  }
  solid(x, z, r, { base = -Infinity, top = Infinity } = {}) {
    this.solids.push({ x, z, r, base, top });
  }
  /** A wall along a segment (a parapet, a fence, a house front, a rail): blocks within r of it when the surface there is
   *  between base - step and top (a wall on a deck: base = the deck's height). Circles for round things, walls for long. */
  wall(x0, z0, x1, z1, { r = 0.3, base = -Infinity, top = Infinity, name = "wall" } = {}) {
    this.solids.push({ seg: [x0, z0, x1, z1], r, base, top, name });
  }
  _dist(q, x, z) {
    if (!q.seg) return Math.hypot(x - q.x, z - q.z);
    const [x0, z0, x1, z1] = q.seg, dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
  }
  /** What stops the hero at (x, z) coming from height y: null when nothing does. */
  why(x, z, y = 0, feet = true) {
    const s = this._top(x, z);
    if (!s) return "a block (water, a cliff)";
    for (const q of this.solids) if (this._dist(q, x, z) < q.r && s.y >= q.base - this.step && s.y <= q.top) return q.seg ? `${q.name} [${q.seg.map((v) => +v.toFixed(1))}]` : `a solid at [${q.x.toFixed(1)}, ${q.z.toFixed(1)}] r ${q.r.toFixed(2)}`;
    if (Math.abs(s.y - y) > this.step) return `a step of ${(s.y - y).toFixed(2)} (limit ${this.step})${s.y >= 10 ? ": a wall" : ""}`;
    if (feet && this.radius > 0) for (let k = 0; k < 8; k++) {
      const w = this.why(x + Math.cos(k * Math.PI / 4) * this.radius, z + Math.sin(k * Math.PI / 4) * this.radius, s.y, false);
      if (w) return `a foot on ${w}`;
    }
    return null;
  }
  _height(it, x, z) {
    if (!it.isObject3D) return it.heightAt(x, z);
    const w = it.userData.walk, o = w.frame || it, V = it.position.constructor;
    o.updateWorldMatrix(true, false);
    const v = o.worldToLocal(new V(x, 0, z)), hh = w.heightAt(v.x, v.z);
    return hh == null ? null : o.localToWorld(new V(v.x, hh, v.z)).y;
  }
  _top(x, z) {
    let best = null;
    for (const it of this.items) {
      const y = this._height(it, x, z);
      if (y != null && (!best || y > best.y)) best = { y, on: it };
    }
    if (best) return best;
    return this.blocks.some((f) => f(x, z)) ? null : { y: 0, on: null };
  }
  surface(x, z) {
    const s = this._top(x, z);
    if (!s) return null;
    for (const q of this.solids) if (this._dist(q, x, z) < q.r && s.y >= q.base - this.step && s.y <= q.top) return null;
    return s;
  }
  _feet(x, z, y) {
    const r = this.radius;
    if (!(r > 0)) return true;
    for (let k = 0; k < 8; k++) {
      const s = this.surface(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r);
      if (!s || Math.abs(s.y - y) > this.step) return false;
    }
    return true;
  }
  /** Try to move pos by (dx, dz); returns true if it moved (pos.y becomes the new ground height). */
  move(pos, dx, dz) {
    const go = (mx, mz) => {
      if (!mx && !mz) return false;
      const x = pos.x + mx, z = pos.z + mz, s = this.surface(x, z);
      if (s && Math.abs(s.y - pos.y) <= this.step && this._feet(x, z, s.y)) {
        pos.x = x;
        pos.y = s.y;
        pos.z = z;
        return true;
      }
      return false;
    };
    if (go(dx, dz)) {
      if (++this._free > 8) this._side = 0;
      return true;
    }
    this._free = 0;
    const len = Math.hypot(dx, dz), ux = dx / (len || 1), uz = dz / (len || 1);
    const sides = this._side ? [this._side, -this._side] : [1, -1];
    for (const a of [0.35, 0.7, 1.05, 1.4, 1.75]) for (const sd of sides) {
      const c = Math.cos(a), sn = Math.sin(a) * sd, k = len * Math.max(0.35, c);
      if (go((ux * c - uz * sn) * k, (uz * c + ux * sn) * k)) {
        this._side = sd;
        return true;
      }
    }
    return go(dx, 0) || go(0, dz);
  }
  /** Walk pos through waypoints [[x, z], ...] with move() in fixed steps of speed * dt (blockers and the step limit
   *  apply; never a teleport). Returns { reached, trace: [[x, y, z], ...], stuck? }. */
  route(pos, points, { speed = 7, dt = 1 / 60, maxTime = 60, near = 0.25 } = {}) {
    const trace = [[pos.x, pos.y, pos.z]], end = (extra) => ({ reached, of: points.length, trace, y: pos.y, on: this.surface(pos.x, pos.z)?.on ?? null, ...extra });
    const stop = (tx, tz) => {
      const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz) || 1, k = Math.min(d, Math.max(0.3, speed * dt * 4)) / d;
      return end({ stuck: [pos.x, pos.y, pos.z], waypoint: reached, blockedBy: this.why(pos.x + dx * k, pos.z + dz * k, pos.y) || "sliding along a blocker without getting closer" });
    };
    let reached = 0, t = 0;
    for (const [tx, tz] of points) {
      let bestD = Infinity, since = 0;
      while (t < maxTime) {
        const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz);
        if (d < near) {
          reached++;
          break;
        }
        if (d < bestD - 0.02) {
          bestD = d;
          since = 0;
        } else if ((since += dt) > 1) return stop(tx, tz);
        const k = Math.min(d, speed * dt) / d;
        t += dt;
        if (!this.move(pos, dx * k, dz * k)) return stop(tx, tz);
        if (trace.length < 4e3) trace.push([pos.x, pos.y, pos.z]);
      }
      if (t >= maxTime) return end({ stuck: [pos.x, pos.y, pos.z], waypoint: reached });
    }
    return end({});
  }
};

// ../cartagena/src/vendor/paperkit/paperkit-3d.js
function paperTextures(renderer, { color = "#f6efe2", seed = 7, size = 512, unitsPerTile = 6, normalStrength = 2.5, fibres = 1, mottle = 0.05 } = {}) {
  const sheet = paperSheet({ size, color, seed, fibres, mottle });
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;
  map.repeat.set(1 / unitsPerTile, 1 / unitsPerTile);
  const nrm = new THREE.CanvasTexture(normalMap(sheet, normalStrength));
  nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping;
  nrm.anisotropy = aniso;
  nrm.repeat.set(1 / unitsPerTile, 1 / unitsPerTile);
  return { sheet, map, normalMap: nrm, unitsPerTile };
}
var PAPER_LIGHT = {
  wrap: { value: 0.3 },
  // soft terminator: 0 = Lambert, 0.3 day, 0.42 night
  leak: { value: new THREE.Color("#a0602c") },
  // what a shadow lets through, never black: the world's shadow colour (default: a warm ground's day amber; lilac-blue on snow, teal under water, navy at night)
  trans: { value: 0.3 },
  // back-lit glow of thin card
  transTint: { value: new THREE.Color("#ffb070") }
  // warm by day; make it cool and weak at night
};
var LAMBERT_PAPER = (
  /* glsl */
  `
varying vec3 vViewPosition;
uniform float uPaperWrap; uniform vec3 uPaperLeak; uniform float uPaperTrans; uniform vec3 uPaperTransTint;
float gPaperShadow = 1.0; float gPaperShadowT = 1.0;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float nl = dot( geometryNormal, directLight.direction );
  float front = saturate( ( nl + uPaperWrap ) / ( 1.0 + uPaperWrap ) );
  vec3 irradiance = front * directLight.color * mix( uPaperLeak, vec3( 1.0 ), gPaperShadow );
  float back = saturate( ( - nl + 0.1 ) / 1.1 );
  irradiance += back * uPaperTrans * uPaperTransTint * directLight.color * gPaperShadowT;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  gPaperShadow = 1.0; gPaperShadowT = 1.0;
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`
);
var lightsPatched = null;
function paperLightsChunk() {
  if (lightsPatched !== null) return lightsPatched;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const key = "directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]";
  const at = src.indexOf(key);
  if (at < 0) {
    console.warn("papercraft: lights chunk changed; paper shadows fall back to plain multiply");
    lightsPatched = src;
    return src;
  }
  const end = src.indexOf(";", at) + 1;
  const call = src.slice(at + "directLight.color *= ".length, end);
  lightsPatched = src.slice(0, at) + "gPaperShadow = " + call + "\n#ifdef PAPERCRAFT_PCSS\ngPaperShadowT = orLitT;\n#else\ngPaperShadowT = gPaperShadow;\n#endif\n" + src.slice(end);
  return lightsPatched;
}
function paperMaterial({ color = "#ffffff", map = null, normalMap: normalMap2 = null, normalScale = 0.4, side = THREE.FrontSide, emissive = null, emissiveIntensity = 1, vertexColors = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ color, map, normalMap: normalMap2, side, vertexColors });
  if (normalMap2) m.normalScale.set(normalScale, normalScale);
  if (emissive) {
    m.emissive.set(emissive);
    m.emissiveIntensity = emissiveIntensity;
  }
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperWrap = PAPER_LIGHT.wrap;
    shader.uniforms.uPaperLeak = PAPER_LIGHT.leak;
    shader.uniforms.uPaperTrans = PAPER_LIGHT.trans;
    shader.uniforms.uPaperTransTint = PAPER_LIGHT.transTint;
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_lambert_pars_fragment>", LAMBERT_PAPER).replace("#include <lights_fragment_begin>", paperLightsChunk());
  };
  m.customProgramCacheKey = () => "papercraft-paper";
  return m;
}
function cloneMaterial(m) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  return c;
}
function edgeColorFor(printColor, core = "#f4e6c8") {
  const [r, g, b] = toRGB(printColor);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum < 0.42 ? mix(shade(printColor, -0.5), core, 0.06) : mix(shade(printColor, -0.45), core, 0.1);
}
var PRINT_SCALE = 1;
function setPrintScale(k = 1) {
  PRINT_SCALE = Math.max(0.25, Number(k) || 1);
}
function printScale() {
  return PRINT_SCALE;
}
function makeCard(pts, { paint = null, paper, thickness = 0.08, edgeWidth = 0.06, edgeColor = "auto", ink = "#3a291c", keyline = false, contact = { amount: 0.12, height: 0.4 }, pxPerUnit = 64, backRes = 0.5, seed = 1, back = "kraft", tone = 0.04, geomPts = null, materials = null, folds = ["bottom"], rimLight = [-0.55, 0.83], glowColor = "#ffc45a", glow = 2.2, effects = 1, holes = null } = {}) {
  const shapeTHREE = new THREE.Shape((geomPts || pts).map(([x, y]) => new THREE.Vector2(x, y)));
  if (holes && holes.length) shapeTHREE.holes = holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const geo = new THREE.ExtrudeGeometry(shapeTHREE, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -thickness / 2);
  const splitLids = () => {
    const lids = geo.groups.find((g) => g.materialIndex === 0), sides = geo.groups.find((g) => g.materialIndex === 1);
    geo.clearGroups();
    geo.addGroup(lids.start, lids.count / 2, 2);
    geo.addGroup(lids.start + lids.count / 2, lids.count / 2, 0);
    geo.addGroup(sides.start, sides.count, 1);
  };
  if (materials) {
    if (materials.length > 2) splitLids();
    const m = new THREE.Mesh(geo, materials);
    m.castShadow = m.receiveShadow = true;
    m.userData.card = { thickness, outline: geomPts || pts };
    return m;
  }
  const r = rng(seed * 7919 + 13);
  const finish = (P) => {
    if (contact && contact.amount > 0) P.draw((g) => {
      const gr = g.createLinearGradient(0, P.box.y0, 0, P.box.y0 + contact.height);
      const [cr, cg, cb] = contact.color ? toRGB(contact.color) : [60, 34, 14];
      gr.addColorStop(0, `rgba(${cr},${cg},${cb},${contact.amount})`);
      gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      g.fillStyle = gr;
      g.fillRect(P.box.x0 - 1, P.box.y0 - 1, P.box.w + 2, contact.height + 1);
    });
    if (keyline) P.outline(ink);
    if (edgeWidth > 0) P.rim({ width: edgeWidth, color: edgeColor, skip: foldSkip(folds, P.box), light: rimLight });
  };
  const bleed = edgeColor === "auto" ? "#d9c8a8" : edgeColor;
  const front = printCard(pts, { pxPerUnit, scale: PRINT_SCALE, sheet: paper.sheet, seed, bleed, effects, holes, paint: (P) => {
    if (paint) paint(P);
    else P.fill("#efe6d2");
    finish(P);
  } });
  const avg = front.mean;
  const k = 1 + (r() * 2 - 1) * tone;
  const tint = new THREE.Color().setRGB(k * (1 + (k - 1) * 0.35), k, k * (1 - (k - 1) * 0.5));
  const faceMat = (print, flip) => {
    const tex = new THREE.CanvasTexture(print.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = paper.map.anisotropy;
    const { x0, y0, w, h } = front.box;
    tex.repeat.set((flip ? -1 : 1) / w, 1 / h);
    tex.offset.set(flip ? front.box.x1 / w : -x0 / w, -y0 / h);
    const m = paperMaterial({ map: tex, normalMap: paper.normalMap, normalScale: 0.7 });
    m.color.copy(tint);
    if (print.glow && !flip) {
      const e = new THREE.CanvasTexture(print.glow);
      e.colorSpace = THREE.SRGBColorSpace;
      e.repeat.copy(tex.repeat);
      e.offset.copy(tex.offset);
      m.emissiveMap = e;
      m.emissive.set(glowColor);
      m.emissiveIntensity = glow;
    }
    return m;
  };
  const sideMat = paperMaterial({ color: edgeColorFor(avg), map: paper.map, normalMap: paper.normalMap, normalScale: 0.25 });
  const mats = [faceMat(front, false), sideMat];
  if (back === "mirror") {
    mats.push(faceMat({ ...front, glow: null }, true));
    splitLids();
  } else if (back) {
    const backPaint = typeof back === "function" ? back : (P) => {
      P.fill(mix(avg, "#e8d3ac", 0.45));
      P.innerShade("#5a3a20", { alpha: 0.25, blurPx: 10 });
      finish(P);
    };
    const backPrint = printCard(pts.map(([x, y]) => [-x, y]), { pxPerUnit: pxPerUnit * backRes, scale: PRINT_SCALE, sheet: paper.sheet, seed: seed + 1, paint: backPaint, bleed, effects: 0, holes: holes && holes.map((h) => h.map(([x, y]) => [-x, y])) });
    mats.push(faceMat(backPrint, true));
    splitLids();
  }
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.card = { thickness, box: front.box, color: avg, outline: geomPts || pts };
  mesh.userData.setGlow = (v) => {
    if (mats[0].emissiveMap) mats[0].emissiveIntensity = v;
  };
  return mesh;
}
function foldSkip(folds, box) {
  if (!folds || Array.isArray(folds) && !folds.length) return null;
  if (typeof folds === "function") return folds;
  const e = 1e-4 * Math.max(box.w, box.h), on = (v, t) => Math.abs(v - t) < e;
  return (x0, y0, x1, y1) => folds.some((f) => f === "bottom" && on(y0, box.y0) && on(y1, box.y0) || f === "top" && on(y0, box.y1) && on(y1, box.y1) || f === "left" && on(x0, box.x0) && on(x1, box.x0) || f === "right" && on(x0, box.x1) && on(x1, box.x1));
}
function cardClips(root, { tol = 4e-3, grid = 12 } = {}) {
  root.updateMatrixWorld(true);
  const cards = [];
  root.traverse((o) => {
    if (o.isMesh && o.visible && o.userData.card && o.userData.card.outline) cards.push(o);
  });
  const inPoly = (poly, x, y) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const info = cards.map((m, i) => {
    const { outline, thickness } = m.userData.card;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of outline) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const step = Math.max(x1 - x0, y1 - y0) / grid, local = [];
    for (let a = 0; a < grid; a++) for (let b = 0; b < grid; b++) {
      const x = x0 + (x1 - x0) * (a + 0.5) / grid, y = y0 + (y1 - y0) * (b + 0.5) / grid;
      if (inPoly(outline, x, y)) local.push([x, y]);
    }
    for (let k = 0; k < outline.length; k++) {
      const [ax, ay] = outline[k], [bx, by] = outline[(k + 1) % outline.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let s = 0; s < n; s++) local.push([ax + (bx - ax) * s / n, ay + (by - ay) * s / n]);
    }
    const pts = local.map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(m.matrixWorld));
    const e = m.matrixWorld.elements, sz = Math.hypot(e[8], e[9], e[10]);
    return {
      outline,
      half: thickness * sz / 2,
      sz,
      n: new THREE.Vector3(e[8], e[9], e[10]).divideScalar(sz),
      pts,
      inv: m.matrixWorld.clone().invert(),
      box: new THREE.Box3().setFromPoints(pts),
      slot: m.userData.card.slot,
      name: m.name || m.parent?.name || `card ${i}`
    };
  });
  const q = new THREE.Vector3(), out = [];
  const test = (A, B) => {
    const lim = B.half + A.half * Math.abs(A.n.dot(B.n)) - tol;
    let pos = false, neg = false, near = Infinity;
    for (const p of A.pts) {
      q.copy(p).applyMatrix4(B.inv);
      if (!inPoly(B.outline, q.x, q.y)) continue;
      const d = q.z * B.sz;
      near = Math.min(near, Math.abs(d));
      if (d > lim) pos = true;
      else if (d < -lim) neg = true;
    }
    if (pos && neg) return { kind: "through", depth: +near.toFixed(3) };
    if (near < lim) return { kind: "overlap", depth: +(lim + tol - near).toFixed(3) };
    return null;
  };
  for (let i = 0; i < info.length; i++) for (let j = i + 1; j < info.length; j++) {
    const A = info[i], B = info[j];
    if (A.slot != null && A.slot === B.slot) continue;
    if (!A.box.clone().expandByScalar(A.half + B.half).intersectsBox(B.box)) continue;
    const r = test(A, B) || test(B, A);
    if (r) out.push({ a: A.name, b: B.name, ...r });
  }
  return out;
}
function hinge(child, { at = new THREE.Vector3(), yaw = 0, open = 1, size = 0.4, flat = -Math.PI / 2 + 0.01, rest = 0, delay = 0, spring = null } = {}) {
  const pivot = new THREE.Group();
  const yawG = new THREE.Group();
  yawG.position.copy(at);
  yawG.rotation.y = yaw;
  yawG.add(pivot);
  pivot.add(child);
  const s = spring || new FlapSpring({ p: open, size });
  const h = {
    group: yawG,
    pivot,
    spring: s,
    delay,
    wait: 0,
    pending: false,
    open,
    onStart: null,
    sway: 0,
    // extra angle about the SAME fold line (wind): set it every frame, e.g. windSway(t, x, z, { heroHeight })
    set(o, d = h.delay) {
      h.open = o;
      h.wait = d;
      h.pending = true;
    },
    /** Jump to p at rest, nothing pending (replays: reset(0) every hinge, then set(1, delay) again). */
    reset(p = 0) {
      if (s.reset) s.reset(p);
      else Object.assign(s, { x: p, v: 0, target: p });
      h.pending = false;
      h.wait = 0;
      h.open = p;
      h.update(0);
    },
    update(dt) {
      if (h.pending) {
        h.wait -= dt;
        if (h.wait <= 0) {
          h.pending = false;
          if (s.set) s.set(h.open);
          else s.target = h.open;
          if (h.onStart) h.onStart(h);
        }
      }
      const p = s.step(dt);
      pivot.rotation.x = flat + (rest - flat) * p - h.sway * Math.min(1, Math.max(0, p));
      if (child.userData.follow) child.userData.follow(p);
      return p;
    },
    get p() {
      return s.p ?? s.x;
    }
  };
  pivot.rotation.x = flat + (rest - flat) * open;
  return h;
}
function clipHalf(pts, side = 1) {
  const out = [], inside = (p) => p[0] * side >= 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = a[0] / (a[0] - b[0]);
      out.push([0, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
function clipBelow(pts, ymax) {
  const out = [], inside = (p) => p[1] <= ymax;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) {
      const t = (ymax - a[1]) / (b[1] - a[1]);
      out.push([a[0] + (b[0] - a[0]) * t, ymax]);
    }
  }
  return out;
}
var SLOT = 0;
function crossCard(pts, opts = {}) {
  opts = { back: "mirror", halves: "both", main: "full", angle: 90, ...opts };
  const group = new THREE.Group();
  const aGeom = opts.main === "right" ? clipHalf(pts, 1) : opts.main === "left" ? clipHalf(pts, -1) : null;
  const a = makeCard(pts, aGeom ? { ...opts, geomPts: aGeom } : opts);
  const sec = opts.second || {}, own = !!(sec.pts || sec.paint);
  const bOpts = { ...opts, materials: null, seed: (opts.seed ?? 1) + 101, ...sec };
  const bs = bOpts.scale ?? 1, bPts = own ? (bOpts.pts || pts).map(([x, y]) => [x * bs, y * bs]) : pts;
  const t = opts.thickness ?? 0.08;
  const sides = opts.halves === "front" ? [1] : opts.halves === "back" ? [-1] : [1, -1];
  let shared = own ? null : a.material.map((mat) => {
    const c = cloneMaterial(mat);
    c.color.multiplyScalar(0.92);
    return c;
  });
  const setGlow = (v) => {
    if (shared && shared[0].emissiveMap) shared[0].emissiveIntensity = v;
  };
  const halves = sides.map((side) => {
    let geom = clipHalf(bPts, side);
    if (bOpts.ymax != null) geom = clipBelow(geom, own ? bOpts.ymax : bOpts.ymax / bs);
    const m = makeCard(bPts, { ...bOpts, geomPts: geom, materials: shared });
    if (!shared) {
      shared = m.material;
      for (const mat of shared) mat.color.multiplyScalar(0.92);
    }
    if (!own) m.scale.set(bs, bs, 1);
    m.userData.setGlow = setGlow;
    const pivot = new THREE.Group();
    pivot.position.z = side * t * 1.02;
    pivot.add(m);
    return pivot;
  });
  group.add(a, ...halves);
  const slot = ++SLOT;
  a.userData.card.slot = slot;
  for (const h of halves) h.children[0].userData.card.slot = slot;
  const open = opts.angle * Math.PI / 180;
  group.userData.follow = (p) => {
    const k = Math.min(1, Math.max(0, (p - 0.12) / 0.7)), e = k * k * (3 - 2 * k);
    for (const h of halves) h.rotation.y = -open * e;
  };
  group.userData.follow(1);
  return group;
}
function boxFold({ w = 4, d = 3, wallH = 3, roofH = 1.8, overhang = 0.2, paper, seed = 1, thickness = 0.08, edgeWidth = 0.06, paints = {}, rimLight, holes = {}, print = {} } = {}) {
  const g = new THREE.Group();
  const base = { paper, thickness, edgeWidth, back: "kraft", ...rimLight ? { rimLight } : {}, pxPerUnit: print.pxPerUnit ?? 64, effects: print.effects ?? 1 };
  const front = makeCard(shape.rect(w, wallH), { ...base, seed, paint: paints.front, folds: ["bottom", "left", "right"], holes: holes.front || null });
  const gable = (side) => {
    const pts = [[-d / 2, 0], [d / 2, 0], [d / 2, wallH], [0, wallH + roofH], [-d / 2, wallH]].map(([x, y]) => [(x + d / 2) * side, y]);
    const ordered = side > 0 ? pts : pts.slice().reverse();
    const m = makeCard(ordered, {
      ...base,
      seed: seed + (side > 0 ? 3 : 5),
      paint: paints.gable,
      holes: (side > 0 ? holes.right : holes.left) || null,
      folds: (x0, y0, x1, y1) => Math.abs(x0) < 1e-6 && Math.abs(x1) < 1e-6 || Math.abs(y0) < 1e-6 && Math.abs(y1) < 1e-6
    });
    const pv = new THREE.Group();
    pv.position.set(side * w / 2, 0, -thickness);
    pv.add(m);
    return pv;
  };
  const right = gable(1), left = gable(-1);
  const phi = Math.atan2(roofH, d / 2), S = Math.hypot(d / 2, roofH), L = S + overhang;
  const slope = (s, pts, fold) => makeCard(pts, { ...base, seed: seed + s, paint: paints.roof, folds: [fold] });
  const roofF = new THREE.Group();
  roofF.position.set(0, wallH, thickness * 1.1);
  roofF.add(slope(7, shape.rect(w + 2 * overhang, L).map(([x, y]) => [x, y - overhang]), "top"));
  const roofB = new THREE.Group();
  roofB.position.set(0, S, 0);
  roofB.add(slope(9, shape.rect(w + 2 * overhang, L), "bottom"));
  roofF.add(roofB);
  const ridge = new THREE.Group();
  ridge.position.set(0, S, thickness * 1.5);
  roofF.add(ridge);
  g.add(front, right, left, roofF);
  g.userData.parts = { front, right, left, roofFront: roofF, roofBack: roofB, ridge };
  g.userData.ridge = ridge;
  const sm = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  g.userData.follow = (p) => {
    const k1 = sm(0.1, 0.6, p), k2 = sm(0.45, 0.95, p);
    right.rotation.y = Math.PI - Math.PI / 2 * k1;
    left.rotation.y = -Math.PI + Math.PI / 2 * k1;
    roofF.rotation.x = -(Math.PI / 2 - phi) * k2;
    roofB.rotation.x = -2 * phi * k2;
    ridge.rotation.x = -roofF.rotation.x;
  };
  g.userData.follow(1);
  return g;
}
function layeredCard(layers, opts = {}) {
  const g = new THREE.Group();
  layers.forEach((L, i) => {
    const m = makeCard(L.pts, { ...opts, paint: L.paint, seed: (opts.seed ?? 1) + i * 13 });
    m.position.z = L.z ?? i * 0.3;
    g.add(m);
  });
  return g;
}
function fanCard(pts, opts = {}) {
  const { rear = {}, ...o } = opts;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const s = rear.scale ?? 1.14, shift = (rear.shift ?? 0.2) * (x1 - x0), dz = rear.dz ?? -0.12 * (y1 - y0);
  const rp = (rear.pts || pts).map(([x, y]) => [-x * s + shift, y * s]).reverse();
  const g = new THREE.Group();
  const back = makeCard(rp, { ...o, paint: rear.paint || o.paint, seed: (o.seed ?? 1) + 7 });
  for (const m of [].concat(back.material)) if (m.color) m.color.multiplyScalar(rear.tone ?? 0.88);
  back.position.z = dz;
  g.add(back, makeCard(pts, o));
  return g;
}
function prismFold(footprint, { h = 3, roof = "flat", roofH = 1.6, paper, seed = 1, thickness = 0.08, edgeWidth = 0.06, paints = {}, holes = {}, rimLight, print = {} } = {}) {
  const [p0, p1] = footprint, ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), ca = Math.cos(-ang), sa = Math.sin(-ang);
  let fp = footprint.map(([x, z]) => [(x - p0[0]) * ca - (z - p0[1]) * sa, (x - p0[0]) * sa + (z - p0[1]) * ca]);
  const L0 = fp[1][0];
  fp = fp.map(([x, z]) => [x - L0 / 2, z]);
  if (fp.reduce((s2, [, z]) => s2 + z, 0) > 0) fp = fp.map(([x, z]) => [x, -z]);
  const n = fp.length, base = { paper, thickness, edgeWidth, back: "kraft", ...rimLight ? { rimLight } : {}, pxPerUnit: print.pxPerUnit ?? 64, effects: print.effects ?? 1 };
  const pick = (v, i) => Array.isArray(v) ? v[i % v.length] : v;
  const len = (i) => Math.hypot(fp[(i + 1) % n][0] - fp[i][0], fp[(i + 1) % n][1] - fp[i][1]);
  const head = (i) => Math.atan2(-(fp[(i + 1) % n][1] - fp[i][1]), fp[(i + 1) % n][0] - fp[i][0]);
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const g = new THREE.Group(), joints = [], tris = [];
  let per = 0;
  for (let i = 0; i < n; i++) per += len(i);
  let fold = n - 2;
  for (let i = 0, acc = 0; i < n - 1; i++) {
    acc += len(i);
    if (acc >= per / 2 - 1e-6) {
      fold = i;
      break;
    }
  }
  let cx = 0, cz = 0;
  for (const [x, z] of fp) {
    cx += x / n;
    cz += z / n;
  }
  let frame = g;
  for (let i = 0; i < n; i++) {
    const Li = len(i);
    const wall = makeCard(shape.rect(Li, h).map(([x, y]) => [x + Li / 2, y]), {
      ...base,
      seed: seed + i * 7,
      paint: pick(paints.wall, i),
      holes: holes[i] || null,
      folds: (x0, y0, x1, y1) => Math.abs(y0) < 1e-6 && Math.abs(y1) < 1e-6 || Math.abs(x0 - x1) < 1e-6 && (Math.abs(x0) < 1e-6 || Math.abs(x0 - Li) < 1e-6)
    });
    const holder = new THREE.Group();
    if (i === 0) holder.position.x = -Li / 2;
    holder.add(wall);
    frame.add(holder);
    if (roof === "pyramid") {
      const a = head(i), wx = cx - fp[i][0], wz = cz - fp[i][1];
      const ax = wx * Math.cos(a) - wz * Math.sin(a), az = wx * Math.sin(a) + wz * Math.cos(a);
      const sl = Math.hypot(roofH, az), tri = makeCard([[0, 0], [Li, 0], [ax, sl]], { ...base, seed: seed + 101 + i * 7, paint: pick(paints.roof, i), folds: ["bottom"] });
      const pv = new THREE.Group();
      pv.position.set(0, h, 0);
      pv.add(tri);
      holder.add(pv);
      tris.push([pv, Math.atan2(-az, roofH)]);
    }
    if (i < n - 1) {
      const j = new THREE.Group();
      j.position.x = Li;
      holder.add(j);
      joints.push([j, wrapA(head(i + 1) - head(i)), i === fold ? Math.PI : 0]);
      frame = j;
    }
  }
  let lid = null;
  if (roof === "flat") {
    lid = new THREE.Group();
    lid.position.set(0, h, thickness * 0.6);
    const pts = fp.map(([x, z]) => [x, -z]);
    lid.add(makeCard(pts, { ...base, seed: seed + 97, paint: pick(paints.roof, 0), folds: ["bottom"] }));
    const top = new THREE.Group();
    top.rotation.x = Math.PI / 2;
    top.position.set(cx, -cz, thickness * 0.6);
    lid.add(top);
    g.userData.top = top;
    g.add(lid);
  }
  const sm = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  g.userData.follow = (p) => {
    const e = sm(0.15, 0.75, p), e2 = sm(0.55, 0.95, p);
    for (const [j, d, f] of joints) {
      j.rotation.y = f + (d - f) * e;
      if (f) j.position.z = -thickness * 1.3 * (1 - e);
    }
    for (const [pv, th] of tris) pv.rotation.x = -th * e2;
    if (lid) lid.rotation.x = -(Math.PI / 2) * e2;
  };
  g.userData.follow(1);
  g.userData.footprint = fp;
  return g;
}
function platform({ w = 4, d = 3, h = 2, paper, paints = {}, support = true, seed = 1, thickness = 0.08, edgeWidth = 0.06, facePts = null, deckPts = null, supportPts = null, rimLight, holes = {}, print = {} } = {}) {
  const g = new THREE.Group();
  const base = { paper, thickness, edgeWidth, back: "kraft", ...rimLight ? { rimLight } : {}, pxPerUnit: print.pxPerUnit ?? 64, effects: print.effects ?? 1 };
  const face = makeCard(facePts || shape.rect(w, h), { ...base, seed, paint: paints.face, folds: ["bottom", "top"], holes: holes.face || null });
  const deckPivot = new THREE.Group();
  deckPivot.position.set(0, h, 0);
  const deck = makeCard(deckPts || shape.rect(w, d), { ...base, seed: seed + 3, paint: paints.deck, folds: support ? ["bottom", "top"] : ["bottom"] });
  deckPivot.add(deck);
  const deckFrame = new THREE.Group();
  deckFrame.rotation.x = Math.PI / 2;
  deckFrame.position.z = thickness / 2;
  deckPivot.add(deckFrame);
  g.add(face, deckPivot);
  let back = null;
  if (support) {
    back = new THREE.Group();
    back.position.set(0, d, -thickness);
    const sc = makeCard(supportPts || shape.rect(w * 0.9, h).map(([x, y]) => [x, y - h]), { ...base, seed: seed + 5, paint: paints.support, folds: ["top", "bottom"], holes: holes.support || null });
    back.add(sc);
    deckPivot.add(back);
  }
  g.userData.deck = deckFrame;
  g.userData.walk = { frame: deckFrame, heightAt: (x, z) => Math.abs(x) <= w / 2 + 0.12 && z <= 0.12 && z >= -d - 0.12 ? 0 : null, w, d, h };
  g.userData.follow = () => {
    const a = g.parent ? g.parent.rotation.x : 0;
    deckPivot.rotation.x = -Math.PI / 2 - a;
    if (back) back.rotation.x = a + Math.PI / 2;
  };
  g.userData.follow(1);
  return g;
}
function clusterLayout(x, z, { n = 4, size = 1, seed = 1, spread = 0.5 } = {}) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * (0.14 + 0.05 * Math.ceil(i / 2)) * size * (1 + spread);
    out.push({ x: x + side + (r() - 0.5) * 0.08 * size, z: z + i * 0.07 * size * (1 + spread * 2), scale: Math.pow(0.91, i), yaw: (r() - 0.5) * 0.5 });
  }
  return out;
}
function enableSoftShadows(light, { softness = 0.26, maxPenumbra = 1.2, minPenumbra = 0.02, sheet = 0.3, blockerSamples = 16, filterSamples = 24 } = {}) {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes("papercraftPCSS")) return true;
  const cam = light.shadow.camera;
  const width = cam.right - cam.left, range = cam.far - cam.near;
  const f = (v) => v.toFixed(6);
  const fn = (
    /* glsl */
    `
#define PAPERCRAFT_PCSS
#define OR_SEARCH_UV ${f(maxPenumbra / width)}
#define OR_PENUMBRA ${f(range * softness / width)}
#define OR_MIN_UV ${f(minPenumbra / width)}
#define OR_THICK ${f(sheet / range)}
float orLitT = 1.0;
float orIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec2 orVogel( int i, int n, float phi ) { float r = sqrt( ( float( i ) + 0.5 ) / float( n ) ); float t = float( i ) * 2.39996323 + phi; return vec2( cos( t ), sin( t ) ) * r; }
float papercraftPCSS( sampler2D sm, vec2 uv, float zr ) {
  float phi = orIGN( gl_FragCoord.xy ) * 6.2831853;
  float blk = 0.0; float n = 0.0;
  for ( int i = 0; i < ${blockerSamples}; i ++ ) {
    float d = textureLod( sm, uv + orVogel( i, ${blockerSamples}, phi ) * OR_SEARCH_UV, 0.0 ).r;
    if ( d < zr ) { blk += d; n += 1.0; }
  }
  if ( n < 0.5 ) { orLitT = 1.0; return 1.0; }
  blk /= n;
  float rad = clamp( ( zr - blk ) * OR_PENUMBRA, OR_MIN_UV, OR_SEARCH_UV );
  float s = 0.0; float st = 0.0;
  for ( int i = 0; i < ${filterSamples}; i ++ ) {
    float d = textureLod( sm, uv + orVogel( i, ${filterSamples}, phi + 1.7 ) * rad, 0.0 ).r;
    s += step( zr, d ); st += step( zr - OR_THICK, d );
  }
  orLitT = st / float( ${filterSamples} );
  return s / float( ${filterSamples} );
}
`
  );
  const basic = chunk.lastIndexOf("float getShadow( sampler2D shadowMap");
  const read = "float depth = texture2D( shadowMap, shadowCoord.xy ).r;";
  const at = basic < 0 ? -1 : chunk.indexOf(read, basic);
  if (at < 0) {
    console.warn("papercraft: shadow chunk changed in this three version; soft shadows disabled");
    return false;
  }
  const patched = chunk.slice(0, at) + "return mix( 1.0, papercraftPCSS( shadowMap, shadowCoord.xy, shadowCoord.z ), shadowIntensity );\n" + chunk.slice(at);
  THREE.ShaderChunk.shadowmap_pars_fragment = patched.replace("#ifdef USE_SHADOWMAP", "#ifdef USE_SHADOWMAP\n" + fn);
  return true;
}
function paperLights(scene, { key = "#ffdcb2", keyIntensity = 3, keyDir = [-0.8, 0.95, 0.55], fill = "#f2dcc2", fillIntensity = 0.95, fillDir = [0.45, 0.5, 1], sky = "#fff0da", ground = "#b39a78", skyIntensity = 0.42, target = new THREE.Vector3(), shadowExtent = 30, mapSize = 2048, distance = 60 } = {}) {
  const k = new THREE.DirectionalLight(key, keyIntensity);
  k.position.copy(target).addScaledVector(new THREE.Vector3(...keyDir).normalize(), distance);
  k.target.position.copy(target);
  k.castShadow = true;
  const s = k.shadow;
  s.mapSize.set(mapSize, mapSize);
  s.camera.left = -shadowExtent;
  s.camera.right = shadowExtent;
  s.camera.top = shadowExtent;
  s.camera.bottom = -shadowExtent;
  s.camera.near = distance * 0.4;
  s.camera.far = distance * 1.6;
  s.bias = -4e-4;
  s.normalBias = 0.02;
  const f = new THREE.DirectionalLight(fill, fillIntensity);
  f.position.copy(target).addScaledVector(new THREE.Vector3(...fillDir).normalize(), distance);
  f.target.position.copy(target);
  const h = new THREE.HemisphereLight(sky, ground, skyIntensity);
  scene.add(k, k.target, f, f.target, h);
  return { key: k, fill: f, sky: h };
}
function fitShadow(lights, center) {
  const k = lights.key, cam = k.shadow.camera, texel = (cam.right - cam.left) / k.shadow.mapSize.x;
  const c = new THREE.Vector3(Math.round(center.x / texel) * texel, center.y, Math.round(center.z / texel) * texel);
  for (const L of [lights.key, lights.fill]) {
    if (!L) continue;
    const off = L.position.clone().sub(L.target.position);
    L.target.position.copy(c);
    L.position.copy(c).add(off);
    L.target.updateMatrixWorld();
  }
}
var LENS_DEFAULTS = {
  // depth of field. band / ramp = fractions of the height of a 16:9 frame (post.bandScale converts them for another
  // shape); maxBlur = radius in px for a 1080 px short side
  focusBand: 0.26,
  ramp: 0.34,
  maxBlur: 14,
  nearGain: 1.6,
  farGain: 1,
  depthWeight: 0.8,
  taps: 40,
  highlightBoost: 0.35,
  // light falloff across the frame (warmer, brighter toward the key side), as a fraction at the frame edge
  falloff: 0.12,
  falloffTint: 0.07,
  // silhouette depth line: a thin darker line where a card stands in front of something further away
  edgeLine: 0.3,
  edgeLineColor: "#c2aa94",
  edgeLinePx: 1.1,
  // subtle: the printed rim is the edge; depth is single-sample
  // contact occlusion (SSAO) tinted with the world's shadow colour: every stand-up piece visibly touches the page.
  // radius / bias in world units (~0.4 x hero height / ~0.02 x hero height); grey AO reads as dirt (aoTint default:
  // a warm ground's umber; match it to the leak in other light)
  ao: 1.2,
  aoRadius: 1.6,
  aoBias: 0.08,
  aoTint: "#5a3214",
  // grade
  exposure: 0.8,
  tint: [1.02, 0.99, 0.97],
  saturation: 0.95,
  contrast: 1.1,
  greenDesat: 0.25,
  shadowTint: "#3a200c",
  shadowLift: 0.03,
  // haze: fade toward a colour with GROUND distance from the focus point (world units), applied in display space;
  // subtle and far only (never a colour fog over the frame)
  haze: "#d8bf8e",
  hazeStart: 34,
  hazeEnd: 95,
  hazeAmount: 0.3,
  vignette: 0.05,
  vignetteColor: "#2a170b",
  grain: 0.012,
  grainSize: 1.3,
  chroma: 0.55,
  sharpen: 0.3
};
var VERT = (
  /* glsl */
  `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`
);
var COMMON = (
  /* glsl */
  `
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uNear; uniform float uFar;
uniform vec4 uDof;  // focusY (0..1 from bottom), focus view depth, band, ramp
uniform vec4 uDof2; // max blur px, near gain, far gain, depth weight
uniform float uKD;  // relative depth error -> frame-height fraction: 1 / (fovY * cot(pitch))
varying vec2 vUv;
float rawDepth( vec2 uv ) { return textureLod( tDepth, uv, 0.0 ).r; }
float viewDepth( vec2 uv ) { return -perspectiveDepthToViewZ( rawDepth( uv ), uNear, uFar ); }
float coc( vec2 uv ) {
  float z = viewDepth( uv );
  float c = mix( uv.y - uDof.x, ( z - uDof.y ) / uDof.y * uKD, uDof2.w );
  float a = clamp( ( abs( c ) - uDof.z * 0.5 ) / uDof.w, 0.0, 1.0 );
  a = a * a * ( 3.0 - 2.0 * a ) * 0.35 + a * 0.65;
  return min( a * ( c < 0.0 ? uDof2.y : uDof2.z ), 1.0 ) * uDof2.x;
}
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
// white-noise hash (no diagonal structure: interleaved gradient noise needs TAA to vanish, without it the blur shows
// a fine diagonal hatch that the references do not have)
float hash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
`
);
var DOF_FRAG = COMMON + /* glsl */
`
uniform float uBoost;
void main() {
  vec2 texel = 1.0 / uRes;
  vec3 base = textureLod( tColor, vUv, 0.0 ).rgb;
  float c = coc( vUv );
  if ( c < 0.6 ) { gl_FragColor = vec4( base, 1.0 ); return; }
  float phi = hash12( gl_FragCoord.xy ) * 6.2831853;
  vec3 acc = base; float wsum = 1.0;
  for ( int i = 0; i < TAPS; i ++ ) {
    float tr = pow( ( float( i ) + 0.5 ) / float( TAPS ), 0.75 );   // centre-dense radii ...
    float t = float( i ) * 2.39996323 + phi;
    vec2 o = vec2( cos( t ), sin( t ) ) * tr * c;
    vec2 uv = vUv + o * texel;
    float d = length( o );
    float w = smoothstep( d - 1.0, d + 1.0, coc( uv ) ) * pow( tr, 0.6667 ); // ... re-weighted to the area; tap must reach us
    vec3 s = min( textureLod( tColor, uv, 0.0 ).rgb, vec3( 24.0 ) );
    w *= 1.0 + uBoost * min( dot( s, vec3( 0.2126, 0.7152, 0.0722 ) ), 6.0 );
    acc += s * w; wsum += w;
  }
  gl_FragColor = vec4( acc / wsum, 1.0 );
}
`;
var GRADE_FRAG = COMMON + /* glsl */
`
uniform sampler2D tSharp;
uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uFocusW; uniform vec3 uRight; uniform float uFallR;
uniform vec4 uGrade;   // exposure, contrast, saturation, shadow lift
uniform vec3 uTint; uniform vec3 uShadowTint; uniform float uGreen;
uniform vec4 uFall;    // falloff, tint, edge line strength, edge line px
uniform vec3 uEdgeCol;
uniform vec4 uAo;      // strength, world radius, bias, -
uniform vec3 uAoTint; uniform vec2 uProjXY;
uniform vec3 uHaze; uniform vec3 uHazeP;
uniform vec4 uLens;    // vignette, grain, grain px, chroma px
uniform vec3 uVignetteColor; uniform float uTime; uniform float uSharpen;
vec3 aces( vec3 x ) { return clamp( ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ), 0.0, 1.0 ); }
vec3 toSRGB( vec3 c ) { c = max( c, 0.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
vec3 viewAt( vec2 uv ) { vec4 v = uInvProj * vec4( uv * 2.0 - 1.0, rawDepth( uv ) * 2.0 - 1.0, 1.0 ); return v.xyz / v.w; }
float contactAO( vec2 uv, vec2 texel ) {
  vec3 P = viewAt( uv );
  if ( -P.z > uFar * 0.9 ) return 1.0;
  vec3 pr = viewAt( uv + vec2( texel.x, 0.0 ) ), pl = viewAt( uv - vec2( texel.x, 0.0 ) );
  vec3 pu = viewAt( uv + vec2( 0.0, texel.y ) ), pd = viewAt( uv - vec2( 0.0, texel.y ) );
  vec3 dx = abs( pr.z - P.z ) < abs( P.z - pl.z ) ? pr - P : P - pl;   // smaller-difference neighbours: no smear
  vec3 dy = abs( pu.z - P.z ) < abs( P.z - pd.z ) ? pu - P : P - pd;   // across silhouettes
  vec3 N = normalize( cross( dx, dy ) );
  float R = uAo.y;
  vec2 rUv = R * uProjXY / ( 2.0 * max( -P.z, 1e-3 ) );
  float phi = ign( gl_FragCoord.xy * 1.37 ) * 6.2831853, occ = 0.0;
  for ( int i = 0; i < 10; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 10.0 ), t = float( i ) * 2.39996323 + phi;
    vec3 v = viewAt( uv + vec2( cos( t ), sin( t ) ) * r * rUv ) - P;
    float dv = dot( v, v );
    float fall = clamp( 1.0 - dv / ( R * R ), 0.0, 1.0 );
    occ += min( max( dot( v, N ) - uAo.z, 0.0 ) / ( dv + 1e-4 ) * R, 1.6 ) * fall;
  }
  return clamp( 1.0 - uAo.x * occ / 10.0, 0.0, 1.0 );
}
vec3 worldAt( vec2 uv, float depth ) {
  vec4 v = uInvProj * vec4( uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0 );
  return ( uCamWorld * vec4( v.xyz / v.w, 1.0 ) ).xyz;
}
void main() {
  vec2 texel = 1.0 / uRes;
  vec2 d = vUv - 0.5;
  float c = coc( vUv );
  // the DOF pass output, with a tiny lateral chromatic aberration toward the frame edges
  vec2 ca = d * dot( d, d ) * 4.0 * uLens.w * texel;
  vec3 col = vec3( texture2D( tColor, vUv + ca ).r, texture2D( tColor, vUv ).g, texture2D( tColor, vUv - ca ).b );
  // inside the blur: average away the gather's residual sampling noise (the references' blur is creamy)
  if ( c > 2.0 ) {
    float rr = min( c * 0.18, 3.0 ); vec3 sm = col;
    for ( int k = 0; k < 6; k ++ ) { float a = float( k ) * 1.0471976 + 0.5; sm += texture2D( tColor, vUv + vec2( cos( a ), sin( a ) ) * rr * texel ).rgb; }
    col = mix( col, sm / 7.0, smoothstep( 2.0, 5.0, c ) );
  }
  // in focus: a light unsharp mask (the bite of a macro lens)
  if ( c < 0.6 && uSharpen > 0.0 ) {
    vec3 n = texture2D( tSharp, vUv + vec2( texel.x, 0.0 ) ).rgb + texture2D( tSharp, vUv - vec2( texel.x, 0.0 ) ).rgb
           + texture2D( tSharp, vUv + vec2( 0.0, texel.y ) ).rgb + texture2D( tSharp, vUv - vec2( 0.0, texel.y ) ).rgb;
    col += clamp( ( col - n * 0.25 ) * uSharpen, -0.25, 0.25 ) * ( 1.0 - c / 0.6 );
  }
  float depth = rawDepth( vUv );
  vec3 wp = worldAt( vUv, depth );
  // contact occlusion in the world's shadow tint (faded out inside the blur, where a sharp AO edge would give it away)
  if ( uAo.x > 0.0 ) col *= mix( uAoTint, vec3( 1.0 ), mix( contactAO( vUv, texel ), 1.0, smoothstep( 2.0, 8.0, c ) ) );
  // light falloff across the frame (world space, so every material gets it): brighter / warmer toward the key side
  float t = clamp( dot( wp - uFocusW, uRight ) / uFallR, -1.0, 1.0 );
  col *= ( 1.0 - uFall.x * t ) * vec3( 1.0 - uFall.y * 0.5 * t, 1.0, 1.0 + uFall.y * t );
  // silhouette depth line: this pixel is in front of something much further away nearby -> slightly darker
  if ( uFall.z > 0.0 ) {
    float z = viewDepth( vUv ), r = uFall.w;
    float zf = max( max( viewDepth( vUv + vec2( r, 0.0 ) * texel ), viewDepth( vUv - vec2( r, 0.0 ) * texel ) ),
                    max( viewDepth( vUv + vec2( 0.0, r ) * texel ), viewDepth( vUv - vec2( 0.0, r ) * texel ) ) );
    float zs = 0.0035 * z;
    float line = smoothstep( zs, zs * 2.6, zf - z ) * uFall.z * ( 1.0 - smoothstep( 1.5, 4.0, c ) );
    col = mix( col, col * uEdgeCol, clamp( line, 0.0, 1.0 ) );
  }
  // grade: exposure x white balance -> ACES -> saturation -> sRGB -> contrast about 0.42
  col = aces( col * uGrade.x * uTint );
  float l = luma( col );
  col = max( mix( vec3( l ), col, uGrade.z ), 0.0 );
  col = toSRGB( col );
  col = ( col - 0.42 ) * uGrade.y + 0.42;
  // tame saturated yellow-green toward a muted paper green (hue-masked); under a warm key grey teals fall in the mask
  // too: greenDesat <= 0.1 for teal-led worlds, lower it when the brief's greens are fresh (look.md sections 7, 9)
  float gm = smoothstep( 0.1, 0.3, col.g - col.b ) * smoothstep( -0.2, -0.05, col.g - col.r ) * uGreen;
  col = mix( col, mix( vec3( luma( col ) ), col, 0.45 ) * vec3( 0.97, 1.0, 1.03 ), clamp( gm, 0.0, 1.0 ) );
  // lift the deepest tones toward shadowTint (the world's shadow hue: umber on a warm ground, navy at night), never black
  col += uShadowTint * uGrade.w * ( 1.0 - smoothstep( 0.0, 0.45, l ) );
  // haze toward an exact display colour with ground distance from the focus point, counted only away from the camera
  // and sideways (the near foreground of a wide shot must never pale)
  vec2 rel = wp.xz - uFocusW.xz; vec2 rg = normalize( uRight.xz ); vec2 fg = vec2( -rg.y, rg.x );
  float hd = length( vec2( dot( rel, rg ) * 0.75, max( 0.0, -dot( rel, fg ) ) ) );
  float h = depth >= 0.99999 ? 1.0 : smoothstep( uHazeP.x, uHazeP.y, hd );
  col = mix( col, uHaze, h * uHazeP.z );
  // mild warm vignette
  float vg = smoothstep( 0.2, 0.85, length( d * vec2( 1.0, 0.85 ) ) * 1.15 );
  col = mix( col, uVignetteColor, vg * uLens.x );
  // print grain: small, luma-shaped, deterministic per frame (fibre on the surfaces carries the paper, not this)
  vec2 gp = floor( gl_FragCoord.xy / uLens.z );
  float nz = hash12( gp + floor( uTime * 60.0 ) * 17.0 ) - 0.5;
  col += nz * uLens.y * ( 0.35 + 1.3 * sqrt( max( l, 0.0 ) ) * ( 1.0 - 0.6 * l ) ) * ( 1.0 - smoothstep( 1.0, 4.0, c ) ); // none inside the blur: the shipped frames' blur is silky (grain there reads as a screen filter)
  gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
}
`;
function displayColor(hex) {
  const c = new THREE.Color(hex);
  c.convertLinearToSRGB();
  return new THREE.Vector3(c.r, c.g, c.b);
}
function linearColor(hex) {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}
var PaperPost = class {
  constructor(renderer, scene, camera, opts = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.o = { ...LENS_DEFAULTS, ...opts };
    this.focus = new THREE.Vector3();
    renderer.toneMapping = THREE.NoToneMapping;
    const rtOpts = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace };
    this.rtScene = new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, samples: 4 });
    this.rtScene.depthTexture = new THREE.DepthTexture(2, 2);
    this.rtDof = new THREE.WebGLRenderTarget(2, 2, rtOpts);
    const shared = {
      tDepth: { value: this.rtScene.depthTexture },
      uRes: { value: new THREE.Vector2(2, 2) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uDof: { value: new THREE.Vector4() },
      uDof2: { value: new THREE.Vector4() },
      uKD: { value: 1 }
    };
    this.dof = new THREE.ShaderMaterial({
      defines: { TAPS: this.o.taps },
      vertexShader: VERT,
      fragmentShader: DOF_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...shared, tColor: { value: this.rtScene.texture }, uBoost: { value: this.o.highlightBoost } }
    });
    this.grade = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: GRADE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tColor: { value: this.rtDof.texture },
        tSharp: { value: this.rtScene.texture },
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uFocusW: { value: this.focus },
        uRight: { value: new THREE.Vector3(1, 0, 0) },
        uFallR: { value: 30 },
        uGrade: { value: new THREE.Vector4() },
        uTint: { value: new THREE.Vector3() },
        uShadowTint: { value: new THREE.Vector3() },
        uGreen: { value: 0 },
        uFall: { value: new THREE.Vector4() },
        uEdgeCol: { value: new THREE.Vector3() },
        uAo: { value: new THREE.Vector4() },
        uAoTint: { value: new THREE.Vector3() },
        uProjXY: { value: new THREE.Vector2(1, 1) },
        uHaze: { value: new THREE.Vector3() },
        uHazeP: { value: new THREE.Vector3() },
        uLens: { value: new THREE.Vector4() },
        uVignetteColor: { value: new THREE.Vector3() },
        uTime: { value: 0 },
        uSharpen: { value: 0 }
      }
    });
    this.debug = new THREE.ShaderMaterial({
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...shared, tColor: { value: this.rtScene.texture } },
      fragmentShader: COMMON + "void main(){ float c = coc( vUv ) / max( uDof2.x, 1.0 ); float s = mix( vUv.y - uDof.x, ( viewDepth( vUv ) - uDof.y ) / uDof.y * uKD, uDof2.w ); gl_FragColor = vec4( s > 0.0 ? c : 0.0, s < 0.0 ? c : 0.0, 0.0, 1.0 ) + vec4( texture2D( tColor, vUv ).rgb * 0.25, 0.0 ); }"
    });
    this.view = 0;
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dof);
    this.quad.frustumCulled = false;
    this.apply();
  }
  /** Re-read this.o (call after changing options at runtime). */
  apply() {
    const o = this.o, u = this.grade.uniforms;
    u.uGrade.value.set(o.exposure, o.contrast, o.saturation, o.shadowLift);
    u.uTint.value.set(...o.tint);
    u.uShadowTint.value.copy(displayColor(o.shadowTint));
    u.uGreen.value = o.greenDesat;
    u.uEdgeCol.value.copy(linearColor(o.edgeLineColor));
    u.uAo.value.set(o.ao, o.aoRadius, o.aoBias, 0);
    u.uAoTint.value.copy(linearColor(o.aoTint));
    u.uHaze.value.copy(displayColor(o.haze));
    u.uHazeP.value.set(o.hazeStart, o.hazeEnd, o.hazeAmount);
    u.uVignetteColor.value.copy(displayColor(o.vignetteColor));
    u.uSharpen.value = o.sharpen;
    this.dof.uniforms.uBoost.value = o.highlightBoost;
  }
  setSize(w, h) {
    const pr = this.renderer.getPixelRatio(), W = Math.round(w * pr), H = Math.round(h * pr);
    this.rtScene.setSize(W, H);
    this.rtDof.setSize(W, H);
    this.dof.uniforms.uRes.value.set(W, H);
    this.H = H;
    this.S = Math.min(W, H);
    const taps = Math.round(this.o.taps * Math.min(2.5, Math.max(1, this.S / 1080)));
    if (this.dof.defines.TAPS !== taps) {
      this.dof.defines.TAPS = taps;
      this.dof.needsUpdate = true;
    }
  }
  render(time = 0) {
    const { renderer, scene, camera, o } = this;
    const u = this.dof.uniforms, g = this.grade.uniforms, k = (this.S || 1080) / 1080 * (this.magnify ?? 1), bs = this.bandScale ?? 1;
    camera.updateMatrixWorld();
    const p = this.focus.clone().project(camera);
    const fz = Math.max(0.01, -this.focus.clone().applyMatrix4(camera.matrixWorldInverse).z);
    const fovY = THREE.MathUtils.degToRad(camera.fov);
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const pitch = Math.max(0.05, Math.asin(Math.min(0.999, -fwd.y)));
    u.uKD.value = Math.min(9, 1 / (fovY * (Math.cos(pitch) / Math.sin(pitch))));
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uDof.value.set(THREE.MathUtils.clamp(p.y * 0.5 + 0.5, 0.1, 0.9), fz, o.focusBand * bs, Math.max(0.02, o.ramp * bs));
    u.uDof2.value.set(o.maxBlur * k, o.nearGain, o.farGain, o.depthWeight);
    g.uInvProj.value.copy(camera.projectionMatrixInverse);
    g.uProjXY.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
    g.uCamWorld.value.copy(camera.matrixWorld);
    g.uRight.value.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
    g.uFallR.value = fz * Math.tan(fovY / 2) * camera.aspect * 1.25;
    g.uFall.value.set(o.falloff, o.falloffTint, o.edgeLine, o.edgeLinePx * k);
    g.uLens.value.set(o.vignette, o.grain, o.grainSize * Math.max(1, k), o.chroma * k);
    g.uTime.value = time;
    renderer.setRenderTarget(this.rtScene);
    renderer.render(scene, camera);
    if (this.view === 1) {
      this.quad.material = this.debug;
      renderer.setRenderTarget(null);
      renderer.render(this.quad, this.quadCam);
      return;
    }
    this.quad.material = this.dof;
    renderer.setRenderTarget(this.rtDof);
    renderer.render(this.quad, this.quadCam);
    this.quad.material = this.grade;
    renderer.setRenderTarget(null);
    renderer.render(this.quad, this.quadCam);
  }
};

// ../cartagena/src/vendor/papercraft-kit.js
function attach(object, { renderer, color } = {}) {
  const textures = paperTextures(renderer, { color });
  return { textures, update() {
  }, dispose() {
    textures.map.dispose();
    textures.normalMap.dispose();
  } };
}
export {
  FlapSpring,
  LENS_DEFAULTS,
  PAPER_LIGHT,
  PaperPost,
  Spring,
  WalkField,
  attach,
  boxFold,
  cardClips,
  clipBelow,
  clipHalf,
  cloneMaterial,
  clusterLayout,
  crossCard,
  edgeColorFor,
  enableSoftShadows,
  fanCard,
  fitShadow,
  foldSkip,
  hinge,
  layeredCard,
  makeCard,
  paperLights,
  paperMaterial,
  paperTextures,
  platform,
  printScale,
  prismFold,
  rng,
  setPrintScale,
  windSway
};
