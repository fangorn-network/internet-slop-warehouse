// Walk Hoover Dam at full scale. Frame: meters, x east, z south, y elevation. Data is baked by prepare.py.
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Published, build.mjs hands in each part's IPFS url; locally they're the files in data/.
const PARTS = window.HOOVER_PARTS ?? Object.fromEntries(Object.entries({ "core-heights": "core.json", "mid-heights": "mid.json", "far-heights": "far.json", "core-photo": "core.jpg", "mid-photo": "mid.jpg", "far-photo": "far.jpg", mask: "mask.png", world: "world.json", plants: "plants.json" }).map(([k, f]) => ["hoover-dam-" + k, "./data/" + f]));
const part = (k) => PARTS["hoover-dam-" + k], IPFS = "https://ipfs-test.fangorn.network/ipfs/";
const CONTROLLER = "bafkreidyrzarsqgl7dnx7zj676zmey4p7jn7b6neshepl3ppmxrq3govby";   // heightfield-controller
const PH = (n, m = "diff") => `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${n}/${n}_${m}_1k.jpg`;
const FEDERAL = "https://sepolia.fangorn.network/apps/us-federal-data-sepolia/mcp";
const WEATHER = "https://faceabot.com/tools-mcp/weather";                          // found in Fangorn's mcp-servers-mirror
const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("c"), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 0.3, 26000);
camera.rotation.order = "YXZ";
scene.fog = new THREE.FogExp2(0xbccad4, 0.00006);

const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(48), THREE.MathUtils.degToRad(52)); // from the southeast, as in the photo
const sun = new THREE.DirectionalLight(0xfff0d8, 4.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 900 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
const hemi = new THREE.HemisphereLight(0xc9dcec, 0x8a6f55, 1.5);
scene.add(sun, sun.target, hemi);
const sky = new Sky(); sky.scale.setScalar(20000); scene.add(sky);
Object.assign(sky.material.uniforms.turbidity, { value: 2.2 }); sky.material.uniforms.rayleigh.value = 1.1; sky.material.uniforms.mieCoefficient.value = 0.003; sky.material.uniforms.mieDirectionalG.value = 0.8;
sky.material.uniforms.sunPosition.value.copy(SUN);

const tl = new THREE.TextureLoader(); tl.setCrossOrigin("anonymous");
const tex = (url, srgb = true, rep = true) => tl.loadAsync(url).then((t) => {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = false; t.anisotropy = 8; return t;
});
const flat = (c) => { const d = new THREE.DataTexture(new Uint8Array([...c, 255]), 1, 1); d.needsUpdate = true; return d; };
const orFlat = (p, c) => p.catch(() => flat(c));

// ---------- load ----------
async function heights(k) {
  const gz = Uint8Array.from(atob((await (await fetch(part(k + "-heights"))).json()).data), (c) => c.charCodeAt(0));
  const b = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const N = b.length / 2, n = Math.sqrt(N), h = new Float32Array(N);
  for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < n; j++) { const o = i * n + j; v = (v + b[o] + b[N + o] * 256) & 65535; h[o] = v / 50; } }
  return h;
}
const RINGS = { core: { size: 1024, cell: 1 }, mid: { size: 3072, cell: 4 }, far: { size: 12288, cell: 24 } };
const [hc, hm, hf, W, PLANTS, tCore, tMid, tFar, tMask, tRock, tRockN, tCliff, tCon, tAsp] = await Promise.all([
  heights("core"), heights("mid"), heights("far"), fetch(part("world")).then((r) => r.json()), fetch(part("plants")).then((r) => r.json()),
  tex(part("core-photo"), true, false), tex(part("mid-photo"), true, false), tex(part("far-photo"), true, false), tex(part("mask"), false, false),
  orFlat(tex(PH("rocks_ground_05")), [150, 120, 95]), orFlat(tex(PH("rocks_ground_05", "nor_gl"), false), [128, 128, 255]), orFlat(tex(PH("rock_face_03")), [150, 120, 95]),
  orFlat(tex(PH("concrete_wall_008")), [160, 155, 145]), orFlat(tex(PH("asphalt_02")), [90, 90, 90]),
]).catch((e) => { $("lp").textContent = "Couldn't load the terrain: " + e.message; throw e; });
RINGS.core.h = hc; RINGS.mid.h = hm; RINGS.far.h = hf;
const maskPx = (() => { const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(tMask.image, 0, 0, 1024, 1024); return g.getImageData(0, 0, 1024, 1024).data; })();

// ---------- ground ----------
function dem(x, z) {
  for (const k in RINGS) {
    const { size, cell, h } = RINGS[k];
    if (Math.abs(x) >= size / 2 || Math.abs(z) >= size / 2) continue;
    const n = size / cell + 1, u = (x + size / 2) / cell, v = (z + size / 2) / cell, j = Math.floor(u), i = Math.floor(v), a = u - j, b = v - i, o = i * n + j;
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b;
  }
  return 0;
}
// the memorial bridge, from its OSM outline and lidar: deck 463 -> 466 m, arch crown 452 m
const BR = { a: [-463.9, 57.4], b: [50.5, 341.5], w: 26.6 };
{ const dx = BR.b[0] - BR.a[0], dz = BR.b[1] - BR.a[1]; BR.len = Math.hypot(dx, dz); BR.u = [dx / BR.len, dz / BR.len]; BR.n = [-BR.u[1], BR.u[0]]; }
const brY = (s) => { const t = s / BR.len; return 463.2 + 0.8 * t + 2.5 * 4 * t * (1 - t); };
const brP = (s, o = 0) => [BR.a[0] + BR.u[0] * s + BR.n[0] * o, BR.a[1] + BR.u[1] * s + BR.n[1] * o];
const brArch = (s) => 450 - 75 * ((s - 351) / 162) ** 2;
W.decks.push({ kind: "bridge", w: BR.w, p: Array.from({ length: 31 }, (_, i) => brP(-6 + (BR.len + 12) * i / 30)), y: Array.from({ length: 31 }, (_, i) => brY((BR.len + 12) * i / 30 - 6)) });
for (const d of W.decks) { const xs = d.p.map((p) => p[0]), zs = d.p.map((p) => p[1]), m = d.w; d.box = [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m]; }
function ground(x, z, y = 1e9) {                              // y: only decks at or below about this height count
  let g = dem(x, z);
  for (const d of W.decks) {
    const b = d.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    for (let i = 1; i < d.p.length; i++) {
      const [ax, az] = d.p[i - 1], dx = d.p[i][0] - ax, dz = d.p[i][1] - az, L = dx * dx + dz * dz, t = ((x - ax) * dx + (z - az) * dz) / L;
      if (t < -0.02 || t > 1.02) continue;
      const tt = clamp(t, 0, 1), dy = lerp(d.y[i - 1], d.y[i], tt);
      if (Math.hypot(x - ax - dx * tt, z - az - dz * tt) < d.w / 2 && y > dy - 1.6 && dy > g) g = dy;
    }
  }
  for (const b of W.buildings) if (b.top > g && y > b.top - 1.2 && inPoly(x, z, b.p)) g = b.top;
  for (const t of W.intakes) if (g < 373.8 && y > 372 && Math.hypot(x - t.x, z - t.z) < t.r * 1.6) g = 373.8;   // walkway around each intake tower
  return g;
}
const inPoly = (x, z, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
const solid = (x, z, y) => W.buildings.some((b) => y < b.top - 0.5 && inPoly(x, z, b.p)) || W.intakes.some((t) => Math.hypot(x - t.x, z - t.z) < t.r * 0.75);

// ---------- terrain ----------
function terrainMaterial(img, size, core) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tImg: { value: img }, tMask: { value: tMask }, tRock: { value: tRock }, tRockN: { value: tRockN }, tCliff: { value: tCliff }, tCon: { value: tCon }, tAsp: { value: tAsp }, uSize: { value: size } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = position; vWN = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vWP; varying vec3 vWN; uniform sampler2D tImg, tMask, tRock, tRockN, tCliff, tCon, tAsp; uniform float uSize;
float lumi(vec3 c) { return dot(c, vec3(.3, .59, .11)); }
vec3 gTri;
vec3 tri(sampler2D t, vec3 p) { return texture2D(t, p.zy).rgb * gTri.x + texture2D(t, p.xz).rgb * gTri.y + texture2D(t, p.xy).rgb * gTri.z; }
float rel(sampler2D t, vec3 p) { return lumi(tri(t, p)) / lumi(texture2DLodEXT(t, vec2(.5), 12.).rgb); }
float gNear, gMade;`.replace("texture2DLodEXT", "textureLod"))
      .replace("#include <map_fragment>", `
vec3 N0 = normalize(vWN); gTri = pow(abs(N0), vec3(5.)); gTri /= gTri.x + gTri.y + gTri.z;
float dist = length(vWP - cameraPosition), steep = smoothstep(.78, .5, N0.y);
gNear = exp(-dist / 90.); float midN = exp(-dist / 1100.);
vec2 uvI = vWP.xz / uSize + .5;
vec3 base = mix(texture2D(tImg, uvI).rgb, textureLod(tImg, uvI, 4.6).rgb, steep * .85);
float fine = mix(rel(tRock, vWP / 3.1), rel(tCliff, vWP / 5.3), steep), big = mix(1., rel(tCliff, vWP / 37.), .45 + .4 * steep);
base *= mix(1., fine, .8 * gNear) * mix(1., big, midN);
gMade = 0.;
${core ? `vec3 mk = texture2D(tMask, uvI).rgb;
float road = mk.r * smoothstep(.6, .85, N0.y), con = mk.g * (1. - road), walk = mk.b * (1. - road) * smoothstep(.5, .8, N0.y);
vec3 conc = vec3(.50, .455, .385) * mix(1., rel(tCon, vWP / 6.), .55) * mix(1., rel(tCliff, vWP * vec3(.03, .004, .03)), .35);
conc *= 1. - .16 * smoothstep(.93, 1., abs(fract(vWP.y / 1.524) * 2. - 1.)) * steep * exp(-dist / 260.);
base = mix(base, conc, con); base = mix(base, vec3(.42, .39, .34) * mix(1., rel(tCon, vWP / 3.), .6), walk * .85);
base = mix(base, vec3(.105, .102, .1) * mix(1., rel(tAsp, vWP / 2.5), .7 * exp(-dist / 60.)), road);
gMade = max(max(con, walk), road);` : ""}
diffuseColor.rgb = base;`)
      .replace("#include <normal_fragment_maps>", `
{ vec3 nw = normalize(vWN), ax = texture2D(tRockN, vWP.zy / 3.1).xyz * 2. - 1., ay = texture2D(tRockN, vWP.xz / 3.1).xyz * 2. - 1., az = texture2D(tRockN, vWP.xy / 3.1).xyz * 2. - 1.;
  vec3 d = vec3(0., ax.y, ax.x) * gTri.x + vec3(ay.x, 0., ay.y) * gTri.y + vec3(az.x, az.y, 0.) * gTri.z;
  normal = normalize((viewMatrix * vec4(normalize(nw + d * 1.1 * gNear * (1. - gMade)), 0.)).xyz); }`);
  };
  return m;
}
const C = 64, STRIDES = [1, 2, 4, 8];
const INDEX = STRIDES.map((s) => {
  const ix = [], at = (i, j) => i * (C + 1) + j, sk = (C + 1) ** 2;
  for (let i = 0; i < C; i += s) for (let j = 0; j < C; j += s) ix.push(at(i, j), at(i + s, j), at(i, j + s), at(i, j + s), at(i + s, j), at(i + s, j + s));
  const edge = [(t) => at(0, t), (t) => at(C, t), (t) => at(t, 0), (t) => at(t, C)];
  edge.forEach((f, e) => { for (let t = 0; t < C; t += s) { const a = f(t), b = f(t + s), a2 = sk + e * (C + 1) + t, b2 = a2 + s; e === 1 || e === 2 ? ix.push(a, a2, b, b, a2, b2) : ix.push(a, b, a2, b, b2, a2); } });
  return new THREE.BufferAttribute(new Uint16Array(ix), 1);
});
const chunks = [];
function ring(k, mat, hole, skirt) {
  const { size, cell, h } = RINGS[k], n = size / cell + 1, per = (n - 1) / C;
  const at = (i, j) => h[clamp(i, 0, n - 1) * n + clamp(j, 0, n - 1)];
  for (let ci = 0; ci < per; ci++) for (let cj = 0; cj < per; cj++) {
    const x0 = cj * C * cell - size / 2, z0 = ci * C * cell - size / 2;
    if (hole && x0 >= -hole / 2 && x0 < hole / 2 && z0 >= -hole / 2 && z0 < hole / 2) continue;
    const pos = [], nor = [], put = (i, j, drop) => {
      const a = ci * C + i, b = cj * C + j, nx = at(a, b - 1) - at(a, b + 1), nz = at(a - 1, b) - at(a + 1, b), l = 1 / Math.hypot(nx, 2 * cell, nz);
      pos.push(x0 + j * cell, at(a, b) - drop, z0 + i * cell); nor.push(nx * l * 32767, 2 * cell * l * 32767, nz * l * 32767);
    };
    for (let i = 0; i <= C; i++) for (let j = 0; j <= C; j++) put(i, j, 0);
    for (let t = 0; t <= C; t++) put(0, t, skirt); for (let t = 0; t <= C; t++) put(C, t, skirt); for (let t = 0; t <= C; t++) put(t, 0, skirt); for (let t = 0; t <= C; t++) put(t, C, skirt);
    const P = new THREE.Float32BufferAttribute(pos, 3), N = new THREE.BufferAttribute(new Int16Array(nor), 3, true);
    let bs, bb;
    const lods = INDEX.map((ix) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", P); g.setAttribute("normal", N); g.setIndex(ix); if (!bs) { g.computeBoundingSphere(); g.computeBoundingBox(); bs = g.boundingSphere; bb = g.boundingBox; } g.boundingSphere = bs; g.boundingBox = bb; return g; });
    const mesh = new THREE.Mesh(lods[2], mat); mesh.receiveShadow = true; mesh.castShadow = k === "core"; mesh.matrixAutoUpdate = false;
    scene.add(mesh); chunks.push({ mesh, lods, bb, cell });
  }
}
ring("core", terrainMaterial(tCore, 1024, true), 0, 4);
ring("mid", terrainMaterial(tMid, 3072, false), 1024, 16);
ring("far", terrainMaterial(tFar, 12288, false), 3072, 60);
function lod() {
  for (const c of chunks) {
    const p = camera.position, b = c.bb, dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z), d = Math.hypot(dx, dz, Math.max(p.y - b.max.y, 0) * 0.6) / c.cell;
    c.mesh.geometry = c.lods[d < 190 ? 0 : d < 420 ? 1 : d < 800 ? 2 : 3];
  }
}

// ---------- water ----------
const waveN = (() => {
  const n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let w = 0; w < 42; w++) { const kx = Math.round((rnd() - 0.5) * 26), kz = Math.round((rnd() - 0.5) * 26), a = 1 / (2 + Math.hypot(kx, kz)), ph = rnd() * 6.28; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) h[i * n + j] += a * Math.sin(6.2832 * (kx * j + kz * i) / n + ph); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const o = i * n + j, gx = h[i * n + (j + 1) % n] - h[o], gz = h[((i + 1) % n) * n + j] - h[o]; d.set([128 - gx * 300, 128 - gz * 300, 255, 255], o * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})();
const waterMat = new THREE.MeshStandardMaterial({ color: 0x0d3b40, roughness: 0.12, metalness: 0, normalMap: waveN, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1 });
for (const k of ["lake", "river"]) {
  const pos = [], uv = [], ix = [], y = W[k] + 0.06;
  for (const [x, z, w, d] of W.water[k]) { const o = pos.length / 3; for (const [a, b] of [[x, z], [x + w, z], [x + w, z + d], [x, z + d]]) { pos.push(a, y, b); uv.push(a / 26, b / 26); } ix.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, waterMat); m.receiveShadow = true; scene.add(m);
}

// ---------- built things ----------
const conTex = tCon.clone(); conTex.needsUpdate = true;
const concrete = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.95, 1.88, 2.05), map: conTex, roughness: 0.9, side: THREE.DoubleSide }), asphalt = new THREE.MeshStandardMaterial({ color: 0x8e8a84, map: tAsp, roughness: 0.95, side: THREE.DoubleSide }), steel = new THREE.MeshStandardMaterial({ color: 0x6e716f, roughness: 0.6, metalness: 0.5 });
const buckets = { concrete: [], asphalt: [], steel: [] };
/** Box-section strip along pts [[x,y,z]], offset sideways, with uv in meters / 5. */
function strip(pts, w, t, off = 0, up = 0) {
  const pos = [], uv = [], ix = []; let s = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l;
    if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
    const c = [[off - w / 2, up], [off + w / 2, up], [off + w / 2, up - t], [off - w / 2, up - t]];
    for (let e = 0; e < 4; e++) for (const v of [c[e], c[(e + 1) % 4]]) { pos.push(p[0] + nx * v[0], p[1] + v[1], p[2] + nz * v[0]); uv.push((v[0] + v[1]) / 5, s / 5); }
  });
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) for (let e = 0; e < 4; e++) { const a = i * 8 + e * 2, b = a + 8; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  for (const i of [0, n - 1]) { const o = i * 8; ix.push(o, o + 2, o + 4, o, o + 4, o + 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const keep = (g) => { for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; };
const cyl = (x, y0, y1, z, r0, r1, seg = 24) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg); g.translate(x, (y0 + y1) / 2, z); return g; };
const boxAt = (x, y0, y1, z, w, d, rot = 0) => { const g = new THREE.BoxGeometry(w, y1 - y0, d); g.rotateY(rot); g.translate(x, (y0 + y1) / 2, z); return g; };
for (const b of W.buildings) {
  const ring0 = b.p.map(([x, z]) => new THREE.Vector2(x, z)); if (THREE.ShapeUtils.area(ring0) < 0) ring0.reverse();
  const pos = [], uv = [], ix = []; let s = 0;
  ring0.forEach((a, i) => { const c = ring0[(i + 1) % ring0.length], l = a.distanceTo(c), o = pos.length / 3; for (const [v, y, u] of [[a, b.base, s], [c, b.base, s + l], [c, b.top, s + l], [a, b.top, s]]) { pos.push(v.x, y, v.y); uv.push(u / 5, y / 5); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); s += l; });
  const o = pos.length / 3; ring0.forEach((a) => { pos.push(a.x, b.top, a.y); uv.push(a.x / 5, a.y / 5); });
  for (const f of THREE.ShapeUtils.triangulateShape(ring0, [])) ix.push(o + f[0], o + f[2], o + f[1]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); buckets.concrete.push(g);
}
for (const t of W.intakes) {                                   // fluted towers with a cap; tops from lidar
  const r = t.r; buckets.concrete.push(cyl(t.x, 318, 373, t.z, r * 0.78, r * 0.78, 32), cyl(t.x, 372.6, 373.8, t.z, r * 1.6, r * 1.6, 32), cyl(t.x, 373, 384, t.z, r * 0.72, r * 0.72, 24), cyl(t.x, 384, 386, t.z, r * 0.8, r * 0.8, 24), cyl(t.x, 386, t.top, t.z, r * 0.7, 0.4, 24));
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; buckets.concrete.push(boxAt(t.x + Math.cos(a) * r * 0.86, 318, 372, t.z + Math.sin(a) * r * 0.86, 2.4, 0.9, -a)); }
}
for (const d of W.decks) {
  const pts = d.p.map((p, i) => [p[0], d.y[i], p[1]]);
  if (d.kind === "bridge") {
    buckets.asphalt.push(strip(pts, d.w - 1.4, 0.1, 0, 0.02)); buckets.concrete.push(strip(pts, d.w, 1.2, 0, -0.06));
    for (const o of [-7.6, 7.6]) buckets.concrete.push(strip(pts, 6, 3, o, -1.2));
    buckets.concrete.push(strip(pts, 3.4, 0.2, -d.w / 2 + 2.1, 0.1), strip(pts, 0.35, 1.35, -d.w / 2 + 4, 1.25), strip(pts, 0.3, 0.5, -d.w / 2 + 0.18, 0.4), strip(pts, 0.4, 1.1, d.w / 2 - 0.2, 1), strip(pts, 0.6, 1, 2, 0.9));
    for (const h of [0.65, 0.9, 1.2]) buckets.steel.push(strip(pts, 0.05, 0.05, -d.w / 2 + 0.18, h));
    for (let s = 2; s < BR.len; s += 3) { const [x, z] = brP(s, -d.w / 2 + 0.18); buckets.steel.push(boxAt(x, brY(s), brY(s) + 1.2, z, 0.06, 0.06)); }
  } else {
    buckets[d.kind === "road" ? "asphalt" : "concrete"].push(strip(pts, d.w, 1.2, 0, 0.02));
    for (const o of [-1, 1]) buckets.concrete.push(strip(pts, 0.3, 1.3, o * (d.w / 2 - 0.15), 1.05));
  }
}
{ // arch ribs, columns
  const rib = []; for (let s = 189; s <= 513; s += 6) { const [x, z] = brP(s); rib.push([x, brArch(s) + 2, z]); }
  for (const o of [-8.5, 8.5]) buckets.concrete.push(strip(rib, 6, 4.3, o));
  const rot = -Math.atan2(BR.u[1], BR.u[0]);
  for (let s = 24; s < BR.len - 8; s += 36.4) {
    const on = s > 189 && s < 513; if (on && brY(s) - 4.2 - brArch(s) < 5) { const [x, z] = brP(s); buckets.concrete.push(boxAt(x, brArch(s) - 1, brArch(s) + 1, z, 2.4, 17, rot)); continue; }
    for (const o of [-8.5, 8.5]) { const [x, z] = brP(s, o), y0 = on ? brArch(s) : dem(x, z) - 4; buckets.concrete.push(boxAt(x, y0, brY(s) - 4, z, 2.6, 4, rot)); }
    const [x, z] = brP(s); buckets.concrete.push(boxAt(x, brY(s) - 6.4, brY(s) - 4, z, 3, 24, rot));
  }
}
const CREST = 373.7;
for (const r of W.rail) {                                      // crest parapets, outside the mapped sidewalks
  const c = [78, -100];
  const pts = r.map(([x, z]) => [x, CREST, z]), out = r[0][0] > 240 || r[0][0] < 140 ? 1 : -1;
  const side = (() => { const [x, z] = r[1], dx = r[2][0] - r[0][0], dz = r[2][1] - r[0][1]; return Math.sign((-dz) * (x - c[0]) + dx * (z - c[1])) * out; })();
  buckets.concrete.push(strip(pts, 0.5, 2, side * 1.6, 0.95));
  let acc = 0; for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); if (acc > 26) { acc = 0; const [x, y, z] = pts[i]; buckets.steel.push(cyl(x, y, y + 5.2, z, 0.11, 0.07, 8), cyl(x, y + 5.2, y + 5.8, z, 0.28, 0.2, 10)); } }
}
const tower = (() => { const g = [], H = 24, leg = (a, b, r = 0.09) => { const d = b.clone().sub(a), c = new THREE.CylinderGeometry(r, r, d.length(), 4); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const m = a.clone().add(b).multiplyScalar(0.5); c.translate(m.x, m.y, m.z); g.push(c); };
  const c = (y, i) => { const w = lerp(2.6, 0.5, y / H); return V([w, -w, -w, w][i % 4], y, [w, w, -w, -w][i % 4]); };
  for (let i = 0; i < 4; i++) { leg(c(0, i), c(H, i), 0.13); for (let y = 0; y < H; y += 4) { leg(c(y, i), c(y + 4, i + 1), 0.06); leg(c(y, i + 1), c(y + 4, i), 0.06); } }
  for (const y of [17, 20.5]) { leg(V(-5, y, 0), V(5, y, 0), 0.14); leg(V(-5, y, 0), V(0, y + 2, 0), 0.07); leg(V(5, y, 0), V(0, y + 2, 0), 0.07); } return mergeGeometries(g); })();
const dirOf = new Map(); for (const l of W.lines) l.forEach((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)]; dirOf.set(p.join(), Math.atan2(b[0] - a[0], b[1] - a[1])); });
const tw = new THREE.InstancedMesh(tower, steel, W.towers.length); W.towers.forEach(([x, z, y], i) => tw.setMatrixAt(i, new THREE.Matrix4().makeRotationY(dirOf.get([x, z].join()) ?? 0).setPosition(x, y - 0.5, z))); tw.castShadow = true; scene.add(tw);
{ const p = []; for (const l of W.lines) for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (L > 900) continue; const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, ya = dem(...a) + 18, yb = dem(...b) + 18; for (const o of [-4.8, 0, 4.8]) for (let k = 0; k < 14; k++) for (const t of [k / 14, (k + 1) / 14]) p.push(lerp(a[0], b[0], t) + nx * o, lerp(ya, yb, t) - L * 0.12 * t * (1 - t), lerp(a[1], b[1], t) + nz * o); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x3c3a38, transparent: true, opacity: 0.28 }))); }
for (const [k, mat] of [["concrete", concrete], ["asphalt", asphalt], ["steel", steel]]) { const m = new THREE.Mesh(mergeGeometries(buckets[k].map(keep)), mat); m.castShadow = m.receiveShadow = true; scene.add(m); }

// ---------- rocks and shrubs around the player ----------
const shrubG = (() => { const p = []; let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = r() * 6.283, t = 0.2 + r() * 1.15, l = 0.5 + r() * 0.5, ex = Math.cos(a) * Math.sin(t) * l, ez = Math.sin(a) * Math.sin(t) * l, ey = Math.cos(t) * l; p.push(-0.02, 0, 0, 0.03, 0, 0.02, ex, ey, ez, ex * 0.5, ey * 0.5, ez * 0.5, ex + 0.1 * r(), ey + 0.12, ez + 0.1 * r(), ex * 1.1, ey * 0.9, ez * 1.1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g; })();
const rockG = (() => { const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.8 + 0.35 * Math.abs(Math.sin(x * 9 + y * 13 + z * 7)); p.setXYZ(i, x * k * 1.2, y * k * 0.7, z * k); } g.computeVertexNormals(); return g; })();
const rockMat = new THREE.MeshStandardMaterial({ color: 0x9b7a5f, map: tCliff, roughness: 1, flatShading: true });
const NS = 900, shrubs = new THREE.InstancedMesh(shrubG, new THREE.MeshStandardMaterial({ color: 0x7c7850, roughness: 1, side: THREE.DoubleSide }), NS), rocks = new THREE.InstancedMesh(rockG, rockMat, NS);
for (const m of [shrubs, rocks]) { m.frustumCulled = false; m.receiveShadow = true; scene.add(m); } rocks.castShadow = true;
const hash = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
let sx = 1e9, sz = 1e9;
function scatter(x, z) {
  if (Math.hypot(x - sx, z - sz) < 14) return; sx = x; sz = z;
  let a = 0, b = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), st = 3.4, R = 66;
  for (let i = Math.floor((z - R) / st); i <= (z + R) / st; i++) for (let j = Math.floor((x - R) / st); j <= (x + R) / st; j++) {
    const h = hash(i, j, 1); if (h > 0.42) continue;
    const px = (j + hash(i, j, 2)) * st, pz = (i + hash(i, j, 3)) * st; if (Math.abs(px) > 508 || Math.abs(pz) > 508 || Math.hypot(px - x, pz - z) > R) continue;
    const y = dem(px, pz); if (y < 334 && !(y > 206 && px < 0 && false)) continue;
    const o = (Math.floor(pz + 512) * 1024 + Math.floor(px + 512)) * 4; if (maskPx[o] + maskPx[o + 1] + maskPx[o + 2] > 12) continue;
    const sl = Math.hypot(dem(px + 1, pz) - dem(px - 1, pz), dem(px, pz + 1) - dem(px, pz - 1)) / 2; if (sl > 0.9 || W.buildings.some((bb) => inPoly(px, pz, bb.p))) continue;
    if (h < 0.17 && sl < 0.6 && a < NS) { const s = 0.5 + hash(i, j, 4) * 0.7; shrubs.setMatrixAt(a++, M.compose(V(px, y, pz), Q.setFromEuler(E.set(0, h * 40, 0)), V(s, s * 0.85, s))); }
    else if (h > 0.24 && b < NS) { const s = 0.15 + hash(i, j, 5) ** 3 * 1.1; rocks.setMatrixAt(b++, M.compose(V(px, y + s * 0.1, pz), Q.setFromEuler(E.set(h * 9, h * 50, h * 7)), V(s, s, s))); }
  }
  shrubs.count = a; rocks.count = b; shrubs.instanceMatrix.needsUpdate = rocks.instanceMatrix.needsUpdate = true;
}

// ---------- generators (Fangorn records) ----------
const gens = []; const gGroup = new THREE.Group(); scene.add(gGroup);
const WING = [[[-66, -20], [58, -128]], [[126, -62], [22, 62]]];  // roof axes of the mapped powerhouses; EIA gives one point for the whole plant
function label(text, on) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d");
  g.font = "600 46px system-ui,sans-serif"; g.textAlign = "center"; g.fillStyle = on ? "#1d1813e6" : "#1d181399"; g.beginPath(); g.roundRect(8, 8, 240, 112, 14); g.fill();
  g.fillStyle = on ? "#ffb454" : "#8d8478"; g.fillText(text[0], 128, 56); g.font = "400 34px system-ui,sans-serif"; g.fillStyle = on ? "#f3ece1" : "#8d8478"; g.fillText(text[1], 128, 102);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildGens(plants) {
  gGroup.clear(); gens.length = 0; $("list").replaceChildren();
  plants.forEach((p, w) => p.generators.forEach(([id, online, mw], i) => {
    const t = (i + 0.6) / (p.generators.length + 0.2), [a, b] = WING[w], x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), y = Math.max(ground(x, z), 226);
    const on = label([id, mw + " MW"], true), off = label([id, online.slice(0, 4)], false);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: on, fog: false, toneMapped: false })); s.scale.set(11, 5.5, 1); s.position.set(x, y + 17, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 15, 6), new THREE.MeshBasicMaterial({ color: 0xffb454, toneMapped: false })); pole.position.set(x, y + 7, z);
    gGroup.add(s, pole); const chip = document.createElement("i"); chip.textContent = id; chip.title = `${p.name} ${id}: ${mw} MW, online ${online}`; $("list").append(chip);
    gens.push({ id, year: +online.slice(0, 4), mw, s, pole, on, off, chip });
  }));
  setYear();
}
function setYear() {
  const y = +$("year").value; let mw = 0, n = 0;
  for (const g of gens) { const on = g.year <= y; if (on) { mw += g.mw; n++; } g.s.material.map = on ? g.on : g.off; g.pole.visible = on; g.chip.className = on ? "on" : ""; }
  $("mw").textContent = mw.toLocaleString("en-US", { maximumFractionDigits: 1 }) + " MW"; $("yr").textContent = `${n} of ${gens.length} of today's units online by ${y}`;
}
$("year").oninput = setYear;
const src = (live) => { $("src").innerHTML = `EIA-860M, ${PLANTS.as_of}, from Fangorn <code>${PLANTS.repo}</code>: ${PLANTS.plants.map((p) => p.id).join(", ")}${live ? " (read live)" : " (baked copy)"}. Positions along each wing are illustrative. <a href="${IPFS}${PLANTS.plants[0].cid}" target="_blank" rel="noopener">Record</a>`; };
buildGens(PLANTS.plants); src(false);
async function mcp(url, name, args, init) {
  let sid; const rpc = async (method, params, id) => {
    const r = await fetch(url, { method: "POST", signal: AbortSignal.timeout(20000), headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(sid ? { "mcp-session-id": sid } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) });
    sid = r.headers.get("mcp-session-id") || sid; let t = await r.text(); for (const l of t.split("\n")) if (l.startsWith("data:")) t = l.slice(5); return JSON.parse(t);
  };
  if (init) await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "hoover-dam", version: "1" } }, 1);
  const r = await rpc("tools/call", { name, arguments: args }, 2); if (r.error || r.result.isError) throw new Error(JSON.stringify(r.error || r.result)); return JSON.parse(r.result.content[0].text);
}
// search, not get: get reads the chain live and takes about 40 s
mcp(FEDERAL, "search", { query: "Hoover Dam", mode: "lexical", type: "power-plant", k: 4 }).then((hits) => {
  const ps = PLANTS.plants.map((p) => { const h = hits.find((x) => x.id === p.id && x.repo === PLANTS.repo && x.publisher === PLANTS.publisher); if (!h) throw new Error(p.id + " not found"); return { ...p, cid: h.cid, as_of: h.payload.as_of, generators: h.payload.generators.map((x) => [x.id, x.online, x.nameplate_mw]) }; });
  PLANTS.plants = ps; PLANTS.as_of = ps[0].as_of; buildGens(ps); src(true);
}).catch((e) => console.warn("live records:", e.message));

// ---------- weather ----------
const wx = { cloud: 0, rain: 0, haze: 0, wind: 8 };
const rainN = 1400, rainP = new Float32Array(rainN * 6); for (let i = 0; i < rainN; i++) { const x = (Math.random() - 0.5) * 50, y = Math.random() * 26, z = (Math.random() - 0.5) * 50; rainP.set([x, y, z, x + 0.05, y + 0.7, z], i * 6); }
const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(rainP, 3)), new THREE.LineBasicMaterial({ color: 0xc4d2dc, transparent: true, opacity: 0.35 })); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
let envRT; const pm = new THREE.PMREMGenerator(renderer);
function applyWeather() {
  const c = wx.cloud; sun.intensity = lerp(4.2, 0.7, c); hemi.intensity = lerp(1.0, 1.9, c); sun.castShadow = c < 0.85;
  sky.material.uniforms.turbidity.value = lerp(2.2, 14, c); sky.material.uniforms.rayleigh.value = lerp(1.1, 0.35, c);
  scene.fog.color.set(0xbccad4).lerp(new THREE.Color(0xa5abaf), c); scene.fog.density = 0.00006 + wx.haze * 0.004 + wx.rain * 0.0006; rain.visible = wx.rain > 0;
  const es = new THREE.Scene(), s2 = sky.clone(); es.add(s2); envRT?.dispose(); envRT = pm.fromScene(es, 0, 0.1, 40000); scene.environment = envRT.texture; scene.environmentIntensity = 0.22;
}
applyWeather();
mcp(WEATHER, "weather_forecast", { location: "36.016,-114.738" }, true).then(({ now }) => {
  const s = now.condition || ""; wx.cloud = clamp((now.cloudCover ?? 0) / 100, 0, 1); wx.rain = /rain|shower|drizzle|thunder/.test(s) || now.precipitationNextHour > 0.1 ? 1 : 0; wx.haze = /fog|mist/.test(s) ? 1 : 0; wx.wind = now.wind ?? 8; applyWeather();
  $("wx").textContent = `${Math.round(now.temperature * 1.8 + 32)}°F, ${s}`; $("wx").title = "Faceabot Weather, found through Fangorn's MCP server directory";
}).catch((e) => { $("wx").textContent = "unavailable (clear sky shown)"; console.warn("weather:", e.message); });

// ---------- walking ----------
const { js } = await (await fetch(IPFS + CONTROLLER)).json();
const { attach } = await import("data:text/javascript;charset=utf-8," + encodeURIComponent(js));
const me = new THREE.Object3D(); scene.add(me); let yaw = 0, pitch = 0, eye = 0;
const last = V(0, 0, 0); let turnedBack = 0;
/** Can a person get from (ax, az) to (bx, bz)? Looks most of a step ahead, so it stops before an edge rather than over it. */
function canGo(ax, az, bx, bz, y) {
  const l = Math.hypot(bx - ax, bz - az); if (!l) return true; if (Math.abs(bx) > 500 || Math.abs(bz) > 500) return false;
  const ux = (bx - ax) / l, uz = (bz - az) / l, g0 = ground(ax, az, y), k = 0.7, g1 = ground(ax + ux * (l + k), az + uz * (l + k), y);
  const was = solid(ax, az, y); if (!was && solid(bx + ux * 0.4, bz + uz * 0.4, y)) return false;
  if (g1 < W.river + 0.4 && g1 <= g0) return false; if (g1 < W.lake + 0.2 && g0 >= W.lake + 0.2 && dem(bx + ux * 2, bz + uz * 2) < W.lake - 1 && g1 > W.lake - 7.5) return false;
  for (const f of [0, k / 2, k]) { const d = ground(ax + ux * (l + f), az + uz * (l + f), y) - g0, run = l + f; if (d > run * 1.15 + 0.2 || d < -(run * 0.75 + 0.2)) return false; }
  return true;
}
const bounds = (p) => {
  if (p.x === last.x && p.z === last.z) return;
  if (!canGo(last.x, last.z, p.x, p.z, last.y + 0.5)) {
    if (canGo(last.x, last.z, p.x, last.z, last.y + 0.5)) p.z = last.z; else if (canGo(last.x, last.z, last.x, p.z, last.y + 0.5)) p.x = last.x; else { p.x = last.x; p.z = last.z; } turnedBack++;
  }
  last.copy(p);
};
const ctl = attach(me, { ground: (x, z) => ground(x, z, me.position.y + 0.3), camera, speed: 3.4, runSpeed: 10, jump: 4.6, gravity: 12, maxSlope: Infinity, bounds });
const crest = (() => { const r = W.rail[0], i = 13, c = [78, -100], l = Math.hypot(r[i][0] - c[0], r[i][1] - c[1]); return [r[i][0] + (r[i][0] - c[0]) / l * 0.6, r[i][1] + (r[i][1] - c[1]) / l * 0.6]; })();   // on the downstream sidewalk
const PLACES = [["Crest of the dam", ...crest, 130, -10], ["Memorial bridge", ...brP(351, -12.2), -37, -10], ["Arizona side", 252, -24, 60, -8], ["Visitor center", -60, -196, 165, -8], ["Intake towers", 171, -299, 208, -2], ["Powerhouse roof", -5, -56, -52, 16]];
/** yaw in degrees: 0 looks north, positive turns left (west). */
function go(x, z, yawDeg, pitchDeg = 0, y) { me.position.set(x, ground(x, z, y ?? 1e9), z); last.copy(me.position); eye = me.position.y; ctl.velocity.set(0, 0, 0); yaw = yawDeg * Math.PI / 180; pitch = pitchDeg * Math.PI / 180; sx = 1e9; }
PLACES.forEach(([n, ...a], i) => { const b = document.createElement("button"); b.innerHTML = `<kbd>${i + 1}</kbd>${n}`; b.onclick = () => { go(...a); b.blur(); }; $("go").append(b); });
addEventListener("keydown", (e) => { if (e.target.tagName === "INPUT") return; const i = +e.key - 1; if (PLACES[i]) go(...PLACES[i].slice(1)); if (e.code === "KeyG") gGroup.visible = !gGroup.visible; });
let drag = null; const cv = $("c");
cv.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; document.activeElement?.blur(); });
cv.addEventListener("pointermove", (e) => { if (!drag) return; yaw -= (e.clientX - drag[0]) * 0.0032; pitch = clamp(pitch - (e.clientY - drag[1]) * 0.0032, -1.5, 1.5); drag = [e.clientX, e.clientY]; });
for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, () => { drag = null; cv.style.cursor = "grab"; });
go(...PLACES[0].slice(1));
if (q.get("at")) go(...q.get("at").split(",").map(Number));

const G = 1.329 * Math.PI / 180;                                // grid north to true north here
const latlon = (x, z) => { const e = x * Math.cos(G) - z * Math.sin(G), n = -z * Math.cos(G) - x * Math.sin(G); return [36.0145 + n / 110954, -114.7395 + e / 90160]; };
let hudT = 0;
function frame(dt) {
  ctl.update(dt); eye = Math.abs(me.position.y - eye) > 3 ? me.position.y : lerp(eye, me.position.y, 1 - Math.exp(-dt * 14));
  camera.position.set(me.position.x, eye + 1.7, me.position.z); camera.rotation.set(pitch, yaw, 0);
  if (q.get("cam")) { const [x, y, z, a, b] = q.get("cam").split(",").map(Number); camera.position.set(x, y, z); camera.rotation.set(b * Math.PI / 180, a * Math.PI / 180, 0); }
  sky.position.copy(camera.position); lod(); scatter(me.position.x, me.position.z);
  const f = V(0, 0, -50).applyAxisAngle(V(0, 1, 0), yaw); sun.target.position.copy(me.position).add(f); sun.position.copy(sun.target.position).addScaledVector(SUN, 450);
  waveN.offset.x += dt * 0.004 * (1 + wx.wind / 8); waveN.offset.y += dt * 0.0025 * (1 + wx.wind / 8);
  if (rain.visible) { rain.position.set(camera.position.x, camera.position.y - 10 - (performance.now() * 0.02) % 8, camera.position.z); }
  if ((hudT -= dt) < 0) { hudT = 0.2; const [la, lo] = latlon(me.position.x, me.position.z), m = me.position.y; $("el").textContent = `${Math.round(m * 3.28084).toLocaleString("en-US")} ft (${Math.round(m)} m)`; $("ll").textContent = `${la.toFixed(4)}, ${lo.toFixed(4)}`; }
  renderer.render(scene, camera);
}
function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); } addEventListener("resize", size); size();
const clock = new THREE.Clock(); let frames = 0;
window.hoover = { me, ctl, go, ground, dem, canGo, solid, renderer, camera, W, latlon, get frames() { return frames; }, get turnedBack() { return turnedBack; }, frame, look: (a, b) => { yaw = a * Math.PI / 180; pitch = b * Math.PI / 180; }, sim(keys, seconds, yawDeg) { yaw = yawDeg * Math.PI / 180; camera.rotation.set(0, yaw, 0); camera.updateMatrixWorld(); for (const k of keys) ctl.keys.add(k); for (let t = 0; t < seconds; t += 1 / 60) ctl.update(1 / 60); ctl.keys.clear(); return me.position.toArray(); } };
frame(0.016); $("load").style.opacity = 0; setTimeout(() => $("load").remove(), 600);
if (!q.has("still")) renderer.setAnimationLoop(() => { frames++; frame(Math.min(clock.getDelta(), 0.05)); });
