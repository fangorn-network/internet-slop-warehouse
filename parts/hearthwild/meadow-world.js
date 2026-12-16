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
function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), c = (a, b) => hash(seed, xi + a, yi + b) / 4294967296;
  return (c(0, 0) * (1 - u) + c(1, 0) * u) * (1 - v) + (c(0, 1) * (1 - u) + c(1, 1) * u) * v;
}
function fbm(x, y, { seed = 0, octaves = 4, lacunarity = 2, gain = 0.5 } = {}) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2(x, y, seed + o * 1013);
    norm += amp;
    amp *= gain;
    x *= lacunarity;
    y *= lacunarity;
  }
  return sum / norm;
}
var DX = [0, 1, 0, -1];
var DY = [-1, 0, 1, 0];
var flip = (s) => [...String(s)].reverse().join("");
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
function collapse({ width = 16, height = 16, depth = 1, seed = 1, tiles, fixed = [], edge, maxRestarts = 24 } = {}) {
  if (![width, height, depth].every((n) => Number.isInteger(n) && n >= 1) || width * height * depth > 16384) throw RangeError("Invalid grid size (max 16384 cells)");
  if (!Array.isArray(tiles) || !tiles.length || new Set(tiles.map((t) => t.id)).size !== tiles.length) throw Error("Invalid tiles");
  const sides = depth > 1 ? 6 : 4;
  for (const t of tiles) if (!((t.weight ?? 1) > 0) || !(Array.isArray(t.sockets) && t.sockets.length >= sides || Array.isArray(t.neighbors) || Array.isArray(t.allow) && depth === 1)) throw Error(`Invalid tile ${t.id}${depth > 1 ? " (3D needs six sockets)" : ""}`);
  const T = tiles.length, w = tiles.map((t) => t.weight ?? 1), opp = (d) => d < 4 ? (d + 2) % 4 : 9 - d;
  const fits = (a, b, d) => a.sockets && b.sockets ? d < 4 ? String(a.sockets[d]) === flip(b.sockets[opp(d)]) : String(a.sockets[d]) === String(b.sockets[opp(d)]) : a.allow && b.allow ? a.allow[d].includes(b.id) && b.allow[opp(d)].includes(a.id) : !!(a.neighbors?.includes(b.id) && b.neighbors?.includes(a.id));
  const allowed = Array.from({ length: sides }, (_, d) => tiles.map((a) => Uint8Array.from(tiles, (b) => fits(a, b, d) ? 1 : 0)));
  const index = new Map(tiles.map((t, i) => [t.id, i])), layer = width * height;
  for (const f of fixed) {
    const z = f.z ?? 0;
    if (![f.x, f.y, z].every(Number.isInteger) || f.x < 0 || f.y < 0 || z < 0 || f.x >= width || f.y >= height || z >= depth || !index.has(f.id)) throw Error("Invalid fixed tile");
  }
  const outside = typeof edge === "function" ? edge : edge === void 0 ? null : (t, d) => {
    const s = Array.isArray(edge) ? edge[d] : d < 4 ? edge : void 0;
    return s === void 0 || !t.sockets || String(t.sockets[d]) === String(s);
  };
  for (let attempt = 0; attempt <= maxRestarts; attempt++) {
    const random = rng(hash(seed, attempt)), cells = Array.from({ length: layer * depth }, () => tiles.map((_, i) => i));
    let bad = false;
    const step = (i, d) => {
      const x = i % width, y = (i / width | 0) % height, z = i / layer | 0;
      if (d < 4) {
        const nx = x + DX[d], ny = y + DY[d];
        return nx < 0 || ny < 0 || nx >= width || ny >= height ? -1 : i + DX[d] + DY[d] * width;
      }
      const nz = z + (d === 4 ? 1 : -1);
      return nz < 0 || nz >= depth ? -1 : i + (d === 4 ? layer : -layer);
    };
    const propagate = (queue) => {
      for (let q = 0; q < queue.length && !bad; q++) {
        const i = queue[q];
        for (let d = 0; d < sides; d++) {
          const j = step(i, d);
          if (j < 0) continue;
          const next = cells[j].filter((b) => cells[i].some((a) => allowed[d][a][b]));
          if (!next.length) {
            bad = true;
            break;
          }
          if (next.length !== cells[j].length) {
            cells[j] = next;
            queue.push(j);
          }
        }
      }
    };
    const restrict = (i, keep) => {
      const next = cells[i].filter(keep);
      if (!next.length) bad = true;
      else cells[i] = next;
    };
    if (outside) {
      for (let i = 0; i < cells.length && !bad; i++) for (let d = 0; d < sides && !bad; d++) if (step(i, d) < 0) restrict(i, (k) => outside(tiles[k], d));
    }
    for (const f of fixed) if (!bad) restrict((f.z ?? 0) * layer + f.y * width + f.x, (k) => k === index.get(f.id));
    if (!bad) propagate(cells.map((_, i) => i));
    while (!bad) {
      let pick = -1, min = Infinity;
      for (let i = 0; i < cells.length; i++) if (cells[i].length > 1) {
        let sum = 0, sl = 0;
        for (const k of cells[i]) {
          sum += w[k];
          sl += w[k] * Math.log(w[k]);
        }
        const entropy = Math.log(sum) - sl / sum + random() * 1e-6;
        if (entropy < min) {
          min = entropy;
          pick = i;
        }
      }
      if (pick < 0) return { width, height, depth, seed, attempt, cells: cells.map((c) => tiles[c[0]].id) };
      let r = random() * cells[pick].reduce((s, k) => s + w[k], 0), choice = cells[pick].at(-1);
      for (const k of cells[pick]) {
        r -= w[k];
        if (r <= 0) {
          choice = k;
          break;
        }
      }
      cells[pick] = [choice];
      propagate([pick]);
    }
  }
  throw Error("Contradictory tile rules: restart budget exhausted");
}
function flood(world, tiles, { from = 0, passable, solid = () => false }) {
  const { width, height, depth = 1, cells } = world, layer = width * height, by = new Map(tiles.map((t) => [t.id, t]));
  const dist = new Int32Array(cells.length).fill(-1), q = [from], sides = depth > 1 ? 6 : 4;
  dist[from] = 0;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], a = by.get(cells[i]), x = i % width, y = (i / width | 0) % height, z = i / layer | 0;
    for (let d = 0; d < sides; d++) {
      const nx = x + (DX[d] ?? 0), ny = y + (DY[d] ?? 0), nz = z + (d === 4 ? 1 : d === 5 ? -1 : 0);
      if (nx < 0 || ny < 0 || nz < 0 || nx >= width || ny >= height || nz >= depth) continue;
      const j = nz * layer + ny * width + nx;
      if (dist[j] >= 0 || !passable(a.sockets[d], d) || !passable(by.get(cells[j]).sockets[d < 4 ? (d + 2) % 4 : 9 - d], d < 4 ? (d + 2) % 4 : 9 - d)) continue;
      dist[j] = dist[i] + 1;
      q.push(j);
    }
  }
  const open = cells.reduce((n, id) => n + (solid(by.get(id)) ? 0 : 1), 0);
  return { reached: new Set(q), dist, coverage: q.length / Math.max(1, open) };
}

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
var MAXD = 22;
var BIOMES = ["meadow", "woodland", "pinewood", "heath", "fen"];
var BIOME_NAMES = { meadow: "Meadows", woodland: "Old woodland", pinewood: "Pinewood highland", heath: "Heath moor", fen: "Fen" };
var BG = 4;
var REGION = SIZE / BG;
var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
var h01 = (...a) => hash(...a) / 4294967296;
var smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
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
var cellCenter = (cx, cy) => ({ x: -HALF + (cx + 0.5) * CELL, z: -HALF + (cy + 0.5) * CELL });
var cellAt = (x, z) => ({ cx: Math.floor((x + HALF) / CELL), cy: Math.floor((z + HALF) / CELL) });
function layout(seed) {
  for (let k = 0; k < 60; k++) {
    let w;
    try {
      w = collapse({ width: N, height: N, seed: hash(seed, k, 77), tiles: TILES, edge: "g", fixed: [{ ...CAMP_CELL, id: "camp@1" }] });
    } catch {
      continue;
    }
    w.cells = w.cells.map((id, i) => i !== campIndex && id.startsWith("camp") ? id.replace("camp", "end") : id);
    const f = flood(w, TILES, { from: campIndex, passable: (s) => s === "p" });
    const kinds = w.cells.map((id) => BY.get(id).base ?? id);
    const ends = [...f.reached].filter((i) => kinds[i] === "end");
    if (f.reached.size >= 110 && ends.length && kinds.filter((k2) => k2 === "pond").length >= 2 && kinds.includes("stones")) {
      const far = ends.reduce((a, b) => Math.abs(f.dist[b] - 14) < Math.abs(f.dist[a] - 14) ? b : a);
      kinds[far] = "hamlet";
      return { ...w, kinds, reached: f.reached, tries: k, hamletCell: far };
    }
  }
  throw Error("No usable layout for seed " + seed);
}
function bendAt(seed, x, z) {
  return [(fbm(x / 38, z / 38, { seed: seed + 11, octaves: 3 }) - 0.5) * 9, (fbm(x / 38, z / 38, { seed: seed + 23, octaves: 3 }) - 0.5) * 9];
}
function edgePoint(seed, cx, cy, d) {
  const [dx, dy] = DIRS[d], c = cellCenter(cx, cy);
  if (d === 0 || d === 2) {
    const ey = Math.max(cy, cy + dy);
    return { x: c.x + (h01(seed, 1, cx, ey) - 0.5) * CELL * 0.5, z: -HALF + ey * CELL, nx: -dx, nz: -dy };
  }
  const ex = Math.max(cx, cx + dx);
  return { x: -HALF + ex * CELL, z: c.z + (h01(seed, 2, ex, cy) - 0.5) * CELL * 0.5, nx: -dx, nz: -dy };
}
function cubic(a, b, c, d, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push({ x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, z: u * u * u * a.z + 3 * u * u * t * b.z + 3 * u * t * t * c.z + t * t * t * d.z });
  }
  return out;
}
function paths(seed, map) {
  const lines = [], L = CELL * 0.42, ends = [];
  let camp = null;
  for (let cy = 0; cy < N; cy++) for (let cx = 0; cx < N; cx++) {
    const t = BY.get(map.cells[cy * N + cx]), sides = [0, 1, 2, 3].filter((d) => t.sockets[d] === "p");
    if (!sides.length) continue;
    const P = sides.map((d) => edgePoint(seed, cx, cy, d));
    if (sides.length === 2) lines.push(cubic(P[0], { x: P[0].x + P[0].nx * L, z: P[0].z + P[0].nz * L }, { x: P[1].x + P[1].nx * L, z: P[1].z + P[1].nz * L }, P[1], 28));
    else {
      const c = cellCenter(cx, cy), C = { x: c.x + (h01(seed, 3, cx, cy) - 0.5) * CELL * 0.3, z: c.z + (h01(seed, 4, cx, cy) - 0.5) * CELL * 0.3 };
      for (const p of P) lines.push(cubic(p, { x: p.x + p.nx * L, z: p.z + p.nz * L }, { x: C.x - p.nx * L * 0.4, z: C.z - p.nz * L * 0.4 }, C, 20));
      if (sides.length === 1) t.base === "camp" ? camp = { C, dir: P[0] } : ends.push({ ...C, cell: cy * N + cx, dir: P[0] });
    }
  }
  const bent = lines.map((pts) => pts.map((p) => {
    const [dx, dz] = bendAt(seed, p.x, p.z);
    return { x: p.x + dx, z: p.z + dz };
  }));
  const bend = (p) => {
    const [dx, dz] = bendAt(seed, p.x, p.z);
    return { x: p.x + dx, z: p.z + dz };
  };
  const cc = bend(camp.C), cd = bend({ x: camp.dir.x, z: camp.dir.z });
  return { lines: bent, camp: { x: cc.x, z: cc.z, yaw: Math.atan2(cd.x - cc.x, cd.z - cc.z) }, ends: ends.map((e) => {
    const b = bend(e), d = bend(e.dir);
    return { ...b, cell: e.cell, yaw: Math.atan2(d.x - b.x, d.z - b.z) };
  }) };
}
function pathField(lines) {
  const dist = new Float32Array(RES * RES).fill(MAXD);
  for (const pts of lines) for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz || 1e-9;
    const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - MAXD + HALF) / STEP)), i1 = Math.min(RES - 1, Math.ceil((Math.max(a.x, b.x) + MAXD + HALF) / STEP));
    const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - MAXD + HALF) / STEP)), j1 = Math.min(RES - 1, Math.ceil((Math.max(a.z, b.z) + MAXD + HALF) / STEP));
    for (let j = j0; j <= j1; j++) {
      const z = -HALF + (j + 0.5) * STEP;
      for (let i = i0; i <= i1; i++) {
        const x = -HALF + (i + 0.5) * STEP, t = Math.min(1, Math.max(0, ((x - a.x) * abx + (z - a.z) * abz) / l2));
        const dx = x - a.x - abx * t, dz = z - a.z - abz * t, d = Math.sqrt(dx * dx + dz * dz), o = j * RES + i;
        if (d < dist[o]) dist[o] = d;
      }
    }
  }
  return dist;
}
function sampler(data, res, step, vertex) {
  const n = vertex ? res + 1 : res, off = vertex ? 0 : 0.5;
  return (x, z) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x + HALF) / step - off)), fz = Math.min(n - 1.001, Math.max(0, (z + HALF) / step - off));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i;
    return (data[o] * (1 - u) + data[o + 1] * u) * (1 - v) + (data[o + n] * (1 - u) + data[o + n + 1] * u) * v;
  };
}
var BIOME_TILES = [
  { id: "meadow", weight: 3, neighbors: ["meadow", "woodland", "heath", "fen"] },
  { id: "woodland", weight: 3.2, neighbors: ["woodland", "meadow", "pinewood", "fen"] },
  { id: "pinewood", weight: 2.4, neighbors: ["pinewood", "woodland", "heath"] },
  { id: "heath", weight: 2, neighbors: ["heath", "meadow", "pinewood"] },
  { id: "fen", weight: 1.5, neighbors: ["fen", "meadow", "woodland"] }
];
function biomeLayout(seed) {
  const cr = { x: Math.floor(CAMP_CELL.x * CELL / REGION), y: Math.floor(CAMP_CELL.y * CELL / REGION) };
  for (let k = 0; k < 3e3; k++) {
    let w;
    try {
      w = collapse({ width: BG, height: BG, seed: hash(seed, k, 313), tiles: BIOME_TILES, fixed: [{ ...cr, id: "meadow" }] });
    } catch {
      continue;
    }
    const count = (b) => w.cells.filter((c) => c === b).length, at = (x, y) => x < 0 || y < 0 || x >= BG || y >= BG ? null : w.cells[y * BG + x];
    const campNear = [at(cr.x + 1, cr.y), at(cr.x - 1, cr.y), at(cr.x, cr.y - 1), at(cr.x, cr.y + 1)];
    let patches = 0;
    const seen = new Uint8Array(BG * BG);
    for (let s = 0; s < BG * BG; s++) {
      if (seen[s]) continue;
      patches++;
      const q = [s];
      seen[s] = 1;
      for (let h = 0; h < q.length; h++) {
        const i = q[h];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = i % BG + dx, y = (i / BG | 0) + dy, j = y * BG + x;
          if (x >= 0 && y >= 0 && x < BG && y < BG && !seen[j] && w.cells[j] === w.cells[i]) {
            seen[j] = 1;
            q.push(j);
          }
        }
      }
    }
    if (count("woodland") >= 3 && count("pinewood") >= 2 && count("heath") >= 2 && count("fen") >= 1 && count("meadow") >= 3 && campNear.includes("woodland") && patches <= 8) return { cells: w.cells, tries: k, patches };
  }
  throw Error("No biome layout for seed " + seed);
}
function biomeWeights(seed, cells, x, z, out = new Float32Array(5)) {
  const u = (x + HALF) / REGION + (fbm(x / 80, z / 80, { seed: seed + 51, octaves: 3 }) - 0.5) * 0.5, v = (z + HALF) / REGION + (fbm(x / 80, z / 80, { seed: seed + 52, octaves: 3 }) - 0.5) * 0.5;
  out.fill(0);
  const iu = Math.floor(u), iv = Math.floor(v);
  let sum = 0;
  for (let j = iv - 1; j <= iv + 1; j++) for (let i = iu - 1; i <= iu + 1; i++) {
    const b = cells[Math.min(BG - 1, Math.max(0, j)) * BG + Math.min(BG - 1, Math.max(0, i))], du = u - (i + 0.5), dv = v - (j + 0.5);
    const wgt = Math.exp(-(du * du + dv * dv) * 9);
    out[BIOMES.indexOf(b)] += wgt;
    sum += wgt;
  }
  for (let b = 0; b < 5; b++) out[b] /= sum;
  return out;
}
function generate(seed = 1) {
  const map = layout(seed), bio = biomeLayout(seed), P = paths(seed, map);
  const bw = new Float32Array(BRES * BRES * 5), tmp = new Float32Array(5), dom = new Uint8Array(BRES * BRES);
  for (let j = 0; j < BRES; j++) for (let i = 0; i < BRES; i++) {
    const x = -HALF + (i + 0.5) * BSTEP, z = -HALF + (j + 0.5) * BSTEP;
    biomeWeights(seed, bio.cells, x, z, tmp);
    const o = j * BRES + i;
    let best = 0;
    const k = 1 - smooth(35, 70, Math.hypot(x - P.camp.x, z - P.camp.z));
    if (k > 0) {
      for (let b = 0; b < 5; b++) tmp[b] *= 1 - k;
      tmp[0] += k;
    }
    for (let b = 0; b < 5; b++) {
      bw[o * 5 + b] = tmp[b];
      if (tmp[b] > tmp[best]) best = b;
    }
    dom[o] = best;
  }
  const bIndex = (x, z) => Math.min(BRES - 1, Math.max(0, Math.floor((x + HALF) / BSTEP))) + Math.min(BRES - 1, Math.max(0, Math.floor((z + HALF) / BSTEP))) * BRES;
  const biomeAt = (x, z) => BIOMES[dom[bIndex(x, z)]], weightOf = (x, z, b) => bw[bIndex(x, z) * 5 + BIOMES.indexOf(b)];
  const weightsAt = (x, z, out = new Float32Array(5)) => {
    const fx = Math.min(BRES - 1.001, Math.max(0, (x + HALF) / BSTEP - 0.5)), fz = Math.min(BRES - 1.001, Math.max(0, (z + HALF) / BSTEP - 0.5)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j;
    for (let b = 0; b < 5; b++) {
      const a = (k) => bw[k * 5 + b], o = j * BRES + i;
      out[b] = (a(o) * (1 - u) + a(o + 1) * u) * (1 - v) + (a(o + BRES) * (1 - u) + a(o + BRES + 1) * u) * v;
    }
    return out;
  };
  const camp0 = P.camp, ponds = [], rings = [], tors = [];
  map.kinds.forEach((k, i) => {
    if (k !== "pond" && k !== "stones") return;
    const c = cellCenter(i % N, i / N | 0), x = c.x + (h01(seed, 5, i) - 0.5) * 6, z = c.z + (h01(seed, 6, i) - 0.5) * 6;
    if (k === "stones") rings.push({ x, z, r: 6.5 });
    else if (biomeAt(x, z) === "pinewood") {
      tors.push({ x, z, r: 7 + h01(seed, 8, i) * 4 });
      map.kinds[i] = "tor";
    } else ponds.push({ x, z, r: 7 + h01(seed, 7, i) * 3 });
  });
  const hEnd = P.ends.find((e) => e.cell === map.hamletCell), hamlet = makeHamlet(seed, hEnd);
  for (const c of hamlet.cottages) P.lines.push(cubic(hamlet, { x: hamlet.x + (c.door.x - hamlet.x) * 0.4, z: hamlet.z + (c.door.z - hamlet.z) * 0.4 }, { x: c.door.x + Math.sin(c.yaw) * 1.5, z: c.door.z + Math.cos(c.yaw) * 1.5 }, c.door, 12));
  const dist = pathField(P.lines), pathDist = sampler(dist, RES, STEP, false), nearHamlet = (x, z, r) => Math.hypot(x - hamlet.x, z - hamlet.z) < r;
  const R = rng(hash(seed, 99)), camp = camp0;
  for (let t = 0, n = 0; t < 4e3 && n < 26; t++) {
    const x = (R() - 0.5) * (SIZE - 40), z = (R() - 0.5) * (SIZE - 40), r = 3 + R() * 5;
    if (weightOf(x, z, "fen") < 0.7 || pathDist(x, z) < r + 3 || nearHamlet(x, z, r + 20) || ponds.some((p) => Math.hypot(x - p.x, z - p.z) < r + p.r + 3)) continue;
    ponds.push({ x, z, r, pool: true });
    n++;
  }
  const knolls = [];
  for (let t = 0; t < 8e3 && knolls.length < 150; t++) {
    const x = (R() - 0.5) * (SIZE - 20), z = (R() - 0.5) * (SIZE - 20), r = 9 + R() * 12, pd = pathDist(x, z), b = biomeAt(x, z);
    if (b !== "meadow" && b !== "heath" || pd < r + 2.5 || pd > r + 30 || nearHamlet(x, z, r + 18) || Math.hypot(x - camp.x, z - camp.z) < r + 12) continue;
    if (ponds.some((p) => Math.hypot(x - p.x, z - p.z) < r + p.r + 4) || rings.some((p) => Math.hypot(x - p.x, z - p.z) < r + 12) || knolls.some((o) => Math.hypot(x - o.x, z - o.z) < (r + o.r) * 0.55)) continue;
    knolls.push({ x, z, r, h: r * (0.16 + R() * 0.2) });
  }
  const ridge = (x, z, s, oc) => 1 - Math.abs(fbm(x / s, z / s, { seed: s + seed, octaves: oc }) * 2 - 1);
  const shapes = [
    (x, z) => (fbm(x / 110, z / 110, { seed: seed + 1 }) - 0.5) * 16 + (fbm(x / 28, z / 28, { seed: seed + 2, octaves: 3 }) - 0.5) * 2.4,
    // meadow
    (x, z) => (fbm(x / 110, z / 110, { seed: seed + 1 }) - 0.5) * 14 + (fbm(x / 22, z / 22, { seed: seed + 3, octaves: 3 }) - 0.5) * 3.2,
    // woodland
    (x, z) => (fbm(x / 110, z / 110, { seed: seed + 1 }) - 0.5) * 16 + 6 + ridge(x, z, 85, 4) ** 2 * 26 + (fbm(x / 14, z / 14, { seed: seed + 4, octaves: 2 }) - 0.5) * 2.2,
    // pinewood hills
    (x, z) => (fbm(x / 150, z / 150, { seed: seed + 5, octaves: 3 }) - 0.5) * 24 + 3 + (fbm(x / 35, z / 35, { seed: seed + 6, octaves: 3 }) - 0.5) * 3,
    // heath moor
    (x, z) => -3 + (fbm(x / 45, z / 45, { seed: seed + 7, octaves: 2 }) - 0.5) * 1.2
    // fen
  ];
  const wv = new Float32Array(5);
  const base = (x, z) => {
    weightsAt(x, z, wv);
    let h = 0;
    for (let b = 0; b < 5; b++) if (wv[b] > 4e-3) h += wv[b] * shapes[b](x, z);
    return h;
  };
  const ponds2 = ponds.map((p) => ({ ...p, level: base(p.x, p.z) - (p.pool ? 0.35 : 0.55) }));
  const heights = new Float32Array((HRES + 1) * (HRES + 1)), grid = (list, cell) => {
    const g = /* @__PURE__ */ new Map();
    for (const k of list) for (let gx = Math.floor((k.x - k.r * 1.4 + HALF) / cell); gx <= Math.floor((k.x + k.r * 1.4 + HALF) / cell); gx++) for (let gz = Math.floor((k.z - k.r * 1.4 + HALF) / cell); gz <= Math.floor((k.z + k.r * 1.4 + HALF) / cell); gz++) {
      const key2 = gx * 1e3 + gz;
      if (!g.has(key2)) g.set(key2, []);
      g.get(key2).push(k);
    }
    return (x, z) => g.get(Math.floor((x + HALF) / cell) * 1e3 + Math.floor((z + HALF) / cell)) ?? [];
  };
  const knollsAt = grid(knolls, 30), pondsAt = grid(ponds2, 30), torsAt = grid(tors, 30);
  for (let j = 0; j <= HRES; j++) for (let i = 0; i <= HRES; i++) {
    const x = -HALF + i * HSTEP, z = -HALF + j * HSTEP;
    let h = base(x, z);
    for (const k of knollsAt(x, z)) {
      const d = Math.hypot(x - k.x, z - k.z) / k.r;
      if (d < 1) {
        const b = 1 - d * d;
        h += k.h * b * b;
      }
    }
    for (const t of torsAt(x, z)) {
      const d = Math.hypot(x - t.x, z - t.z) / (t.r * 1.4);
      if (d < 1) {
        const b = 1 - d * d;
        h += 3.5 * b * b;
      }
    }
    for (const p of pondsAt(x, z)) {
      const d = Math.hypot(x - p.x, z - p.z) / (p.r * 1.35);
      if (d < 1) {
        const b = 1 - d * d;
        h -= (p.pool ? 1.6 : 2.6) * b * b;
      }
    }
    const pd = pathDist(x, z);
    h -= 0.14 * (1 - smooth(0.4, 1.7, pd));
    if (Math.hypot(x - hamlet.x, z - hamlet.z) < 20) {
      const k = 1 - smooth(14, 20, Math.hypot(x - hamlet.x, z - hamlet.z));
      h = h * (1 - k * 0.7) + base(hamlet.x, hamlet.z) * k * 0.7;
    }
    h += 0.5 * smooth(SIZE * 0.44, HALF, Math.max(Math.abs(x), Math.abs(z)));
    heights[j * (HRES + 1) + i] = h;
  }
  const groundAt = sampler(heights, HRES, HSTEP, true);
  const slopeAt = (x, z) => Math.hypot(groundAt(x + 1, z) - groundAt(x - 1, z), groundAt(x, z + 1) - groundAt(x, z - 1)) / 2;
  const trees = [], occupied = /* @__PURE__ */ new Map(), key = (x, z) => `${Math.floor(x / 3.5)},${Math.floor(z / 3.5)}`;
  const free = (x, z, r) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of occupied.get(`${Math.floor(x / 3.5) + a},${Math.floor(z / 3.5) + b}`) ?? []) if (Math.hypot(o.x - x, o.z - z) < r + o.r) return false;
    return true;
  };
  const claim = (o) => {
    const k = key(o.x, o.z);
    if (!occupied.has(k)) occupied.set(k, []);
    occupied.get(k).push(o);
  };
  const blocked = (x, z, pad) => Math.abs(x) > HALF - 2 || Math.abs(z) > HALF - 2 || pathDist(x, z) < pad || Math.hypot(x - camp.x, z - camp.z) < 9 || nearHamlet(x, z, 22) || ponds2.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 1.2) || rings.some((p) => Math.hypot(x - p.x, z - p.z) < 10) || tors.some((t) => Math.hypot(x - t.x, z - t.z) < t.r);
  const addTree = (x, z, species, scale, spacing = 1.6) => {
    if (blocked(x, z, 3.2 + scale * 1.5)) return false;
    const r = spacing * scale;
    if (!free(x, z, r)) return false;
    trees.push({ id: `tree:${trees.length}`, x, z, y: groundAt(x, z), species, variant: R() * 4 | 0, scale, yaw: R() * Math.PI * 2, r: (species === "birch" ? 0.2 : 0.35) * scale, biome: biomeAt(x, z) });
    claim({ x, z, r });
    return true;
  };
  const MIX = {
    // [density per 100 m², [species, share, scale lo, scale hi, spacing]...]
    meadow: [0.06, ["maple", 0.5, 0.75, 1.3], ["sycamore", 0.35, 0.75, 1.3], ["shrub", 0.15, 0.5, 1.1]],
    woodland: [1.55, ["maple", 0.38, 0.8, 1.35, 1.25], ["sycamore", 0.26, 0.85, 1.35, 1.25], ["birch", 0.12, 0.7, 1.1, 0.9], ["shrub", 0.24, 0.5, 1, 1]],
    pinewood: [1.35, ["pine", 0.5, 0.8, 1.3, 1.05], ["spruce", 0.42, 0.7, 1.25, 1], ["birch", 0.08, 0.7, 1, 0.9]],
    heath: [0.09, ["birch", 0.3, 0.6, 1], ["shrub", 0.55, 0.45, 0.9], ["pine", 0.15, 0.6, 1]],
    fen: [0.22, ["birch", 0.45, 0.6, 1.05], ["shrub", 0.55, 0.7, 1.3]]
  };
  const pick = (b) => {
    const m = MIX[b];
    let r = R();
    for (const s of m.slice(1)) {
      if ((r -= s[1]) <= 0) return s;
    }
    return m[1];
  };
  for (const k of knolls) if (biomeAt(k.x, k.z) === "meadow") {
    const lead = R() < 0.55 ? "maple" : "sycamore", count = Math.round(k.r / 4 + R() * 3);
    for (let n = 0, tries2 = 0; n < count && tries2 < 40; tries2++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * k.r * 0.7, sp = R() < 0.78 ? lead : lead === "maple" ? "sycamore" : "maple";
      if (addTree(k.x + Math.cos(a) * d, k.z + Math.sin(a) * d, sp, 0.8 + R() * 0.5)) n++;
    }
    for (let n = 0; n < 3; n++) {
      const a = R() * Math.PI * 2, d = k.r * (0.75 + R() * 0.4);
      addTree(k.x + Math.cos(a) * d, k.z + Math.sin(a) * d, "shrub", 0.6 + R() * 0.5);
    }
  }
  const area = SIZE * SIZE, tries = area / 28;
  for (let t = 0; t < tries; t++) {
    const x = (R() - 0.5) * SIZE, z = (R() - 0.5) * SIZE, b = biomeAt(x, z), rim = HALF - Math.max(Math.abs(x), Math.abs(z));
    const glade = fbm(x / 60, z / 60, { seed: seed + 33, octaves: 2 }), copse = fbm(x / 45, z / 45, { seed: seed + 31, octaves: 2 });
    let density = MIX[b][0] * (b === "meadow" && copse > 0.6 ? 6 : 1) * (b === "woodland" || b === "pinewood" ? smooth(0.26, 0.36, glade) : 1);
    if (rim < 24) density = Math.max(density, 1.6);
    if (R() > density * 0.28) continue;
    const s = pick(rim < 24 && (b === "meadow" || b === "heath" || b === "fen") ? "woodland" : b);
    addTree(x, z, s[0], s[2] + R() * (s[3] - s[2]), s[4] ?? 1.6);
  }
  const rocks = [], ROCKS = { meadow: 6e-3, woodland: 0.012, pinewood: 0.05, heath: 0.035, fen: 4e-3 };
  const addRock = (x, z, s) => {
    if (blocked(x, z, 1.6 + s) || !free(x, z, s)) return false;
    rocks.push({ x, z, y: groundAt(x, z), s, yaw: R() * 6.28, seed: R() * 1e6 | 0, r: s * 0.8, biome: biomeAt(x, z) });
    claim({ x, z, r: s });
    return true;
  };
  for (const t of tors) for (let n = 0; n < 9; n++) {
    const a = R() * 6.28, d = Math.sqrt(R()) * t.r * 0.8;
    const s = 1.3 + R() * 2.2, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    if (pathDist(x, z) > s + 2 && free(x, z, s * 0.7)) {
      rocks.push({ x, z, y: groundAt(x, z), s, yaw: R() * 6.28, seed: R() * 1e6 | 0, r: s * 0.8, biome: "pinewood" });
      claim({ x, z, r: s * 0.7 });
    }
  }
  for (let t = 0; t < area / 60; t++) {
    const x = (R() - 0.5) * (SIZE - 8), z = (R() - 0.5) * (SIZE - 8), b = biomeAt(x, z);
    if (R() > ROCKS[b] * 5 * (1 + slopeAt(x, z) * 2)) continue;
    addRock(x, z, 0.25 + R() ** 2.5 * (b === "pinewood" || b === "heath" ? 2 : 1.3));
  }
  const decor = [], DECOR = { woodland: ["fern", 0.5], pinewood: ["fern", 0.12], heath: ["heather", 0.9], fen: ["reeds", 0.6] };
  for (let t = 0; t < area / 12; t++) {
    const x = (R() - 0.5) * (SIZE - 6), z = (R() - 0.5) * (SIZE - 6), b = biomeAt(x, z), d = DECOR[b];
    if (!d) continue;
    const wet = ponds2.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 2.2);
    if (R() > d[1] * (d[0] === "reeds" && wet ? 3 : 1) * 0.25 || pathDist(x, z) < 1.6 || nearHamlet(x, z, 18) || ponds2.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 0.95)) continue;
    decor.push({ kind: d[0], x, z, y: groundAt(x, z), yaw: R() * 6.28, s: 0.7 + R() * 0.6 });
  }
  const herbs = [], inner = (x, z) => Math.abs(x) < HALF - 24 && Math.abs(z) < HALF - 24;
  const open = (x, z) => pathDist(x, z) > 1.8 && inner(x, z) && !knolls.some((k) => Math.hypot(x - k.x, z - k.z) < k.r * 0.6) && !ponds2.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 1.2) && !nearHamlet(x, z, 18);
  const sow = (kind, count, place, loose) => {
    for (let t = 0, n = 0; t < count * 60 && n < count; t++) {
      const p = place();
      if (p && inner(p.x, p.z) && (loose || free(p.x, p.z, 0.4))) {
        herbs.push({ id: `${kind}:${n}`, kind, x: p.x, z: p.z, y: groundAt(p.x, p.z), yaw: R() * 6.28 });
        claim({ x: p.x, z: p.z, r: 0.4 });
        n++;
      }
    }
  };
  const anywhere = () => ({ x: (R() - 0.5) * SIZE, z: (R() - 0.5) * SIZE });
  const inBiome = (list, test = () => true) => () => {
    const p = anywhere();
    return list.includes(biomeAt(p.x, p.z)) && open(p.x, p.z) && test(p) ? p : null;
  };
  const near = (list, lo, hi) => () => {
    const o = list[R() * list.length | 0];
    if (!o) return null;
    const a = R() * 6.28, d = lo + R() * (hi - lo);
    return { x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d };
  };
  const of = (...sp) => trees.filter((t) => sp.includes(t.species) && inner(t.x, t.z));
  sow("yarrow", 90, inBiome(["meadow"], (p) => pathDist(p.x, p.z) < 22));
  sow("thistle", 70, inBiome(["meadow", "heath"], (p) => pathDist(p.x, p.z) > 5));
  sow("clover", 80, inBiome(["meadow"]));
  sow("meadowsweet", 60, () => {
    const p = ponds2[R() * ponds2.length | 0];
    if (!p) return null;
    const a = R() * 6.28, r = p.r * (1.3 + R() * 0.7);
    return { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
  });
  sow("marigold", 50, () => {
    const p = ponds2.filter((q) => q.pool)[R() * ponds2.length | 0];
    if (!p) return null;
    const a = R() * 6.28, r = p.r * (1.05 + R() * 0.3);
    return { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r };
  });
  sow("mushroom", 80, near(of("maple", "sycamore", "birch"), 1.2, 5));
  sow("keys", 60, near(of("sycamore"), 1.5, 7));
  sow("deadwood", 260, near(of("maple", "sycamore", "birch", "pine", "spruce"), 1.5, 7));
  sow("blackberry", 50, near(of("shrub").filter((t) => t.biome === "woodland" || t.biome === "meadow"), 1.6, 2.6));
  sow("resin", 50, near(of("pine"), 0.45, 0.6), true);
  sow("bilberry", 70, () => {
    const p = anywhere();
    const b = biomeAt(p.x, p.z);
    return (b === "heath" || b === "pinewood") && pathDist(p.x, p.z) > 2 ? p : null;
  });
  const animals = [];
  for (let h = 0, t = 0; h < 12 && t < 2e3; t++) {
    const p = anywhere(), b = biomeAt(p.x, p.z);
    if (!(b === "meadow" || b === "woodland" && R() < 0.3) || !open(p.x, p.z) || Math.hypot(p.x - camp.x, p.z - camp.z) < 60 || nearHamlet(p.x, p.z, 45)) continue;
    const size = 3 + (R() * 3 | 0);
    for (let n = 0; n < size; n++) animals.push({ id: `deer:${animals.length}`, kind: "deer", x: p.x + (R() - 0.5) * 10, z: p.z + (R() - 0.5) * 10, herd: h });
    h++;
  }
  for (let n = 0, t = 0; n < 34 && t < 2e3; t++) {
    const p = anywhere(), b = biomeAt(p.x, p.z);
    if ((b === "meadow" || b === "heath") && open(p.x, p.z) && Math.hypot(p.x - camp.x, p.z - camp.z) > 20) {
      animals.push({ id: `hare:${n}`, kind: "hare", x: p.x, z: p.z });
      n++;
    }
  }
  let den = null, far = -1;
  bio.cells.forEach((c, i) => {
    if (c !== "pinewood") return;
    const x = -HALF + (i % BG + 0.5) * REGION, z = -HALF + ((i / BG | 0) + 0.5) * REGION, d = Math.hypot(x - camp.x, z - camp.z);
    if (d > far) {
      far = d;
      den = { x, z };
    }
  });
  for (let t = 0; t < 50; t++) {
    const x = den.x + (R() - 0.5) * 60, z = den.z + (R() - 0.5) * 60;
    if (pathDist(x, z) > 6 && free(x, z, 2)) {
      den = { x, z };
      break;
    }
  }
  const fire = { x: camp.x + Math.sin(camp.yaw + Math.PI / 2) * 1.4, z: camp.z + Math.cos(camp.yaw + Math.PI / 2) * 1.4 };
  const side = camp.yaw - Math.PI / 2, roll = { x: fire.x + Math.sin(side) * 2.3 + Math.sin(camp.yaw + Math.PI) * 0.6, z: fire.z + Math.cos(side) * 2.3 + Math.cos(camp.yaw + Math.PI) * 0.6 };
  return {
    seed,
    map,
    biomes: bio.cells,
    biomeWeights: bw,
    biomeAt,
    weightOf,
    den,
    tors,
    decor,
    hamlet: { ...hamlet, y: groundAt(hamlet.x, hamlet.z), cottages: hamlet.cottages.map((c) => ({ ...c, y: groundAt(c.x, c.z) })) },
    lines: P.lines,
    ends: P.ends,
    dist,
    heights,
    pathDist,
    groundAt,
    knolls,
    ponds: ponds2,
    rings,
    trees,
    rocks,
    herbs,
    animals,
    camp: { ...camp, fire: { ...fire, y: groundAt(fire.x, fire.z) }, roll: { ...roll, y: groundAt(roll.x, roll.z), yaw: Math.atan2(fire.x - roll.x, fire.z - roll.z) } },
    colliders: [...hamlet.colliders, ...trees.filter((t) => t.species !== "shrub").map((t) => ({ x: t.x, z: t.z, r: t.r + 0.25 })), ...rocks.filter((r) => r.s > 0.5).map((r) => ({ x: r.x, z: r.z, r: r.r })), ...rings.flatMap((g) => ringStones(g).map((s) => ({ x: s.x, z: s.z, r: 0.7 })))]
  };
}
function ringStones(g) {
  return Array.from({ length: 7 }, (_, i) => {
    const a = i / 7 * Math.PI * 2 + 0.3;
    return { x: g.x + Math.cos(a) * g.r, z: g.z + Math.sin(a) * g.r, yaw: a, fallen: i === 4, h: 2.2 + i * 37 % 10 / 10 };
  });
}
function attach(object, { seed = 1, onReady } = {}) {
  const world = generate(seed);
  onReady?.(world);
  return { world, update() {
  }, dispose() {
  } };
}
function makeHamlet(seed, end) {
  const { x, z, yaw } = end, cottages = [], colliders = [];
  const names = ["Maud", "Osric", "Edith", "Wat", "Agnes", "Hob"];
  for (let i = 0, k = 0; i < 7 && cottages.length < 5; i++) {
    const a = yaw + 0.95 + i * 0.75 + (h01(seed, 41, i) - 0.5) * 0.2;
    const r = 10.5 + h01(seed, 42, i) * 1.5, cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r, face = Math.atan2(x - cx, z - cz);
    cottages.push({ id: `cottage:${k}`, x: cx, z: cz, yaw: face, owner: names[k], door: { x: cx + Math.sin(face) * 2.4, z: cz + Math.cos(face) * 2.4 }, w: 5 + h01(seed, 43, i), d: 4 });
    const sx = Math.cos(face), sz = -Math.sin(face);
    for (const o of [-1.4, 1.4]) colliders.push({ x: cx + sx * o, z: cz + sz * o, r: 2.2 });
    k++;
  }
  const well = { x: x + Math.sin(yaw + Math.PI) * 2.5, z: z + Math.cos(yaw + Math.PI) * 2.5 };
  const stall = { x: x + Math.sin(yaw) * 5 + Math.cos(yaw) * 3, z: z + Math.cos(yaw) * 5 - Math.sin(yaw) * 3, yaw: yaw + Math.PI / 2 };
  colliders.push({ x: well.x, z: well.z, r: 1.1 }, { x: stall.x, z: stall.z, r: 1.1 });
  return { x, z, yaw, cottages, well, stall, colliders, name: ["Ashby", "Thornwick", "Elmstead", "Hollins", "Brackley"][hash(seed, 44) % 5] };
}
export {
  BG,
  BIOMES,
  BIOME_NAMES,
  BRES,
  BSTEP,
  CAMP_CELL,
  CELL,
  HALF,
  HRES,
  HSTEP,
  MAXD,
  N,
  REGION,
  RES,
  SIZE,
  STEP,
  TILES,
  attach,
  biomeLayout,
  cellAt,
  cellCenter,
  generate,
  layout,
  makeHamlet,
  pathField,
  paths,
  ringStones,
  sampler
};
