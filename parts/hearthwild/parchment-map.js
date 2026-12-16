// parts/worldgen.js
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
var BIOMES = ["meadow", "woodland", "pinewood", "heath", "fen"];
var BIOME_NAMES = { meadow: "Meadows", woodland: "Old woodland", pinewood: "Pinewood highland", heath: "Heath moor", fen: "Fen" };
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
function ringStones(g) {
  return Array.from({ length: 7 }, (_, i) => {
    const a = i / 7 * Math.PI * 2 + 0.3;
    return { x: g.x + Math.cos(a) * g.r, z: g.z + Math.sin(a) * g.r, yaw: a, fallen: i === 4, h: 2.2 + i * 37 % 10 / 10 };
  });
}

// projects/hearthwild/map.js
var FOG = 180;
var FCELL = SIZE / FOG;
var INK = { meadow: [176, 168, 112], woodland: [104, 120, 74], pinewood: [74, 92, 70], heath: [150, 118, 120], fen: [128, 140, 104] };
function makeMap(world, saved) {
  const explored = new Uint8Array(FOG * FOG);
  if (saved) try {
    const bin = atob(saved);
    for (let i = 0; i < bin.length && i * 8 < explored.length; i++) for (let b = 0; b < 8; b++) explored[i * 8 + b] = bin.charCodeAt(i) >> b & 1;
  } catch {
  }
  const S = 1024, px = S / SIZE, base = document.createElement("canvas");
  base.width = base.height = S;
  const g = base.getContext("2d"), img = g.createImageData(S, S), hAt = world.groundAt;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const wx = -HALF + (x + 0.5) / px, wz = -HALF + (y + 0.5) / px, bi = Math.min(BRES - 1, Math.floor((wx + HALF) / BSTEP)) + Math.min(BRES - 1, Math.floor((wz + HALF) / BSTEP)) * BRES;
    let r = 0, gg = 0, b = 0;
    for (let k = 0; k < 5; k++) {
      const w = world.biomeWeights[bi * 5 + k], c = INK[BIOMES[k]];
      r += c[0] * w;
      gg += c[1] * w;
      b += c[2] * w;
    }
    const shade = 1 + (hAt(wx - 1.5, wz - 1.5) - hAt(wx + 1.5, wz + 1.5)) * 0.18, grain = 0.94 + (x * 7919 + y * 104729) % 97 / 97 * 0.08;
    const o = (y * S + x) * 4;
    img.data[o] = r * shade * grain;
    img.data[o + 1] = gg * shade * grain;
    img.data[o + 2] = b * shade * grain;
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const P = (x, z) => [(x + HALF) * px, (z + HALF) * px];
  g.fillStyle = "rgba(70,96,110,0.85)";
  for (const p of world.ponds) {
    const [x, y] = P(p.x, p.z);
    g.beginPath();
    g.arc(x, y, p.r * px, 0, 7);
    g.fill();
  }
  for (const t of world.trees) {
    if (t.species === "shrub") continue;
    const [x, y] = P(t.x, t.z);
    g.fillStyle = t.species === "pine" || t.species === "spruce" ? "rgba(30,50,36,0.55)" : "rgba(40,58,28,0.45)";
    g.beginPath();
    g.arc(x, y, 1.6 * t.scale, 0, 7);
    g.fill();
  }
  g.strokeStyle = "rgba(110,78,44,0.9)";
  g.lineWidth = 2.2;
  g.lineCap = "round";
  for (const line of world.lines) {
    g.beginPath();
    line.forEach((p, i) => {
      const [x, y] = P(p.x, p.z);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
  }
  const H = world.hamlet;
  g.fillStyle = "rgba(120,60,40,0.95)";
  for (const c of H.cottages) {
    const [x, y] = P(c.x, c.z);
    g.save();
    g.translate(x, y);
    g.rotate(-c.yaw);
    g.fillRect(-3.5, -2.8, 7, 5.6);
    g.restore();
  }
  g.fillStyle = "rgba(60,50,40,0.9)";
  for (const r of world.rings) for (const s of ringStones(r)) {
    const [x, y] = P(s.x, s.z);
    g.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
  }
  for (const t of world.tors) {
    const [x, y] = P(t.x, t.z);
    g.fillStyle = "rgba(80,80,80,0.8)";
    g.beginPath();
    g.moveTo(x, y - 7);
    g.lineTo(x + 6, y + 4);
    g.lineTo(x - 6, y + 4);
    g.fill();
  }
  const v = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.72);
  v.addColorStop(0, "rgba(90,60,20,0)");
  v.addColorStop(1, "rgba(90,60,20,0.35)");
  g.fillStyle = v;
  g.fillRect(0, 0, S, S);
  const fog = document.createElement("canvas");
  fog.width = fog.height = FOG;
  const fg = fog.getContext("2d"), fimg = fg.createImageData(FOG, FOG);
  let dirty = true;
  const labels = [
    ...regionLabels(world.biomes),
    { x: H.x, z: H.z - 18, text: H.name },
    ...world.rings.map((r) => ({ x: r.x, z: r.z - 12, text: "Standing stones" })),
    ...world.tors.map((t) => ({ x: t.x, z: t.z - 12, text: "Tor" })),
    { x: world.camp.x, z: world.camp.z + 12, text: "Your camp" }
  ];
  return {
    explored,
    /** Lift the fog around a point. Returns true if anything new was seen. */
    reveal(x, z, r = 42) {
      let seen = false;
      const i0 = Math.max(0, Math.floor((x - r + HALF) / FCELL)), i1 = Math.min(FOG - 1, Math.floor((x + r + HALF) / FCELL)), j0 = Math.max(0, Math.floor((z - r + HALF) / FCELL)), j1 = Math.min(FOG - 1, Math.floor((z + r + HALF) / FCELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const o = j * FOG + i;
        if (!explored[o] && Math.hypot(-HALF + (i + 0.5) * FCELL - x, -HALF + (j + 0.5) * FCELL - z) < r) {
          explored[o] = 1;
          seen = true;
        }
      }
      if (seen) dirty = true;
      return seen;
    },
    seenAt: (x, z) => explored[Math.min(FOG - 1, Math.max(0, Math.floor((z + HALF) / FCELL))) * FOG + Math.min(FOG - 1, Math.max(0, Math.floor((x + HALF) / FCELL)))] === 1,
    share: () => explored.reduce((a, b) => a + b, 0) / explored.length,
    save() {
      let s = "";
      for (let i = 0; i < explored.length; i += 8) {
        let byte = 0;
        for (let b = 0; b < 8; b++) byte |= (explored[i + b] ?? 0) << b;
        s += String.fromCharCode(byte);
      }
      return btoa(s);
    },
    /** Draw onto a visible canvas. me: { x, z, yaw }; others: [{ x, z }]; fires: [{ x, z }]. */
    draw(canvas, { me, others = [], fires = [] }) {
      const W = canvas.width, c = canvas.getContext("2d"), k = W / S;
      if (dirty) {
        for (let o = 0; o < FOG * FOG; o++) {
          fimg.data[o * 4] = 214;
          fimg.data[o * 4 + 1] = 196;
          fimg.data[o * 4 + 2] = 156;
          fimg.data[o * 4 + 3] = explored[o] ? 0 : 255;
        }
        fg.putImageData(fimg, 0, 0);
        dirty = false;
      }
      c.fillStyle = "#d6c49c";
      c.fillRect(0, 0, W, W);
      c.drawImage(base, 0, 0, W, W);
      c.imageSmoothingEnabled = true;
      c.filter = "blur(6px)";
      c.drawImage(fog, -4, -4, W + 8, W + 8);
      c.filter = "none";
      c.textAlign = "center";
      for (const l of labels) {
        if (!this.seenAt(l.x, l.z)) continue;
        const [x, y] = P(l.x, l.z);
        c.font = `${l.small ? "italic " : ""}${(l.small ? 15 : 18) * k * 1.4}px Georgia, serif`;
        c.fillStyle = l.small ? "rgba(60,40,20,0.55)" : "rgba(40,24,10,0.9)";
        c.fillText(l.text, x * k, y * k);
      }
      c.fillStyle = "rgba(220,120,40,0.95)";
      for (const f of fires) {
        const [x, y] = P(f.x, f.z);
        c.beginPath();
        c.arc(x * k, y * k, 4, 0, 7);
        c.fill();
      }
      c.fillStyle = "rgba(60,70,140,0.95)";
      for (const o of others) {
        const [x, y] = P(o.x, o.z);
        c.beginPath();
        c.arc(x * k, y * k, 5, 0, 7);
        c.fill();
      }
      const [mx, my] = P(me.x, me.z);
      c.save();
      c.translate(mx * k, my * k);
      c.rotate(-me.yaw);
      c.fillStyle = "#7a1a10";
      c.strokeStyle = "#f3e6c8";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -11);
      c.lineTo(7, 8);
      c.lineTo(0, 4);
      c.lineTo(-7, 8);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  };
}
function regionLabels(cells) {
  const seen = new Uint8Array(cells.length), out = [];
  for (let s = 0; s < cells.length; s++) {
    if (seen[s]) continue;
    const b = cells[s], comp = [s];
    seen[s] = 1;
    for (let k = 0; k < comp.length; k++) {
      const i = comp[k], x = i % BG, y = i / BG | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, j = ny * BG + nx;
        if (nx >= 0 && ny >= 0 && nx < BG && ny < BG && !seen[j] && cells[j] === b) {
          seen[j] = 1;
          comp.push(j);
        }
      }
    }
    const cx = comp.reduce((a, i) => a + i % BG, 0) / comp.length, cy = comp.reduce((a, i) => a + (i / BG | 0), 0) / comp.length;
    const best = comp.reduce((a, i) => Math.hypot(i % BG - cx, (i / BG | 0) - cy) < Math.hypot(a % BG - cx, (a / BG | 0) - cy) ? i : a);
    out.push({ x: -HALF + (best % BG + 0.5) * REGION, z: -HALF + ((best / BG | 0) + 0.5) * REGION, text: BIOME_NAMES[b], small: true });
  }
  return out;
}
function attach(canvas, { world, saved, me = () => ({ x: 0, z: 0, yaw: 0 }) } = {}) {
  const map = makeMap(world, saved);
  let t = 0;
  return { map, update(dt) {
    t -= dt;
    if (t > 0) return;
    t = 0.25;
    const p = me();
    map.reveal(p.x, p.z);
    map.draw(canvas, { me: p });
  }, dispose() {
  } };
}
export {
  attach,
  makeMap
};
