// projects/hearthwild/land.js
import * as THREE3 from "three";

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
var mix3 = (A, B, t) => [mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)];
function groundTexture() {
  return toTexture(paint(512, 512, (u, v) => {
    const n = tfbm(u * 8, v * 8, 8, 3), f = tnoise(u * 90, v * 90, 90, 4), s = tnoise(u * 34, v * 34, 34, 5);
    let c = mix3([54, 72, 30], [88, 104, 44], n);
    c = mix3(c, [96, 80, 50], Math.max(0, s - 0.62) * 2.2);
    c = mix3(c, [30, 42, 18], f * 0.35);
    return c;
  }));
}
function dirtTexture() {
  const c = paint(512, 512, (u, v) => {
    const n = tfbm(u * 6, v * 6, 6, 11), g2 = tnoise(u * 160, v * 160, 160, 12), m = tfbm(u * 3, v * 3, 3, 13, 3);
    let col = mix3([112, 92, 66], [146, 124, 92], n);
    col = mix3(col, [82, 66, 48], Math.max(0, m - 0.55) * 1.8);
    col = mix3(col, [170, 152, 120], Math.max(0, g2 - 0.8) * 2.5);
    return col.map((x) => x * (0.92 + g2 * 0.12));
  });
  const g = c.getContext("2d");
  for (let i = 0; i < 260; i++) {
    const x = h01(21, i) * 512, y = h01(22, i) * 512, r = 1 + h01(23, i) ** 3 * 6, l = 120 + h01(24, i) * 70;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
      g.fillStyle = `rgba(${l * 0.6},${l * 0.55},${l * 0.48},0.55)`;
      g.beginPath();
      g.ellipse(x + ox + 1, y + oy + 1.5, r, r * 0.7, h01(25, i) * 3, 0, 7);
      g.fill();
      g.fillStyle = `rgb(${l},${l * 0.93},${l * 0.82})`;
      g.beginPath();
      g.ellipse(x + ox, y + oy, r, r * 0.7, h01(25, i) * 3, 0, 7);
      g.fill();
    }
  }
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
function waterNormal() {
  return toTexture(paint(256, 256, (u, v) => {
    const e = 1 / 256, h = (a, b) => tfbm(a * 8, b * 8, 8, 111, 3);
    const dx = h(u + e, v) - h(u - e, v), dy = h(u, v + e) - h(u, v - e);
    return [128 - dx * 1800, 128 - dy * 1800, 255];
  }), { srgb: false });
}

// projects/hearthwild/hamlet.js
import * as THREE2 from "three";
function woodpileAt(H) {
  const c = H.cottages[1 % H.cottages.length], back = c.yaw + Math.PI;
  return { x: c.x + Math.sin(back) * 3.6 + Math.cos(c.yaw) * 1.5, z: c.z + Math.cos(back) * 3.6 - Math.sin(c.yaw) * 1.5, yaw: c.yaw };
}

// projects/hearthwild/land.js
var WIND = new THREE3.Vector2(1, 0.35).normalize();
var shared = { time: { value: 0 }, cam: { value: new THREE3.Vector3() }, day: { value: 1 } };
function sunAt(hours, out = new THREE3.Vector3()) {
  const a = (hours - 6) / 24 * Math.PI * 2;
  return out.set(Math.cos(a) * 0.75, Math.sin(a) * 0.88, -0.45 + Math.sin(a) * 0.1).normalize();
}
var smooth01 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var daylight = (sunY) => smooth01(-0.1, 0.18, sunY);
function makeSky(renderer, scene) {
  const sunDir = sunAt(12), u = { uSun: { value: sunDir }, uDay: { value: 1 }, uDusk: { value: 0 } };
  const skyMat = (disc) => new THREE3.ShaderMaterial({
    side: THREE3.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...u, uDisc: { value: disc } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }",
    fragmentShader: `varying vec3 vDir; uniform vec3 uSun; uniform float uDisc, uDay, uDusk;
      float hs(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.);
        vec3 hor = mix(vec3(.018, .025, .045), vec3(.62, .73, .83), uDay), zen = mix(vec3(.002, .004, .012), vec3(.06, .19, .52), uDay);
        float toSun = max(dot(normalize(vec3(d.x, 0., d.z)), normalize(vec3(uSun.x, 0., uSun.z))), 0.);
        hor = mix(hor, vec3(.95, .42, .16), uDusk * (.35 + .65 * toSun * toSun) * (1. - smoothstep(0., .35, h)));
        vec3 col = mix(hor, zen, pow(h, .5));
        if (d.y < 0.) col = mix(hor, hor * .45, min(1., -d.y * 3.));
        float s = max(dot(d, uSun), 0.), m = max(dot(d, -uSun), 0.);
        col += vec3(1., .85, .6) * (pow(s, 6.) * .18 + pow(s, 48.) * .35) * max(uDay, uDusk) + uDisc * vec3(30.) * smoothstep(.99955, .9998, s) * step(-.02, uSun.y);
        col += uDisc * vec3(.6, .65, .75) * smoothstep(.99975, .9999, m) * (1. - uDay);
        vec3 g = floor(d * 380.); float st = step(.9975, hs(g)) * smoothstep(.02, .3, d.y) * (1. - uDay) * uDisc;
        col += vec3(st * (.6 + .4 * hs(g + 7.)));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE3.Mesh(new THREE3.SphereGeometry(4e3, 48, 24), skyMat(1));
  sky.renderOrder = -2;
  sky.frustumCulled = false;
  scene.add(sky);
  const pmrem = new THREE3.PMREMGenerator(renderer), envScene = new THREE3.Scene();
  let envTarget = null;
  envScene.add(new THREE3.Mesh(new THREE3.SphereGeometry(100, 32, 16), skyMat(0)));
  const bakeEnv = () => {
    const old = envTarget;
    envTarget = pmrem.fromScene(envScene, 0, 1, 500);
    scene.environment = envTarget.texture;
    old?.dispose();
  };
  bakeEnv();
  scene.environmentIntensity = 0.7;
  const sun = new THREE3.DirectionalLight(16773596, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  sun.shadow.bias = -4e-4;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const hemi = new THREE3.HemisphereLight(13624063, 5925428, 0.35);
  scene.add(hemi);
  scene.fog = new THREE3.Fog(13359590, 80, 380);
  const fogDay = new THREE3.Color(13359590), fogNight = new THREE3.Color(658966), fogDusk = new THREE3.Color(13666912);
  const cloudDay = { value: 1 };
  const clouds = new THREE3.Mesh(new THREE3.PlaneGeometry(5e3, 5e3), new THREE3.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: shared.time, uDay: cloudDay, uDusk: u.uDusk },
    vertexShader: "varying vec2 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 vP; uniform float uTime, uDay, uDusk;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
      void main(){ vec2 p = vP/900. + vec2(uTime*.004, uTime*.0015); float c = smoothstep(.6,.82,fbm(p)); float edge = length(vP)/2500.;
        c *= 1.-smoothstep(.45,1.,edge); vec3 col = mix(vec3(.78,.8,.84), vec3(1.), smoothstep(.0,.6,fbm(p*2.+3.)));
        col = mix(col * vec3(.05, .06, .09), col, uDay); col = mix(col, col * vec3(1., .62, .45), uDusk * .8);
        gl_FragColor = vec4(col, c*.7); }`
  }));
  clouds.rotation.x = Math.PI / 2;
  clouds.position.y = 420;
  clouds.renderOrder = -1;
  scene.add(clouds);
  const snap = 90 / 2048, lightDir = sunDir.clone(), warm = new THREE3.Color(16756848), white = new THREE3.Color(16773596), moon = new THREE3.Color(10466520);
  let bakeT = 0, lastHours = -1;
  return {
    sun,
    sunDir,
    /** Set the time of day in hours. Returns { day, dusk, night } in 0..1. */
    setTime(hours, dt = 0) {
      sunAt(hours, sunDir);
      const day = daylight(sunDir.y), dusk = Math.exp(-(((sunDir.y - 0.02) / 0.13) ** 2)), moonUp = sunDir.y < -0.05;
      u.uDay.value = day;
      u.uDusk.value = dusk;
      cloudDay.value = day;
      lightDir.copy(moonUp ? sunDir.clone().negate() : sunDir);
      sun.intensity = moonUp ? 0.6 * smooth01(0.05, 0.3, -sunDir.y) : 3.2 * smooth01(-0.02, 0.2, sunDir.y);
      sun.color.copy(moonUp ? moon : white).lerp(warm, moonUp ? 0 : dusk * 0.8);
      hemi.intensity = 0.13 + 0.22 * day + 0.25 * dusk;
      scene.environmentIntensity = 0.14 + 0.56 * day + 0.2 * dusk;
      shared.day.value = Math.max(day, dusk * 0.6);
      scene.fog.color.copy(fogNight).lerp(fogDay, day).lerp(fogDusk, dusk * 0.45);
      scene.fog.far = 140 + 240 * day;
      scene.fog.near = 20 + 60 * day;
      renderer.toneMappingExposure = 0.62 + (1 - day) * 0.5;
      if ((bakeT -= dt) <= 0 || Math.abs(hours - lastHours) > 0.5) {
        bakeT = 6;
        lastHours = hours;
        bakeEnv();
      }
      return { day, dusk, night: 1 - day };
    },
    follow(p) {
      const x = Math.round(p.x / snap) * snap, z = Math.round(p.z / snap) * snap;
      sun.target.position.set(x, p.y, z);
      sun.position.set(x + lightDir.x * 120, p.y + lightDir.y * 120, z + lightDir.z * 120);
      clouds.position.x = p.x;
      clouds.position.z = p.z;
      sky.position.copy(p);
    }
  };
}
function maskField(world) {
  const { dist, ponds, camp, herbs, rocks, trees, rings, seed } = world, data = new Uint8Array(RES * RES * 4), dens = new Float32Array(RES * RES).fill(1);
  const stamp = (x, z, r, fn) => {
    const i0 = Math.max(0, Math.floor((x - r + HALF) / STEP)), i1 = Math.min(RES - 1, Math.ceil((x + r + HALF) / STEP));
    const j0 = Math.max(0, Math.floor((z - r + HALF) / STEP)), j1 = Math.min(RES - 1, Math.ceil((z + r + HALF) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(-HALF + (i + 0.5) * STEP - x, -HALF + (j + 0.5) * STEP - z);
      if (d < r) fn(j * RES + i, d / r);
    }
  };
  const wet = new Float32Array(RES * RES);
  for (const p of ponds) {
    stamp(p.x, p.z, p.r * 1.6, (o, t2) => {
      wet[o] = Math.max(wet[o], 1 - t2);
    });
    stamp(p.x, p.z, p.r * 1.02, (o) => {
      dens[o] = 0;
    });
  }
  stamp(camp.fire.x, camp.fire.z, 2.6, (o, t2) => {
    dens[o] *= t2 * t2;
  });
  stamp(camp.roll.x, camp.roll.z, 1.6, (o, t2) => {
    dens[o] *= 0.15 + 0.85 * t2 * t2;
  });
  for (const h of herbs) if (["clover", "mushroom", "keys"].includes(h.kind)) stamp(h.x, h.z, 0.7, (o, t2) => {
    dens[o] *= 0.1 + 0.9 * t2;
  });
  for (const r of rocks) stamp(r.x, r.z, r.s * 0.95, (o) => {
    dens[o] = 0;
  });
  for (const t2 of trees) {
    if (t2.species !== "shrub") stamp(t2.x, t2.z, t2.r + 0.3, (o) => {
      dens[o] = 0;
    });
    stamp(t2.x, t2.z, 4 * t2.scale, (o, k) => {
      dens[o] *= 0.55 + 0.45 * k;
    });
  }
  if (world.hamlet) {
    const H = world.hamlet;
    stamp(H.x, H.z, 17, (o, t2) => {
      dens[o] *= 0.35 + 0.65 * t2 * t2;
    });
    for (const c of H.cottages) stamp(c.x, c.z, 3.6, (o) => {
      dens[o] = 0;
    });
    stamp(H.well.x, H.well.z, 1.4, (o) => {
      dens[o] = 0;
    });
    stamp(H.stall.x, H.stall.z, 1.8, (o) => {
      dens[o] = 0;
    });
    const wp = woodpileAt(H);
    stamp(wp.x, wp.z, 2.4, (o, t2) => {
      dens[o] *= t2 * t2;
    });
  }
  for (const g of rings) for (const s of ringStones(g)) stamp(s.x, s.z, s.fallen ? 1.8 : 0.9, (o) => {
    dens[o] = 0;
  });
  for (let o = 0; o < RES * RES; o++) {
    const i = o % RES, j = o / RES | 0, x = -HALF + (i + 0.5) * STEP, z = -HALF + (j + 0.5) * STEP;
    const dry = 0.5 + 0.5 * Math.sin(x * 0.043 + Math.sin(z * 0.031 + seed) * 2.5) * Math.sin(z * 0.037 + Math.cos(x * 0.022) * 2);
    const bi = Math.min(BRES - 1, Math.floor((x + HALF) / BSTEP)) + Math.min(BRES - 1, Math.floor((z + HALF) / BSTEP)) * BRES, bw = world.biomeWeights;
    const grassy = bw ? bw[bi * 5] * 1 + bw[bi * 5 + 1] * 0.7 + bw[bi * 5 + 2] * 0.35 + bw[bi * 5 + 3] * 0.8 + bw[bi * 5 + 4] * 0.95 : 1;
    data[o * 4] = Math.min(255, dist[o] * 10);
    data[o * 4 + 1] = dens[o] * grassy * 255;
    data[o * 4 + 2] = wet[o] * 255;
    data[o * 4 + 3] = dry * 255;
  }
  const t = new THREE3.DataTexture(data, RES, RES, THREE3.RGBAFormat);
  t.magFilter = t.minFilter = THREE3.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function heightTexture(world) {
  const n = HRES + 1, half = new Uint16Array(n * n);
  for (let k = 0; k < n * n; k++) half[k] = THREE3.DataUtils.toHalfFloat(world.heights[k]);
  const t = new THREE3.DataTexture(half, n, n, THREE3.RedFormat, THREE3.HalfFloatType);
  t.magFilter = t.minFilter = THREE3.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function makeTerrain(world, mask, look = lookField(world)) {
  const g = new THREE3.PlaneGeometry(SIZE, SIZE, HRES, HRES);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let k = 0; k < pos.count; k++) pos.setY(k, world.heights[k]);
  g.computeVertexNormals();
  const ground = groundTexture(), dirt = dirtTexture(), rock = stoneTexture();
  const mat = new THREE3.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMask: { value: mask }, uLook: { value: look }, uGround: { value: ground }, uDirt: { value: dirt }, uRock: { value: rock }, uHalf: { value: HALF }, uSize: { value: SIZE } });
    s.vertexShader = "varying vec3 vW; varying vec3 vWN;\n" + s.vertexShader.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n vW = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
    s.fragmentShader = "varying vec3 vW; varying vec3 vWN; uniform sampler2D uMask, uLook, uGround, uDirt, uRock; uniform float uHalf, uSize;\n" + s.fragmentShader.replace("#include <map_fragment>", `
      vec4 m = texture2D(uMask, (vW.xz + uHalf) / uSize);
      float pd = m.r * 25.5;
      vec3 g = texture2D(uGround, vW.xz / 3.1).rgb * mix(0.8, 1.15, texture2D(uGround, vW.xz / 41.).g * 2.2 - .4);
      g = mix(g, g * vec3(1.25, 1.1, .8), smoothstep(.55, .85, m.a) * .5);
      vec3 d = texture2D(uDirt, vW.xz / 4.3).rgb;
      float edge = (texture2D(uDirt, vW.xz / 1.3).r - .45) * 1.1 + (texture2D(uGround, vW.xz / 9.).r - .3);
      float pm = 1. - smoothstep(.85 + edge * .5, 1.55 + edge * .6, pd);
      vec4 lk = texture2D(uLook, (vW.xz + uHalf) / uSize);
      float nz = texture2D(uGround, vW.xz / 7.).r;
      float lp = smoothstep(.48, .62, m.a + (nz - .5) * .4);
      vec3 moss = mix(vec3(.12, .17, .05), vec3(.2, .25, .08), nz);
      vec3 litter = mix(vec3(.2, .15, .08), vec3(.3, .23, .12), nz) * (.8 + texture2D(uDirt, vW.xz / 2.).r * .4);
      g = mix(g, mix(moss, litter, lp), lk.r * .8);   // woodland: moss and grass with drifts of leaf litter; needles in the pinewood
      g = mix(g, mix(vec3(.17, .12, .1), vec3(.3, .18, .26), nz), lk.g * .7);                                                 // heather over peat
      g = mix(g, mix(vec3(.16, .17, .08), vec3(.3, .32, .12), nz), lk.b * .6);                                                // fen sedge and peat
      float steep = smoothstep(.82, .62, vWN.y);
      g = mix(g, texture2D(uRock, vW.xz / 4.).rgb * .8, steep);
      vec3 col = mix(g, d, pm);
      col = mix(col, vec3(.16, .14, .1), smoothstep(.35, .9, m.b) * .75);
      diffuseColor.rgb *= col;`);
  };
  const mesh = new THREE3.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}
function makeGrass(heightTex, mask, { radius = 34, count = 19e4, look } = {}) {
  const base = new THREE3.BufferGeometry(), seg = 4, P = [], I = [];
  for (let s = 0; s < seg; s++) {
    const t = s / seg;
    P.push(-0.5, t, 0, 0.5, t, 0);
  }
  P.push(0, 1, 0);
  for (let s = 0; s < seg - 1; s++) {
    const a = s * 2;
    I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  I.push((seg - 1) * 2, (seg - 1) * 2 + 1, seg * 2);
  const geo = new THREE3.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE3.Float32BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE3.Float32BufferAttribute(P.map((_, i) => i % 3 === 2 ? 1 : 0), 3));
  geo.setIndex(I);
  const off = new Float32Array(count * 2);
  for (let i = 0; i < count * 2; i++) off[i] = Math.random() * radius * 2;
  geo.setAttribute("aOff", new THREE3.InstancedBufferAttribute(off, 2));
  geo.instanceCount = count;
  const mat = new THREE3.MeshStandardMaterial({ side: THREE3.DoubleSide, roughness: 0.85, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.time, uCam: shared.cam, uHeight: { value: heightTex }, uMask: { value: mask }, uLook: { value: look }, uR: { value: radius }, uHalf: { value: HALF }, uSize: { value: SIZE }, uWind: { value: WIND } });
    s.vertexShader = `uniform float uTime, uR, uHalf, uSize; uniform vec3 uCam; uniform vec2 uWind; uniform sampler2D uHeight, uMask, uLook; attribute vec2 aOff; varying vec3 vGrass; varying float vT;
      float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
` + s.vertexShader.replace("#include <beginnormal_vertex>", `
        vec2 k = floor((uCam.xz - aOff) / (2. * uR) + .5);
        vec2 wxz = aOff + k * 2. * uR;
        vec2 sd = aOff * 1.37 + k * 17.31;
        float r1 = gh(sd), r2 = gh(sd + 3.1), r3 = gh(sd + 7.7), r4 = gh(sd + 11.3);
        // Tufts: blades gather toward a jittered centre in a 0.42 m cell and share its height and tint.
        mat2 rot = mat2(.8, .6, -.6, .8); vec2 rw = rot * wxz;   // a rotated, fully jittered lattice so tufts never line up in rows
        vec2 cell = floor(rw / .42), cc = transpose(rot) * ((cell + vec2(gh(cell * 1.7), gh(cell * 2.3 + 5.))) * .42);
        float c1 = gh(cell + 9.1), c2 = gh(cell + 4.4);
        vec2 fromC = wxz - cc; wxz = cc + fromC * (.4 + .55 * r3); fromC = wxz - cc;
        float hres = ${(HRES + 1).toFixed(1)};
        float gy = textureLod(uHeight, ((wxz + uHalf) / ${HSTEP.toFixed(4)} + .5) / hres, 0.).r;
        vec4 m = textureLod(uMask, (wxz + uHalf) / uSize, 0.);
        float pd = m.r * 25.5;
        vec4 lk = textureLod(uLook, (wxz + uHalf) / uSize, 0.);
        float hgt = (.22 + .3 * r1 * r1 + .12 * r4) * (.55 + .7 * c1) * mix(1., 1.4, m.b) * lk.a * 1.5;
        hgt *= mix(.3, 1., smoothstep(1.4, 3.6, pd));
        if (pd < 1.05 + r2 * .5 || r3 > m.g * (1. - lk.r * smoothstep(.45, .75, m.a) * .8)) hgt = 0.;
        hgt *= 1. - smoothstep(uR * .7, uR * .97, length(wxz - uCam.xz));
        float yaw = r2 * 6.2832; vec2 fd = vec2(cos(yaw), sin(yaw));
        vec2 splay = length(fromC) > .001 ? normalize(fromC) : fd;   // blades arch outward from the tuft
        float t = position.y;
        float gust = sin(dot(wxz, uWind) * .17 - uTime * 1.7 + sin(wxz.y * .045 + uTime * .3) * 2.2) * .5 + .5;
        float bend = (.12 + .9 * gust * gust + sin(uTime * 6.5 + r4 * 30.) * .06) * t * t;
        vec2 lean = uWind * bend * hgt * .85 + splay * (.15 + .35 * r4) * t * t * hgt;
        float w = (.011 + .009 * r3) * (.55 + min(hgt, 1.) * .7) * (1. - pow(t, 1.6) * .92);
        vec3 bladePos = vec3(wxz.x, gy, wxz.y) + vec3(-fd.y, 0., fd.x) * position.x * w * 2. + vec3(lean.x, t * hgt * (1. - .22 * bend), lean.y);
        vec3 objectNormal = normalize(vec3(fd.x, 0., fd.y) * .55 + vec3(-fd.y, 0., fd.x) * position.x * 1.2 + vec3(splay.x, 0., splay.y) * t * .5 + vec3(0., 1., 0.));
        vec3 col = mix(vec3(.08, .17, .03), vec3(.19, .3, .05), r1 * .6 + c2 * .4);
        col = mix(col, vec3(.36, .38, .14), t * t * (.25 + .35 * c2));   // paler, drier tips
        col = mix(col, vec3(.58, .52, .26), smoothstep(.6, .85, m.a) * (.35 + .5 * r4));
        col = mix(col, vec3(.14, .3, .09), m.b * .7);
        col = mix(col, col * vec3(.75, .85, .7), lk.r); col = mix(col, vec3(.3, .22, .16) + r1 * vec3(.12, .06, .08), lk.g * .7); col = mix(col, vec3(.34, .36, .12) + r4 * vec3(.08, .06, 0.), lk.b * .65);
        vGrass = col; vT = t;`).replace("#include <begin_vertex>", "vec3 transformed = bladePos;");
    s.fragmentShader = "varying vec3 vGrass; varying float vT;\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= vGrass * mix(.3, 1.0, vT);");
  };
  const mesh = new THREE3.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
function makePonds(world) {
  const normal = waterNormal(), group = new THREE3.Group();
  const mat = new THREE3.MeshStandardMaterial({ color: 2375738, roughness: 0.04, metalness: 0.1, normalMap: normal, normalScale: new THREE3.Vector2(0.25, 0.25), transparent: true, opacity: 0.9 });
  normal.repeat.set(3, 3);
  for (const p of world.ponds) {
    const m = new THREE3.Mesh(new THREE3.CircleGeometry(p.r * 1.25, 48), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, p.level, p.z);
    group.add(m);
  }
  return { group, update(t) {
    normal.offset.set(t * 0.01, t * 6e-3);
  } };
}
function attach(scene, { world, renderer, grass = {} } = {}) {
  const before = new Set(scene.children), sky = makeSky(renderer, scene), mask = maskField(world), heightTex = heightTexture(world), ponds = makePonds(world);
  const look = lookField(world);
  scene.add(makeTerrain(world, mask, look), makeGrass(heightTex, mask, { ...grass, look }), ponds.group);
  return {
    update(dt, camera) {
      shared.time.value += dt;
      shared.cam.value.copy(camera.position);
      sky.follow(camera.position);
      ponds.update(shared.time.value);
    },
    dispose() {
      for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o);
    }
  };
}
function clearGrass(mask, x, z, r) {
  const d = mask.image.data, i0 = Math.max(0, Math.floor((x - r + HALF) / STEP)), i1 = Math.min(RES - 1, Math.ceil((x + r + HALF) / STEP));
  const j0 = Math.max(0, Math.floor((z - r + HALF) / STEP)), j1 = Math.min(RES - 1, Math.ceil((z + r + HALF) / STEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const t = Math.hypot(-HALF + (i + 0.5) * STEP - x, -HALF + (j + 0.5) * STEP - z) / r;
    if (t < 1) d[(j * RES + i) * 4 + 1] *= t * t;
  }
  mask.needsUpdate = true;
}
function lookField(world) {
  const bw = world.biomeWeights, data = new Uint8Array(BRES * BRES * 4), H = [1, 0.6, 0.45, 0.5, 1.35];
  for (let o = 0; o < BRES * BRES; o++) {
    const w = (b) => bw[o * 5 + b];
    data[o * 4] = Math.min(255, (w(1) + w(2) * 0.85) * 255);
    data[o * 4 + 1] = w(3) * 255;
    data[o * 4 + 2] = w(4) * 255;
    let h = 0;
    for (let b = 0; b < 5; b++) h += w(b) * H[b];
    data[o * 4 + 3] = Math.min(255, h / 1.5 * 255);
  }
  const t = new THREE3.DataTexture(data, BRES, BRES, THREE3.RGBAFormat);
  t.magFilter = t.minFilter = THREE3.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export {
  WIND,
  attach,
  clearGrass,
  daylight,
  heightTexture,
  lookField,
  makeGrass,
  makePonds,
  makeSky,
  makeTerrain,
  maskField,
  shared,
  sunAt
};
