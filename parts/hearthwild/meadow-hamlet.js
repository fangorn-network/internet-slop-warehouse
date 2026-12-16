// projects/hearthwild/hamlet.js
import * as THREE2 from "three";

// parts/worldgen.js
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
function stoneTexture() {
  return toTexture(paint(256, 256, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 101), s = tnoise(u * 70, v * 70, 70, 102), l = tfbm(u * 9, v * 9, 9, 103, 3);
    let c = mix3([92, 90, 84], [150, 146, 136], n);
    if (l > 0.62) c = mix3(c, [150, 156, 96], Math.min(1, (l - 0.62) * 6));
    return c.map((x) => x * (0.85 + s * 0.25));
  }));
}

// projects/hearthwild/hamlet.js
var h012 = (...a) => hash(...a) / 4294967296;
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE2.CanvasTexture(c);
  t.colorSpace = THREE2.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE2.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
var thatchTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#8a7348";
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const x = h012(1, i) * w, y = h012(2, i) * h, l = 6 + h012(3, i) * 18, s = 100 + h012(4, i) * 80;
    g.strokeStyle = `rgba(${s},${s * 0.82},${s * 0.5},0.7)`;
    g.lineWidth = 1 + h012(5, i);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (h012(6, i) - 0.5) * 3, y + l);
    g.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    g.fillStyle = "rgba(40,30,15,0.25)";
    g.fillRect(0, y, w, 3);
  }
});
var plasterTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#d8ccb0";
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = h012(11, i) * w, y = h012(12, i) * h, r = 2 + h012(13, i) * 14, s = h012(14, i) > 0.5 ? "rgba(160,140,110,0.12)" : "rgba(255,250,235,0.12)";
    g.fillStyle = s;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  g.fillStyle = "rgba(90,80,60,0.18)";
  g.fillRect(0, h - 26, w, 26);
});
var canvasStripes = () => canvasTex(128, 128, (g, w, h) => {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? "#e6dcc4" : "#9a3b2c";
    g.fillRect(i * 16, 0, 16, h);
  }
  g.fillStyle = "rgba(0,0,0,0.08)";
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
});
function cottage(c, M) {
  const g = new THREE2.Group(), w = c.w, d = c.d, wallH = 2.5, add = (geo, mat, x, y, z, ry = 0) => {
    const m = new THREE2.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE2.BoxGeometry(w + 0.25, 0.45, d + 0.25), M.stone, 0, 0.1, 0);
  add(new THREE2.BoxGeometry(w, wallH, d), M.plaster, 0, 0.32 + wallH / 2, 0);
  const beam = (x, z, along, len, y, rz = 0) => {
    const m = add(along ? new THREE2.BoxGeometry(len, 0.16, 0.16) : new THREE2.BoxGeometry(0.16, 0.16, len), M.timber, x, y, z);
    m.rotation.z = rz;
    return m;
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE2.BoxGeometry(0.2, wallH, 0.2), M.timber, sx * w / 2, 0.32 + wallH / 2, sz * d / 2);
  for (const y of [0.4, 1.55, 0.32 + wallH]) for (const sz of [-1, 1]) beam(0, sz * (d / 2 + 0.02), true, w + 0.1, y);
  for (const y of [0.4, 0.32 + wallH]) for (const sx of [-1, 1]) beam(sx * (w / 2 + 0.02), 0, false, d + 0.1, y);
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const m = add(new THREE2.BoxGeometry(0.13, 1.6, 0.13), M.timber, sx * w * 0.3, 1.6, sz * (d / 2 + 0.03));
    m.rotation.z = sx * 0.55;
  }
  const door = add(new THREE2.BoxGeometry(0.95, 1.85, 0.08), M.door, 0, 0.32 + 0.93, d / 2 + 0.05);
  for (const sx of [-1, 1]) {
    add(new THREE2.BoxGeometry(0.7, 0.55, 0.06), M.dark, sx * w * 0.3, 1.75, d / 2 + 0.04);
    add(new THREE2.BoxGeometry(0.06, 0.55, 0.7), M.dark, sx * (w / 2 + 0.04), 1.75, 0);
  }
  const shape = new THREE2.Shape();
  shape.moveTo(-d / 2 - 0.55, 0);
  shape.lineTo(0, 2.4);
  shape.lineTo(d / 2 + 0.55, 0);
  shape.lineTo(-d / 2 - 0.55, 0);
  const roofGeo = new THREE2.ExtrudeGeometry(shape, { depth: w + 0.7, bevelEnabled: false });
  roofGeo.translate(0, 0, -(w + 0.7) / 2);
  roofGeo.rotateY(Math.PI / 2);
  const uv = roofGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
  add(roofGeo, M.thatch, 0, 0.32 + wallH - 0.05, 0);
  if (h012(c.x | 0, 3) > 0.4) add(new THREE2.BoxGeometry(0.6, 1.6, 0.6), M.stone, w * 0.3, 0.32 + wallH + 1.6, -d * 0.1);
  g.position.set(c.x, c.y, c.z);
  g.rotation.y = c.yaw;
  g.userData.door = door;
  return g;
}
function well(p, y, M) {
  const g = new THREE2.Group(), ring = new THREE2.Mesh(new THREE2.CylinderGeometry(0.85, 0.9, 0.8, 18, 1, true), M.stone);
  ring.material = M.stoneDouble;
  ring.position.y = 0.4;
  g.add(ring);
  const lip = new THREE2.Mesh(new THREE2.TorusGeometry(0.87, 0.09, 6, 18), M.stone);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.8;
  g.add(lip);
  const water = new THREE2.Mesh(new THREE2.CircleGeometry(0.8, 18), new THREE2.MeshStandardMaterial({ color: 791570, roughness: 0.05 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.25;
  g.add(water);
  for (const s of [-1, 1]) {
    const post = new THREE2.Mesh(new THREE2.BoxGeometry(0.14, 2.1, 0.14), M.timber);
    post.position.set(s * 0.95, 1.05, 0);
    g.add(post);
  }
  const bar = new THREE2.Mesh(new THREE2.CylinderGeometry(0.06, 0.06, 2.1, 8), M.timber);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 1.65;
  g.add(bar);
  for (const s of [-1, 1]) {
    const r = new THREE2.Mesh(new THREE2.BoxGeometry(2.3, 0.05, 0.9), M.thatch);
    r.position.set(0, 2.25, s * 0.3);
    r.rotation.x = s * 0.6;
    g.add(r);
  }
  const bucket = new THREE2.Mesh(new THREE2.CylinderGeometry(0.14, 0.11, 0.24, 10), M.door);
  bucket.position.set(0.2, 1.1, 0);
  g.add(bucket);
  g.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  g.position.set(p.x, y, p.z);
  return g;
}
function stall(p, y, M) {
  const g = new THREE2.Group(), table = new THREE2.Mesh(new THREE2.BoxGeometry(2.2, 0.08, 0.9), M.door);
  table.position.y = 0.9;
  g.add(table);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE2.Mesh(new THREE2.BoxGeometry(0.08, sz < 0 ? 2.3 : 0.9, 0.08), M.timber);
    leg.position.set(sx * 1.05, (sz < 0 ? 2.3 : 0.9) / 2, sz * 0.4);
    g.add(leg);
  }
  const awning = new THREE2.Mesh(new THREE2.PlaneGeometry(2.5, 1.5), new THREE2.MeshStandardMaterial({ map: canvasStripes(), side: THREE2.DoubleSide, roughness: 0.9 }));
  awning.position.set(0, 2.05, 0.2);
  awning.rotation.x = -Math.PI / 2 + 0.45;
  g.add(awning);
  const bread = new THREE2.MeshStandardMaterial({ color: 10119730, roughness: 0.8 }), glass = new THREE2.MeshStandardMaterial({ color: 9086624, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 5; i++) {
    const l = new THREE2.Mesh(new THREE2.CapsuleGeometry(0.07, 0.14, 4, 8), bread);
    l.rotation.z = Math.PI / 2;
    l.position.set(-0.8 + i * 0.17, 0.99, 0.15 - i % 2 * 0.12);
    g.add(l);
  }
  for (let i = 0; i < 4; i++) {
    const f = new THREE2.Mesh(new THREE2.CylinderGeometry(0.04, 0.06, 0.2, 10), glass);
    f.position.set(0.3 + i * 0.16, 1.04, 0.1);
    g.add(f);
  }
  const pelt = new THREE2.Mesh(new THREE2.PlaneGeometry(0.6, 0.9), new THREE2.MeshStandardMaterial({ color: 6968898, roughness: 1, side: THREE2.DoubleSide }));
  pelt.position.set(0.9, 1.7, -0.38);
  g.add(pelt);
  g.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  g.position.set(p.x, y, p.z);
  g.rotation.y = p.yaw;
  return g;
}
function villager(look) {
  const g = new THREE2.Group(), skin = new THREE2.MeshStandardMaterial({ color: look.skin, roughness: 0.7 }), cloth = new THREE2.MeshStandardMaterial({ color: look.tunic, roughness: 0.95 }), hose = new THREE2.MeshStandardMaterial({ color: look.hose, roughness: 0.9 }), hair = new THREE2.MeshStandardMaterial({ color: look.hair, roughness: 0.9 });
  const legs = [-1, 1].map((s) => {
    const hip = new THREE2.Group();
    hip.position.set(s * 0.1, 0.86, 0);
    const l = new THREE2.Mesh(new THREE2.CapsuleGeometry(0.065, 0.66, 3, 8), hose);
    l.position.y = -0.42;
    hip.add(l);
    g.add(hip);
    return hip;
  });
  const tunic = new THREE2.Mesh(new THREE2.CylinderGeometry(0.2, look.skirt ? 0.36 : 0.26, look.skirt ? 1 : 0.72, 12), cloth);
  tunic.position.y = look.skirt ? 0.95 : 1.15;
  g.add(tunic);
  const chest = new THREE2.Mesh(new THREE2.CapsuleGeometry(0.19, 0.3, 4, 10), cloth);
  chest.position.y = 1.3;
  chest.scale.z = 0.75;
  g.add(chest);
  const arms = [-1, 1].map((s) => {
    const sh = new THREE2.Group();
    sh.position.set(s * 0.25, 1.45, 0);
    const a = new THREE2.Mesh(new THREE2.CapsuleGeometry(0.055, 0.5, 3, 8), cloth);
    a.position.y = -0.3;
    sh.add(a);
    const hand = new THREE2.Mesh(new THREE2.SphereGeometry(0.05, 8, 6), skin);
    hand.position.y = -0.6;
    sh.add(hand);
    g.add(sh);
    return sh;
  });
  const head = new THREE2.Mesh(new THREE2.SphereGeometry(0.115, 14, 12), skin);
  head.position.y = 1.7;
  head.scale.set(0.9, 1.05, 0.95);
  g.add(head);
  const top = new THREE2.Mesh(new THREE2.SphereGeometry(0.125, 14, 10, 0, 6.28, 0, look.hood ? 2 : 1.4), look.hood ? cloth : hair);
  top.position.set(0, 1.72, -0.01);
  top.rotation.x = -0.25;
  g.add(top);
  g.traverse((o) => {
    o.castShadow = true;
  });
  return { root: g, legs, arms, phase: 0 };
}
var LOOKS = [
  { tunic: 6961706, hose: 3813416, skin: 14198920, hair: 6965802, skirt: true, hood: true },
  { tunic: 4872762, hose: 4864554, skin: 13144176, hair: 2760728 },
  { tunic: 8022602, hose: 3815994, skin: 14726296, hair: 11569744, skirt: true },
  { tunic: 3820122, hose: 5917242, skin: 12091488, hair: 4861984 }
];
var ROUNDS = [
  [[0, "in"], [6.5, "home"], [7, "stall"], [19, "home"], [19.4, "in"]],
  [[0, "in"], [6, "home"], [6.4, "well"], [7, "field"], [11.5, "well"], [12.3, "home"], [13, "field"], [17.5, "well"], [18.2, "home"], [20, "in"]],
  [[0, "in"], [7.5, "home"], [8, "well"], [8.6, "door:3"], [11, "stall"], [11.8, "home"], [14, "well"], [14.5, "door:0"], [16, "home"], [21, "in"]],
  [[0, "in"], [5.5, "home"], [6, "field"], [12, "home"], [12.6, "field"], [18.5, "well"], [19, "home"], [21.5, "in"]]
];
var WALK = 0.35;
function whereIs(hamlet, i, hours) {
  const round = ROUNDS[i], c = hamlet.cottages[i % hamlet.cottages.length];
  const place = (name2) => {
    if (name2 === "in" || name2 === "home") return c.door;
    if (name2 === "stall") return { x: hamlet.stall.x - Math.sin(hamlet.stall.yaw) * 0.9, z: hamlet.stall.z - Math.cos(hamlet.stall.yaw) * 0.9 };
    if (name2 === "well") {
      const a2 = i * 1.7;
      return { x: hamlet.well.x + Math.cos(a2) * 1.6, z: hamlet.well.z + Math.sin(a2) * 1.6 };
    }
    if (name2 === "field") return { x: c.x - Math.sin(c.yaw) * 9 + Math.cos(c.yaw) * (i - 1.5) * 2, z: c.z - Math.cos(c.yaw) * 9 - Math.sin(c.yaw) * (i - 1.5) * 2 };
    if (name2.startsWith("door:")) return hamlet.cottages[+name2.slice(5) % hamlet.cottages.length].door;
    return c.door;
  };
  let k = 0;
  for (let j = 0; j < round.length; j++) if (hours >= round[j][0]) k = j;
  const [start, name] = round[k], prev = round[(k + round.length - 1) % round.length][1], a = place(prev), b = place(name);
  const t = Math.min(1, (hours - start) / WALK), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, moving = t < 1 && Math.hypot(b.x - a.x, b.z - a.z) > 0.5;
  const yaw = moving ? Math.atan2(b.x - a.x, b.z - a.z) : name === "stall" ? hamlet.stall.yaw + Math.PI : name === "well" ? Math.atan2(hamlet.well.x - b.x, hamlet.well.z - b.z) : name === "home" ? c.yaw : Math.atan2(hamlet.x - b.x, hamlet.z - b.z);
  return { x, z, yaw, moving, visible: name !== "in" || t < 1, at: name, owner: c.owner };
}
function buildHamlet(world, scene) {
  const H = world.hamlet, stoneT = stoneTexture();
  stoneT.repeat.set(2, 1);
  const M = {
    stone: new THREE2.MeshStandardMaterial({ map: stoneT, roughness: 0.9 }),
    stoneDouble: new THREE2.MeshStandardMaterial({ map: stoneT, roughness: 0.9, side: THREE2.DoubleSide }),
    plaster: new THREE2.MeshStandardMaterial({ map: plasterTex(), roughness: 0.95 }),
    thatch: new THREE2.MeshStandardMaterial({ map: thatchTex(), roughness: 1 }),
    timber: new THREE2.MeshStandardMaterial({ color: 3811870, roughness: 0.85 }),
    door: new THREE2.MeshStandardMaterial({ map: barkTexture("maple"), color: 9071178, roughness: 0.85 }),
    dark: new THREE2.MeshStandardMaterial({ color: 1709586, roughness: 0.9 })
  };
  const group = new THREE2.Group();
  for (const c of H.cottages) group.add(cottage(c, M));
  group.add(well(H.well, world.groundAt(H.well.x, H.well.z), M), stall(H.stall, world.groundAt(H.stall.x, H.stall.z), M));
  const wp = woodpileAt(H), pile = new THREE2.Group(), logM = new THREE2.MeshStandardMaterial({ map: barkTexture("maple"), roughness: 0.95 }), endM = new THREE2.MeshStandardMaterial({ color: 12098154, roughness: 0.9 });
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) {
    const l = new THREE2.Mesh(new THREE2.CylinderGeometry(0.11, 0.12, 1.1, 7), [logM, endM, endM]);
    l.rotation.x = Math.PI / 2;
    l.position.set(-0.7 + i * 0.25 + row * 0.12, 0.12 + row * 0.21, 0);
    l.castShadow = true;
    pile.add(l);
  }
  const block = new THREE2.Mesh(new THREE2.CylinderGeometry(0.28, 0.3, 0.5, 12), [logM, endM, endM]);
  block.position.set(1.3, 0.25, 0.4);
  block.castShadow = true;
  pile.add(block);
  pile.position.set(wp.x, world.groundAt(wp.x, wp.z), wp.z);
  pile.rotation.y = wp.yaw;
  group.add(pile);
  scene.add(group);
  const folk = ROUNDS.map((_, i) => {
    const v = villager(LOOKS[i]);
    scene.add(v.root);
    return v;
  });
  return {
    group,
    folk,
    /** Villagers' current positions, for interaction and for animals to notice. */
    where: (hours) => ROUNDS.map((_, i) => whereIs(H, i, hours)),
    update(hours, dt) {
      folk.forEach((v, i) => {
        const p = whereIs(H, i, hours);
        v.root.visible = p.visible;
        if (!p.visible) return;
        v.root.position.set(p.x, world.groundAt(p.x, p.z), p.z);
        v.root.rotation.y = p.yaw;
        v.phase += (p.moving ? 9 : 0) * dt;
        const s = p.moving ? Math.sin(v.phase) * 0.5 : 0;
        v.legs[0].rotation.x = s;
        v.legs[1].rotation.x = -s;
        v.arms[0].rotation.x = -s * 0.7;
        v.arms[1].rotation.x = s * 0.7 + (p.at === "stall" && !p.moving ? -0.5 : 0);
      });
    }
  };
}
function attach(scene, { world, hours = () => 12 } = {}) {
  const h = buildHamlet(world, scene);
  return { update(dt) {
    h.update(hours(), dt);
  }, dispose() {
    scene.remove(h.group);
    for (const v of h.folk) scene.remove(v.root);
  } };
}
function woodpileAt(H) {
  const c = H.cottages[1 % H.cottages.length], back = c.yaw + Math.PI;
  return { x: c.x + Math.sin(back) * 3.6 + Math.cos(c.yaw) * 1.5, z: c.z + Math.cos(back) * 3.6 - Math.sin(c.yaw) * 1.5, yaw: c.yaw };
}
export {
  ROUNDS,
  attach,
  buildHamlet,
  whereIs,
  woodpileAt
};
