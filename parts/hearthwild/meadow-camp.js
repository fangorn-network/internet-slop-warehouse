// projects/hearthwild/props.js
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
function ringStones(g) {
  return Array.from({ length: 7 }, (_, i) => {
    const a = i / 7 * Math.PI * 2 + 0.3;
    return { x: g.x + Math.cos(a) * g.r, z: g.z + Math.sin(a) * g.r, yaw: a, fallen: i === 4, h: 2.2 + i * 37 % 10 / 10 };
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
function leatherTexture() {
  return toTexture(paint(256, 256, (u, v) => {
    const n = tfbm(u * 10, v * 10, 10, 81), s = tnoise(u * 120, v * 120, 120, 82);
    return mix3([70, 44, 26], [116, 76, 44], n).map((x) => x * (0.9 + s * 0.15));
  }));
}
function woolTexture() {
  return toTexture(paint(256, 256, (u, v, x, y) => {
    const check = (Math.floor(u * 6) + Math.floor(v * 6)) % 2 * 0.12, n = tnoise(u * 80, v * 80, 80, 91);
    return mix3([96, 40, 32], [132, 64, 44], check + n * 0.3).map((c) => c * (0.9 + (x + y) % 3 * 0.04));
  }));
}
function stoneTexture() {
  return toTexture(paint(256, 256, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 101), s = tnoise(u * 70, v * 70, 70, 102), l = tfbm(u * 9, v * 9, 9, 103, 3);
    let c = mix3([92, 90, 84], [150, 146, 136], n);
    if (l > 0.62) c = mix3(c, [150, 156, 96], Math.min(1, (l - 0.62) * 6));
    return c.map((x) => x * (0.85 + s * 0.25));
  }));
}

// projects/hearthwild/land.js
import * as THREE3 from "three";

// projects/hearthwild/hamlet.js
import * as THREE2 from "three";

// projects/hearthwild/land.js
var WIND = new THREE3.Vector2(1, 0.35).normalize();
var shared = { time: { value: 0 }, cam: { value: new THREE3.Vector3() }, day: { value: 1 } };

// projects/hearthwild/props.js
var h012 = (...a) => hash(...a) / 4294967296;
var V = (x, y, z) => new THREE4.Vector3(x, y, z);
function merge(parts) {
  const P = [], N2 = [], C = [], I = [];
  for (const [geo0, hex, mat] of parts) {
    const geo = geo0.index ? geo0 : geo0;
    if (mat) geo.applyMatrix4(mat);
    const base = P.length / 3, c = new THREE4.Color(hex), p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i));
      N2.push(n.getX(i), n.getY(i), n.getZ(i));
      C.push(c.r, c.g, c.b);
    }
    if (geo.index) for (const k of geo.index.array) I.push(base + k);
    else for (let i = 0; i < p.count; i++) I.push(base + i);
  }
  const g = new THREE4.BufferGeometry();
  g.setAttribute("position", new THREE4.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE4.Float32BufferAttribute(N2, 3));
  g.setAttribute("color", new THREE4.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}
var at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE4.Matrix4().compose(V(x, y, z), new THREE4.Quaternion().setFromEuler(new THREE4.Euler(rx, ry, rz)), typeof s === "number" ? V(s, s, s) : s);
function rockGeometry(seed, { squash = 0.62, detail = 3 } = {}) {
  const g = new THREE4.IcosahedronGeometry(1, detail), p = g.attributes.position, R = rng(seed), f = [R() * 9, R() * 9, R() * 9];
  for (let i = 0; i < p.count; i++) {
    const v = V(p.getX(i), p.getY(i), p.getZ(i)), n = Math.sin(v.x * 2.1 + f[0]) * Math.sin(v.y * 2.7 + f[1]) * Math.sin(v.z * 1.9 + f[2]) * 0.22 + Math.sin(v.x * 6 + f[1]) * Math.sin(v.z * 5.3 + f[2]) * 0.05;
    v.multiplyScalar(1 + n);
    v.y *= squash;
    if (v.y < -0.1) v.y = -0.1 + (v.y + 0.1) * 0.3;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const c = [], nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const m = Math.max(0, nn.getY(i) - 0.55) * 2.2;
    c.push(1 - m * 0.45, 1 - m * 0.25, 1 - m * 0.6);
  }
  g.setAttribute("color", new THREE4.Float32BufferAttribute(c, 3));
  return g;
}
function makeRocks(world, scene) {
  const tex = stoneTexture(), mat = new THREE4.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.92, bumpMap: tex, bumpScale: 3 });
  const variants = 6, group = new THREE4.Group();
  for (let v = 0; v < variants; v++) {
    const list = world.rocks.filter((r) => r.seed % variants === v);
    if (!list.length) continue;
    const mesh = new THREE4.InstancedMesh(rockGeometry(500 + v), mat, list.length);
    list.forEach((r, i) => mesh.setMatrixAt(i, at(r.x, r.y - r.s * 0.12, r.z, 0, r.yaw, 0, V(r.s * (1 + r.seed % 7 / 14), r.s, r.s))));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const g of world.rings) for (const [i, s] of ringStones(g).entries()) {
    const geo = new THREE4.BoxGeometry(1.1, s.h, 0.62, 3, 8, 2), p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y2 = p.getY(k) / s.h + 0.5, taper = 1 - y2 * 0.28, n = Math.sin(p.getY(k) * 3 + i) * 0.05 + Math.sin(p.getX(k) * 9 + p.getY(k) * 5) * 0.025;
      p.setX(k, p.getX(k) * taper + n);
      p.setZ(k, p.getZ(k) * taper + n * 0.7);
      if (y2 > 0.95) p.setY(k, p.getY(k) - Math.abs(p.getX(k)) * 0.25);
    }
    geo.computeVertexNormals();
    geo.setAttribute("color", new THREE4.Float32BufferAttribute(new Array(p.count * 3).fill(0.92), 3));
    const m = new THREE4.Mesh(geo, mat), y = world.groundAt(s.x, s.z);
    if (s.fallen) {
      m.position.set(s.x, y + 0.25, s.z);
      m.rotation.set(Math.PI / 2 - 0.05, 0, s.yaw + 0.4);
    } else {
      m.position.set(s.x, y + s.h / 2 - 0.3, s.z);
      m.rotation.set((h012(i, 3) - 0.5) * 0.12, s.yaw + Math.PI / 2, (h012(i, 4) - 0.5) * 0.12);
    }
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  scene.add(group);
  return group;
}
function softDot() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.4, "rgba(255,255,255,.5)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE4.CanvasTexture(c);
}
function makePackModel() {
  const wmat = new THREE4.MeshStandardMaterial({ map: woolTexture(), roughness: 1 });
  const lt = leatherTexture(), lmat = new THREE4.MeshStandardMaterial({ map: lt, roughness: 0.7 }), dark = new THREE4.MeshStandardMaterial({ color: 3022096, roughness: 0.6 }), brass = new THREE4.MeshStandardMaterial({ color: 11569726, metalness: 0.9, roughness: 0.35 });
  const pack = new THREE4.Group(), body = new THREE4.Mesh(new THREE4.CapsuleGeometry(0.17, 0.22, 6, 14), lmat);
  body.scale.set(1.05, 1, 0.62);
  body.position.y = 0.3;
  pack.add(body);
  const flap = new THREE4.Mesh(new THREE4.SphereGeometry(0.19, 14, 8, 0, 6.28, 0, 1.4), lmat);
  flap.scale.set(1.02, 0.5, 0.68);
  flap.position.y = 0.47;
  pack.add(flap);
  for (const sx of [-0.08, 0.08]) {
    const st = new THREE4.Mesh(new THREE4.BoxGeometry(0.03, 0.26, 0.012), dark);
    st.position.set(sx, 0.42, 0.118);
    pack.add(st);
    const b = new THREE4.Mesh(new THREE4.BoxGeometry(0.035, 0.025, 0.01), brass);
    b.position.set(sx, 0.32, 0.126);
    pack.add(b);
  }
  const blanket = new THREE4.Mesh(new THREE4.CylinderGeometry(0.07, 0.07, 0.42, 10), wmat);
  blanket.rotation.z = Math.PI / 2;
  blanket.position.set(0, 0.6, 0);
  pack.add(blanket);
  pack.traverse((o) => {
    o.castShadow = true;
  });
  pack.name = "pack";
  return pack;
}
function makeFire(scene, fire) {
  const group = new THREE4.Group(), fy = fire.y, stoneMat = new THREE4.MeshStandardMaterial({ map: stoneTexture(), vertexColors: true, roughness: 0.9 });
  const logMat = new THREE4.MeshStandardMaterial({ map: barkTexture("maple"), roughness: 0.95 }), charMat = new THREE4.MeshStandardMaterial({ color: 1840914, roughness: 1 });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 6.28, s = 0.16 + h012(i, 9) * 0.07, m = new THREE4.Mesh(rockGeometry(80 + i, { squash: 0.7, detail: 1 }), stoneMat);
    m.scale.setScalar(s);
    m.position.set(fire.x + Math.cos(a) * 0.62, fy + 0.03, fire.z + Math.sin(a) * 0.62);
    m.castShadow = true;
    group.add(m);
  }
  const ash = new THREE4.Mesh(new THREE4.CircleGeometry(0.55, 24), new THREE4.MeshStandardMaterial({ color: 3814448, roughness: 1 }));
  ash.rotation.x = -Math.PI / 2;
  ash.position.set(fire.x, fy + 0.02, fire.z);
  group.add(ash);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * 6.28 + 0.3, log = new THREE4.Group(), body = new THREE4.Mesh(new THREE4.CylinderGeometry(0.045, 0.055, 0.7, 7), logMat), tip = new THREE4.Mesh(new THREE4.CylinderGeometry(0.03, 0.045, 0.22, 7), charMat);
    tip.position.y = 0.44;
    log.add(body, tip);
    log.position.set(fire.x + Math.cos(a) * 0.22, fy + 0.25, fire.z + Math.sin(a) * 0.22);
    log.lookAt(fire.x, fy + 1.4, fire.z);
    log.rotateX(Math.PI / 2);
    body.castShadow = true;
    group.add(log);
  }
  const flameMat = new THREE4.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE4.AdditiveBlending,
    side: THREE4.DoubleSide,
    uniforms: { uTime: shared.time },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; uniform float uTime;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 u = vUv; float q = n(vec2(u.x*4., u.y*3. - uTime*3.1)) * .6 + n(vec2(u.x*9., u.y*7. - uTime*5.3)) * .4;
        float w = abs(u.x - .5) * (1.6 + u.y * 3.2); float f = clamp(1. - w * 2. - u.y * 1.15 + (q - .5) * 1.1, 0., 1.);
        vec3 c = mix(vec3(.9,.18,.02), vec3(1.,.78,.35), f * f); gl_FragColor = vec4(c * f * 1.6, f); }`
  });
  const flames = new THREE4.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE4.Mesh(new THREE4.PlaneGeometry(0.7, 1), flameMat);
    m.rotation.y = i / 3 * Math.PI;
    m.position.y = 0.48;
    flames.add(m);
  }
  flames.position.set(fire.x, fy, fire.z);
  group.add(flames);
  const light = new THREE4.PointLight(16747068, 6, 9, 2);
  light.position.set(fire.x, fy + 0.7, fire.z);
  group.add(light);
  const dot = softDot(), smokeMat = new THREE4.SpriteMaterial({ map: dot, color: 10130572, transparent: true, depthWrite: false, opacity: 0 }), smoke = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE4.Sprite(smokeMat.clone());
    s.userData.t = i / 18;
    group.add(s);
    smoke.push(s);
  }
  const emberGeo = new THREE4.BufferGeometry(), EM = 26, ep = new Float32Array(EM * 3), eSeed = Array.from({ length: EM }, (_, i) => h012(i, 77));
  emberGeo.setAttribute("position", new THREE4.BufferAttribute(ep, 3));
  const embers = new THREE4.Points(emberGeo, new THREE4.PointsMaterial({ color: 16752704, size: 0.035, map: dot, transparent: true, blending: THREE4.AdditiveBlending, depthWrite: false }));
  group.add(embers);
  scene.add(group);
  let strength = 1;
  return {
    group,
    set strength(k) {
      strength = k;
      flames.visible = k > 0.02;
      light.visible = k > 0.02;
      embers.visible = k > 0.1;
    },
    get strength() {
      return strength;
    },
    dispose() {
      scene.remove(group);
    },
    update(t, dt) {
      light.intensity = strength * 5 + strength * Math.sin(t * 13) * 0.8 + Math.sin(t * 29 + 1) * 0.6 + Math.sin(t * 7.3) * 0.5;
      flames.scale.set(0.4 + strength * 0.6, (0.3 + strength * 0.7) * (1 + Math.sin(t * 9) * 0.06), 0.4 + strength * 0.6);
      for (const s of smoke) {
        const k = s.userData.t = (s.userData.t + dt * 0.11) % 1, drift = k * k * 2.2;
        s.position.set(fire.x + drift * 0.9 + Math.sin(k * 9 + s.id) * 0.15, fy + 0.9 + k * 4.2, fire.z + drift * 0.3);
        s.scale.setScalar(0.35 + k * 2.4);
        s.material.opacity = Math.sin(k * Math.PI) * 0.22 * Math.max(strength, 0.25) * (0.3 + 0.7 * shared.day.value);
        s.material.color.setScalar(0.15 + 0.45 * shared.day.value);
      }
      for (let i = 0; i < EM; i++) {
        const k = (t * (0.35 + eSeed[i] * 0.4) + eSeed[i]) % 1;
        ep[i * 3] = fire.x + Math.sin(eSeed[i] * 40 + k * 6) * 0.25 * k;
        ep[i * 3 + 1] = fy + 0.3 + k * 2.4;
        ep[i * 3 + 2] = fire.z + Math.cos(eSeed[i] * 30 + k * 5) * 0.25 * k;
      }
      emberGeo.attributes.position.needsUpdate = true;
    }
  };
}
function makeCamp(world, scene) {
  const { fire, roll, yaw } = world.camp, group = new THREE4.Group(), stoneMat = new THREE4.MeshStandardMaterial({ map: stoneTexture(), vertexColors: true, roughness: 0.9 });
  const bark = barkTexture("maple"), logMat = new THREE4.MeshStandardMaterial({ map: bark, roughness: 0.95 }), charMat = new THREE4.MeshStandardMaterial({ color: 1840914, roughness: 1 });
  const fy = fire.y;
  const side = V(Math.cos(yaw), 0, -Math.sin(yaw));
  for (const sgn of [-1, 1]) {
    const s = new THREE4.Mesh(new THREE4.CylinderGeometry(0.02, 0.025, 0.95, 5), logMat);
    s.position.set(fire.x + side.x * 0.75 * sgn, fy + 0.45, fire.z + side.z * 0.75 * sgn);
    s.castShadow = true;
    group.add(s);
  }
  const bar = new THREE4.Mesh(new THREE4.CylinderGeometry(0.014, 0.014, 1.7, 5), logMat);
  bar.position.set(fire.x, fy + 0.9, fire.z);
  bar.quaternion.setFromUnitVectors(V(0, 1, 0), side);
  group.add(bar);
  const seat = new THREE4.Mesh(new THREE4.CylinderGeometry(0.2, 0.22, 1.6, 10), logMat), back = V(Math.sin(yaw + Math.PI), 0, Math.cos(yaw + Math.PI));
  seat.position.set(fire.x + back.x * 1.5 + side.x * 0.3, world.groundAt(fire.x + back.x * 1.5, fire.z + back.z * 1.5) + 0.15, fire.z + back.z * 1.5 + side.z * 0.3);
  seat.quaternion.setFromUnitVectors(V(0, 1, 0), side);
  seat.castShadow = seat.receiveShadow = true;
  group.add(seat);
  const bedMat = new THREE4.MeshStandardMaterial({ map: woolTexture(), roughness: 1 }), bed = new THREE4.BoxGeometry(0.85, 0.07, 1.95, 10, 1, 20), bp = bed.attributes.position;
  for (let k = 0; k < bp.count; k++) bp.setY(k, bp.getY(k) + Math.sin(bp.getX(k) * 9 + bp.getZ(k) * 4) * 0.02 + Math.sin(bp.getZ(k) * 7) * 0.012);
  bed.computeVertexNormals();
  const bedM = new THREE4.Mesh(bed, bedMat), pillow = new THREE4.Mesh(new THREE4.CylinderGeometry(0.13, 0.13, 0.8, 12), bedMat);
  pillow.rotation.z = Math.PI / 2;
  pillow.position.set(0, 0.1, -0.88);
  const rollG = new THREE4.Group();
  rollG.add(bedM, pillow);
  rollG.position.set(roll.x, roll.y + 0.04, roll.z);
  rollG.rotation.y = roll.yaw + Math.PI;
  bedM.receiveShadow = true;
  pillow.castShadow = true;
  group.add(rollG);
  const pack = makePackModel();
  const packAt = { x: roll.x + side.x * 0.75, z: roll.z + side.z * 0.75 };
  pack.position.set(packAt.x, world.groundAt(packAt.x, packAt.z), packAt.z);
  pack.rotation.set(-0.25, roll.yaw + 0.6, 0);
  group.add(pack);
  scene.add(group);
  const hearth = makeFire(scene, fire);
  return {
    group,
    pack,
    fire,
    hearth,
    packAt: { ...packAt, y: world.groundAt(packAt.x, packAt.z) },
    takePack() {
      pack.visible = false;
    },
    update(t, dt) {
      hearth.update(t, dt);
    }
  };
}
var cyl = (r, h, rt = r) => new THREE4.CylinderGeometry(rt, r, h, 5).translate(0, h / 2, 0);
var ball = (r, d = 1) => new THREE4.IcosahedronGeometry(r, d);
function herbGeometry(kind) {
  const R = rng(hash(kind.length, kind.charCodeAt(0))), parts = [];
  const stem = 4876842, leaf = 4023076;
  if (kind === "yarrow") for (let s = 0; s < 4; s++) {
    const x = (R() - 0.5) * 0.12, z = (R() - 0.5) * 0.12, h = 0.5 + R() * 0.25;
    parts.push([cyl(6e-3, h, 4e-3), stem, at(x, 0, z, (R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15)]);
    for (let l = 0; l < 4; l++) parts.push([new THREE4.BoxGeometry(0.012, 4e-3, 0.14), leaf, at(x, 0.05 + l * 0.1, z, 0.3, R() * 6.28, 0)]);
    for (let f = 0; f < 22; f++) {
      const a = R() * 6.28, r = Math.sqrt(R()) * 0.065;
      parts.push([ball(0.013, 0), f % 5 ? 15525588 : 14208950, at(x + Math.cos(a) * r, h + 0.01 - r * r * 3, z + Math.sin(a) * r)]);
    }
  }
  if (kind === "thistle") {
    parts.push([cyl(0.012, 0.85, 7e-3), stem]);
    for (let l = 0; l < 7; l++) parts.push([new THREE4.ConeGeometry(0.035, 0.22, 3), leaf, at(0, 0.08 + l * 0.09, 0, Math.PI / 2 - 0.4, l * 2.4, 0)]);
    for (let f = 0; f < 3; f++) {
      const x = (f - 1) * 0.07, y = 0.82 + f % 2 * 0.06;
      parts.push([ball(0.032, 1), 5073452, at(x, y, 0)]);
      parts.push([cyl(0.028, 0.045, 0.036), 9322380, at(x, y + 0.02, 0)]);
    }
  }
  if (kind === "clover") for (let s = 0; s < 9; s++) {
    const x = (R() - 0.5) * 0.3, z = (R() - 0.5) * 0.3, h = 0.06 + R() * 0.12;
    for (let l = 0; l < 3; l++) {
      const a = l * 2.09 + R();
      parts.push([new THREE4.CylinderGeometry(0.018, 0.018, 3e-3, 6), 5012014, at(x + Math.cos(a) * 0.016, h * 0.6, z + Math.sin(a) * 0.016)]);
    }
    if (s % 2) {
      parts.push([cyl(3e-3, h), stem, at(x, 0, z)]);
      parts.push([new THREE4.CapsuleGeometry(0.012, 0.022, 2, 6), 13084840, at(x, h + 0.01, z)]);
    }
  }
  if (kind === "meadowsweet") for (let s = 0; s < 3; s++) {
    const x = (R() - 0.5) * 0.2, z = (R() - 0.5) * 0.2, h = 0.8 + R() * 0.3;
    parts.push([cyl(7e-3, h, 5e-3), 6965818, at(x, 0, z)]);
    for (let l = 0; l < 3; l++) parts.push([new THREE4.BoxGeometry(0.05, 4e-3, 0.16), leaf, at(x, 0.15 + l * 0.18, z, 0.2, R() * 6.28, 0)]);
    for (let f = 0; f < 34; f++) parts.push([ball(0.012 + R() * 0.01, 0), f % 4 ? 15788752 : 14998714, at(x + (R() - 0.5) * 0.12, h - R() * 0.22, z + (R() - 0.5) * 0.12)]);
  }
  if (kind === "mushroom") for (let s = 0; s < 3; s++) {
    const x = (R() - 0.5) * 0.2, z = (R() - 0.5) * 0.2, k = 0.7 + R() * 0.6;
    parts.push([cyl(0.012 * k, 0.06 * k, 0.01 * k), 15657180, at(x, 0, z)]);
    parts.push([new THREE4.SphereGeometry(0.05 * k, 12, 6, 0, 6.28, 0, 1.25), 15261644, at(x, 0.055 * k, z, 0, 0, 0, V(1, 0.7, 1))]);
    parts.push([new THREE4.CircleGeometry(0.047 * k, 12), 6966332, at(x, 0.068 * k, z, Math.PI / 2)]);
  }
  if (kind === "keys") {
    parts.push([cyl(8e-3, 0.35, 4e-3), 5916210, at(0, 0.01, 0, Math.PI / 2, 0.4, 0)]);
    for (let s = 0; s < 5; s++) {
      const x = (R() - 0.5) * 0.3, z = (R() - 0.5) * 0.3, a = R() * 6.28;
      for (const w of [-1, 1]) parts.push([new THREE4.SphereGeometry(0.03, 6, 4), 10783322, at(x + Math.cos(a + w * 0.4) * 0.03, 0.012, z + Math.sin(a + w * 0.4) * 0.03, 0, -a - w * 0.4, 0, V(1.4, 0.15, 0.45))]);
    }
  }
  if (kind === "marigold") for (let s = 0; s < 5; s++) {
    const x = (R() - 0.5) * 0.3, z = (R() - 0.5) * 0.3, h = 0.15 + R() * 0.15;
    for (let l = 0; l < 3; l++) parts.push([new THREE4.CylinderGeometry(0.05, 0.05, 4e-3, 10), 3037730, at(x + (R() - 0.5) * 0.1, 0.06 + l * 0.03, z + (R() - 0.5) * 0.1, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4)]);
    parts.push([cyl(4e-3, h), stem, at(x, 0, z)]);
    for (let p = 0; p < 5; p++) {
      const a = p * 1.256;
      parts.push([new THREE4.SphereGeometry(0.018, 6, 4), 15909402, at(x + Math.cos(a) * 0.018, h + 0.01, z + Math.sin(a) * 0.018, 0, 0, 0, V(1, 0.4, 1))]);
    }
  }
  if (kind === "resin") {
    parts.push([new THREE4.BoxGeometry(0.2, 0.32, 0.03), 5914672, at(0, 0.25, 0, 0, 0, 0.05)]);
    for (let b = 0; b < 7; b++) parts.push([ball(0.016 + R() * 0.014, 1), b % 3 ? 14191130 : 15773760, at((R() - 0.5) * 0.15, 0.12 + R() * 0.3, 0.025)]);
  }
  if (kind === "bilberry") for (let s = 0; s < 6; s++) {
    const x = (R() - 0.5) * 0.4, z = (R() - 0.5) * 0.4, h = 0.18 + R() * 0.15;
    parts.push([cyl(4e-3, h), 4876842, at(x, 0, z, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4)]);
    for (let l = 0; l < 6; l++) parts.push([new THREE4.BoxGeometry(0.025, 3e-3, 0.015), 4090406, at(x + (R() - 0.5) * 0.08, h * (0.3 + R() * 0.7), z + (R() - 0.5) * 0.08, 0, R() * 6.28, 0)]);
    for (let b = 0; b < 3; b++) parts.push([ball(8e-3, 0), 2238026, at(x + (R() - 0.5) * 0.06, h * (0.3 + R() * 0.5), z + (R() - 0.5) * 0.06)]);
  }
  if (kind === "deadwood") {
    const l = 1.3 + R() * 0.6, r = 0.05 + R() * 0.025, a = R() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
    parts.push([new THREE4.CylinderGeometry(r * 0.6, r, l, 7), 9076074, at(0, r * 0.9, 0, Math.PI / 2, a, 0)]);
    for (let b = 0; b < 3; b++) {
      const t = (R() - 0.3) * l * 0.6, bl = 0.35 + R() * 0.4;
      parts.push([new THREE4.CylinderGeometry(r * 0.2, r * 0.4, bl, 5), 8220765, at(sa * t + ca * bl * 0.3 * (b % 2 ? 1 : -1), r + 0.04, ca * t - sa * bl * 0.3 * (b % 2 ? 1 : -1), Math.PI / 2, a + (b % 2 ? 0.9 : -0.9), 0)]);
    }
    for (let s = 0; s < 4; s++) {
      const sl = 0.3 + R() * 0.4, sr = 0.012 + R() * 0.012;
      parts.push([new THREE4.CylinderGeometry(sr * 0.7, sr, sl, 5), s % 2 ? 7233614 : 9733746, at((R() - 0.5) * 0.9, sr, (R() - 0.5) * 0.9, Math.PI / 2, R() * 6.28, 0)]);
    }
  }
  if (kind === "blackberry") {
    for (let c = 0; c < 7; c++) {
      const a = c / 7 * 6.28 + R(), r = 0.45 + R() * 0.25;
      const curve = new THREE4.QuadraticBezierCurve3(V(0, 0, 0), V(Math.cos(a) * r * 0.4, 0.75 + R() * 0.2, Math.sin(a) * r * 0.4), V(Math.cos(a) * r, 0.15, Math.sin(a) * r));
      parts.push([new THREE4.TubeGeometry(curve, 8, 0.01, 4), 6044218]);
      for (let l = 0; l < 7; l++) {
        const p = curve.getPoint(0.2 + l * 0.11);
        parts.push([new THREE4.BoxGeometry(0.11, 8e-3, 0.08), 3100706, at(p.x, p.y + 0.02, p.z, R() - 0.5, R() * 6.28, R() - 0.5)]);
        if (l % 2) for (let b = 0; b < 3; b++) parts.push([ball(0.011, 0), b ? 1838876 : 5903910, at(p.x + (R() - 0.5) * 0.05, p.y - 0.02, p.z + (R() - 0.5) * 0.05)]);
      }
    }
  }
  return merge(parts);
}
function makeHerbs(world, scene) {
  const mat = new THREE4.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE4.DoubleSide, emissive: 16773824, emissiveIntensity: 0 });
  const kinds = [...new Set(world.herbs.map((h) => h.kind))], index = /* @__PURE__ */ new Map(), meshes = {};
  for (const kind of kinds) {
    const list = world.herbs.filter((h) => h.kind === kind), mesh = new THREE4.InstancedMesh(herbGeometry(kind), mat, list.length);
    list.forEach((h, i) => {
      mesh.setMatrixAt(i, at(h.x, h.y - 0.02, h.z, 0, h.yaw, 0, 0.85 + h012(i, 5) * 0.4));
      index.set(h.id, { mesh, i, h });
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes[kind] = mesh;
  }
  const gone = /* @__PURE__ */ new Map(), zero = new THREE4.Matrix4().makeScale(0, 0, 0), place = (e) => at(e.h.x, e.h.y - 0.02, e.h.z, 0, e.h.yaw, 0, 0.85 + h012(e.i, 5) * 0.4);
  return {
    gone,
    // id → when it was picked (ms)
    remove(id, when = Date.now()) {
      const e = index.get(id);
      if (!e || gone.has(id)) return;
      gone.set(id, when);
      e.mesh.setMatrixAt(e.i, zero);
      e.mesh.instanceMatrix.needsUpdate = true;
    },
    restore(id) {
      const e = index.get(id);
      if (!e || !gone.has(id)) return;
      gone.delete(id);
      e.mesh.setMatrixAt(e.i, place(e));
      e.mesh.instanceMatrix.needsUpdate = true;
    },
    nearest(x, z, r = 2.2) {
      let best = null, bd = r;
      for (const h of world.herbs) {
        if (gone.has(h.id)) continue;
        const d = Math.hypot(h.x - x, h.z - z);
        if (d < bd) {
          bd = d;
          best = h;
        }
      }
      return best;
    },
    owl(on, t) {
      mat.emissiveIntensity = on ? 0.18 + Math.sin(t * 2.5) * 0.08 : 0;
    }
  };
}
function attach(scene, { world } = {}) {
  const before = new Set(scene.children), camp = makeCamp(world, scene), herbs = makeHerbs(world, scene);
  makeRocks(world, scene);
  let t = 0;
  return { camp, herbs, update(dt) {
    t += dt;
    shared.time.value = t;
    camp.update(t, dt);
  }, dispose() {
    for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o);
  } };
}
function decorGeometry(kind) {
  const R = rng(hash(kind.length * 7, kind.charCodeAt(1))), parts = [];
  if (kind === "fern") for (let f = 0; f < 9; f++) {
    const a = f / 9 * 6.28 + R() * 0.4, len = 0.55 + R() * 0.35, curve = new THREE4.QuadraticBezierCurve3(V(0, 0, 0), V(Math.cos(a) * len * 0.35, len * 0.75, Math.sin(a) * len * 0.35), V(Math.cos(a) * len, len * 0.25, Math.sin(a) * len));
    parts.push([new THREE4.TubeGeometry(curve, 6, 5e-3, 3), 3955234]);
    for (let k = 1; k < 9; k++) {
      const t = k / 9, p = curve.getPoint(t), w = 0.13 * (1 - t * 0.8);
      for (const sd of [-1, 1]) parts.push([new THREE4.BoxGeometry(w, 3e-3, 0.022), k % 2 ? 4156966 : 4880940, at(p.x - Math.sin(a) * w * 0.5 * sd, p.y, p.z + Math.cos(a) * w * 0.5 * sd, 0, -a + Math.PI / 2, -0.3 * sd)]);
    }
  }
  if (kind === "heather") for (let s = 0; s < 14; s++) {
    const x = (R() - 0.5) * 0.6, z = (R() - 0.5) * 0.6, h = 0.18 + R() * 0.22;
    parts.push([new THREE4.ConeGeometry(0.06, h, 5), R() < 0.5 ? 3820070 : 4868650, at(x, h / 2, z)]);
    parts.push([new THREE4.CylinderGeometry(0.018, 0.03, h * 0.5, 5), R() < 0.7 ? 9063050 : 11037344, at(x, h * 0.85, z)]);
  }
  if (kind === "reeds") for (let s = 0; s < 18; s++) {
    const x = (R() - 0.5) * 0.5, z = (R() - 0.5) * 0.5, h = 1.1 + R() * 0.9;
    parts.push([new THREE4.CylinderGeometry(4e-3, 9e-3, h, 4).translate(0, h / 2, 0), R() < 0.5 ? 6978106 : 8030790, at(x, 0, z, (R() - 0.5) * 0.15, 0, (R() - 0.5) * 0.15)]);
    if (s % 3 === 0) parts.push([new THREE4.CapsuleGeometry(0.014, 0.12, 2, 5), 4863012, at(x, h - 0.08, z)]);
  }
  return merge(parts);
}
function makeDecor(world, scene) {
  const mat = new THREE4.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE4.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = "uniform float uTime;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
    #else
      float ph = 0.;
    #endif
    float k = max(position.y, 0.); transformed.x += sin(uTime * 1.6 + ph) * .06 * k * k; transformed.z += cos(uTime * 1.3 + ph) * .04 * k * k;`);
  };
  const group = new THREE4.Group();
  for (const kind of ["fern", "heather", "reeds"]) {
    const list = world.decor.filter((d) => d.kind === kind);
    if (!list.length) continue;
    const mesh = new THREE4.InstancedMesh(decorGeometry(kind), mat, list.length);
    list.forEach((d, i) => mesh.setMatrixAt(i, at(d.x, d.y - 0.02, d.z, 0, d.yaw, 0, d.s)));
    mesh.receiveShadow = true;
    mesh.castShadow = kind !== "heather";
    group.add(mesh);
  }
  scene.add(group);
  return group;
}
export {
  attach,
  decorGeometry,
  herbGeometry,
  makeCamp,
  makeDecor,
  makeFire,
  makeHerbs,
  makePackModel,
  makeRocks,
  merge
};
