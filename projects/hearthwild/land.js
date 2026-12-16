// SPDX-License-Identifier: CC0-1.0
// Hearthwild land: midday sky and sun, terrain with dirt lanes, ~200k grass blades in the wind, ponds.
import * as THREE from 'three';
import { SIZE, HALF, RES, STEP, HRES, HSTEP, BRES, BSTEP, ringStones } from './world.js';
import { groundTexture, dirtTexture, waterNormal, stoneTexture } from './tex.js';
import { woodpileAt } from './hamlet.js';

export const WIND = new THREE.Vector2(1, 0.35).normalize();
export const shared = { time: { value: 0 }, cam: { value: new THREE.Vector3() }, day: { value: 1 } };

/** Where the sun is at a time of day (hours, 0–24): rises in the east at 6, highest at noon, sets at 18. */
export function sunAt(hours, out = new THREE.Vector3()) {
  const a = ((hours - 6) / 24) * Math.PI * 2; // 0 at dawn, π/2 at noon
  return out.set(Math.cos(a) * 0.75, Math.sin(a) * 0.88, -0.45 + Math.sin(a) * 0.1).normalize();
}
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0 at night, 1 by mid-morning. */
export const daylight = (sunY) => smooth01(-0.1, 0.18, sunY);

/** Sun and moon, a sky that turns through the day (dusk glow, stars), environment light, clouds and haze. */
export function makeSky(renderer, scene) {
  const sunDir = sunAt(12), u = { uSun: { value: sunDir }, uDay: { value: 1 }, uDusk: { value: 0 } };
  const skyMat = (disc) => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...u, uDisc: { value: disc } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }',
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
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), skyMat(1)); sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); let envTarget = null;
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat(0)));
  const bakeEnv = () => { const old = envTarget; envTarget = pmrem.fromScene(envScene, 0, 1, 500); scene.environment = envTarget.texture; old?.dispose(); };
  bakeEnv(); scene.environmentIntensity = 0.7;

  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x5a6a34, 0.35); scene.add(hemi);
  scene.fog = new THREE.Fog(0xcbd9e6, 80, 380);
  const fogDay = new THREE.Color(0xcbd9e6), fogNight = new THREE.Color(0x0a0e16), fogDusk = new THREE.Color(0xd08a60);

  const cloudDay = { value: 1 };
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { uTime: shared.time, uDay: cloudDay, uDusk: u.uDusk },
    vertexShader: 'varying vec2 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xz; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; uniform float uTime, uDay, uDusk;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
      void main(){ vec2 p = vP/900. + vec2(uTime*.004, uTime*.0015); float c = smoothstep(.6,.82,fbm(p)); float edge = length(vP)/2500.;
        c *= 1.-smoothstep(.45,1.,edge); vec3 col = mix(vec3(.78,.8,.84), vec3(1.), smoothstep(.0,.6,fbm(p*2.+3.)));
        col = mix(col * vec3(.05, .06, .09), col, uDay); col = mix(col, col * vec3(1., .62, .45), uDusk * .8);
        gl_FragColor = vec4(col, c*.7); }`,
  }));
  clouds.rotation.x = Math.PI / 2; clouds.position.y = 420; clouds.renderOrder = -1; scene.add(clouds);

  const snap = 90 / 2048, lightDir = sunDir.clone(), warm = new THREE.Color(0xffb070), white = new THREE.Color(0xfff1dc), moon = new THREE.Color(0x9fb4d8);
  let bakeT = 0, lastHours = -1;
  return {
    sun, sunDir,
    /** Set the time of day in hours. Returns { day, dusk, night } in 0..1. */
    setTime(hours, dt = 0) {
      sunAt(hours, sunDir);
      const day = daylight(sunDir.y), dusk = Math.exp(-(((sunDir.y - 0.02) / 0.13) ** 2)), moonUp = sunDir.y < -0.05;
      u.uDay.value = day; u.uDusk.value = dusk; cloudDay.value = day;
      lightDir.copy(moonUp ? sunDir.clone().negate() : sunDir);
      sun.intensity = moonUp ? 0.6 * smooth01(0.05, 0.3, -sunDir.y) : 3.2 * smooth01(-0.02, 0.2, sunDir.y);
      sun.color.copy(moonUp ? moon : white).lerp(warm, moonUp ? 0 : dusk * 0.8);
      hemi.intensity = 0.13 + 0.22 * day + 0.25 * dusk; scene.environmentIntensity = 0.14 + 0.56 * day + 0.2 * dusk; shared.day.value = Math.max(day, dusk * 0.6);
      scene.fog.color.copy(fogNight).lerp(fogDay, day).lerp(fogDusk, dusk * 0.45);
      scene.fog.far = 140 + 240 * day; scene.fog.near = 20 + 60 * day;
      renderer.toneMappingExposure = 0.62 + (1 - day) * 0.5;
      if ((bakeT -= dt) <= 0 || Math.abs(hours - lastHours) > 0.5) { bakeT = 6; lastHours = hours; bakeEnv(); }
      return { day, dusk, night: 1 - day };
    },
    follow(p) { // keep the shadow box on the player, snapped to texels so edges don't crawl
      const x = Math.round(p.x / snap) * snap, z = Math.round(p.z / snap) * snap;
      sun.target.position.set(x, p.y, z); sun.position.set(x + lightDir.x * 120, p.y + lightDir.y * 120, z + lightDir.z * 120);
      clouds.position.x = p.x; clouds.position.z = p.z; sky.position.copy(p);
    },
  };
}

/** RGBA8 field over the world: R path distance ×10, G grass density, B wetness, A dry patches. */
export function maskField(world) {
  const { dist, ponds, camp, herbs, rocks, trees, rings, seed } = world, data = new Uint8Array(RES * RES * 4), dens = new Float32Array(RES * RES).fill(1);
  const stamp = (x, z, r, fn) => {
    const i0 = Math.max(0, Math.floor((x - r + HALF) / STEP)), i1 = Math.min(RES - 1, Math.ceil((x + r + HALF) / STEP));
    const j0 = Math.max(0, Math.floor((z - r + HALF) / STEP)), j1 = Math.min(RES - 1, Math.ceil((z + r + HALF) / STEP));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(-HALF + (i + 0.5) * STEP - x, -HALF + (j + 0.5) * STEP - z); if (d < r) fn(j * RES + i, d / r); }
  };
  const wet = new Float32Array(RES * RES);
  for (const p of ponds) { stamp(p.x, p.z, p.r * 1.6, (o, t) => { wet[o] = Math.max(wet[o], 1 - t); }); stamp(p.x, p.z, p.r * 1.02, (o) => { dens[o] = 0; }); }
  stamp(camp.fire.x, camp.fire.z, 2.6, (o, t) => { dens[o] *= t * t; });
  stamp(camp.roll.x, camp.roll.z, 1.6, (o, t) => { dens[o] *= 0.15 + 0.85 * t * t; });
  for (const h of herbs) if (['clover', 'mushroom', 'keys'].includes(h.kind)) stamp(h.x, h.z, 0.7, (o, t) => { dens[o] *= 0.1 + 0.9 * t; });
  for (const r of rocks) stamp(r.x, r.z, r.s * 0.95, (o) => { dens[o] = 0; });
  for (const t of trees) { if (t.species !== 'shrub') stamp(t.x, t.z, t.r + 0.3, (o) => { dens[o] = 0; }); stamp(t.x, t.z, 4 * t.scale, (o, k) => { dens[o] *= 0.55 + 0.45 * k; }); }
  if (world.hamlet) { const H = world.hamlet; stamp(H.x, H.z, 17, (o, t) => { dens[o] *= 0.35 + 0.65 * t * t; }); for (const c of H.cottages) stamp(c.x, c.z, 3.6, (o) => { dens[o] = 0; }); stamp(H.well.x, H.well.z, 1.4, (o) => { dens[o] = 0; }); stamp(H.stall.x, H.stall.z, 1.8, (o) => { dens[o] = 0; }); const wp = woodpileAt(H); stamp(wp.x, wp.z, 2.4, (o, t) => { dens[o] *= t * t; }); }
  for (const g of rings) for (const s of ringStones(g)) stamp(s.x, s.z, s.fallen ? 1.8 : 0.9, (o) => { dens[o] = 0; });
  for (let o = 0; o < RES * RES; o++) {
    const i = o % RES, j = (o / RES) | 0, x = -HALF + (i + 0.5) * STEP, z = -HALF + (j + 0.5) * STEP;
    const dry = 0.5 + 0.5 * Math.sin(x * 0.043 + Math.sin(z * 0.031 + seed) * 2.5) * Math.sin(z * 0.037 + Math.cos(x * 0.022) * 2);
    const bi = Math.min(BRES - 1, Math.floor((x + HALF) / BSTEP)) + Math.min(BRES - 1, Math.floor((z + HALF) / BSTEP)) * BRES, bw = world.biomeWeights;
    const grassy = bw ? bw[bi * 5] * 1 + bw[bi * 5 + 1] * 0.7 + bw[bi * 5 + 2] * 0.35 + bw[bi * 5 + 3] * 0.8 + bw[bi * 5 + 4] * 0.95 : 1;
    data[o * 4] = Math.min(255, dist[o] * 10); data[o * 4 + 1] = dens[o] * grassy * 255; data[o * 4 + 2] = wet[o] * 255; data[o * 4 + 3] = dry * 255;
  }
  const t = new THREE.DataTexture(data, RES, RES, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function heightTexture(world) {
  const n = HRES + 1, half = new Uint16Array(n * n);
  for (let k = 0; k < n * n; k++) half[k] = THREE.DataUtils.toHalfFloat(world.heights[k]);
  const t = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/** The ground mesh. Splat: meadow floor, dirt along the lanes with a ragged edge, mud by ponds. */
export function makeTerrain(world, mask, look = lookField(world)) {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, HRES, HRES); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position; for (let k = 0; k < pos.count; k++) pos.setY(k, world.heights[k]);
  g.computeVertexNormals();
  const ground = groundTexture(), dirt = dirtTexture(), rock = stoneTexture();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMask: { value: mask }, uLook: { value: look }, uGround: { value: ground }, uDirt: { value: dirt }, uRock: { value: rock }, uHalf: { value: HALF }, uSize: { value: SIZE } });
    s.vertexShader = 'varying vec3 vW; varying vec3 vWN;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vW = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = 'varying vec3 vW; varying vec3 vWN; uniform sampler2D uMask, uLook, uGround, uDirt, uRock; uniform float uHalf, uSize;\n' + s.fragmentShader.replace('#include <map_fragment>', `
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
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; return mesh;
}

/** One draw call of grass that wraps around the camera. Height, lanes and density come from the textures. */
export function makeGrass(heightTex, mask, { radius = 34, count = 190000, look } = {}) {
  const base = new THREE.BufferGeometry(), seg = 4, P = [], I = [];
  for (let s = 0; s < seg; s++) { const t = s / seg; P.push(-0.5, t, 0, 0.5, t, 0); }
  P.push(0, 1, 0);
  for (let s = 0; s < seg - 1; s++) { const a = s * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  I.push((seg - 1) * 2, (seg - 1) * 2 + 1, seg * 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); geo.setIndex(I);
  const off = new Float32Array(count * 2); for (let i = 0; i < count * 2; i++) off[i] = Math.random() * radius * 2;
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2)); geo.instanceCount = count;
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.time, uCam: shared.cam, uHeight: { value: heightTex }, uMask: { value: mask }, uLook: { value: look }, uR: { value: radius }, uHalf: { value: HALF }, uSize: { value: SIZE }, uWind: { value: WIND } });
    s.vertexShader = `uniform float uTime, uR, uHalf, uSize; uniform vec3 uCam; uniform vec2 uWind; uniform sampler2D uHeight, uMask, uLook; attribute vec2 aOff; varying vec3 vGrass; varying float vT;
      float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n` + s.vertexShader
      .replace('#include <beginnormal_vertex>', `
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
        vGrass = col; vT = t;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = bladePos;');
    s.fragmentShader = 'varying vec3 vGrass; varying float vT;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vGrass * mix(.3, 1.0, vT);');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
}

export function makePonds(world) {
  const normal = waterNormal(), group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x24403a, roughness: 0.04, metalness: 0.1, normalMap: normal, normalScale: new THREE.Vector2(0.25, 0.25), transparent: true, opacity: 0.9 });
  normal.repeat.set(3, 3);
  for (const p of world.ponds) { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r * 1.25, 48), mat); m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.level, p.z); group.add(m); }
  return { group, update(t) { normal.offset.set(t * 0.01, t * 0.006); } };
}

/** Part contract: attach(scene, { world, renderer, grass }) → { update(dt, camera), dispose() }. Sky, sun, terrain, grass, ponds. */
export function attach(scene, { world, renderer, grass = {} } = {}) {
  const before = new Set(scene.children), sky = makeSky(renderer, scene), mask = maskField(world), heightTex = heightTexture(world), ponds = makePonds(world);
  const look = lookField(world); scene.add(makeTerrain(world, mask, look), makeGrass(heightTex, mask, { ...grass, look }), ponds.group);
  return {
    update(dt, camera) { shared.time.value += dt; shared.cam.value.copy(camera.position); sky.follow(camera.position); ponds.update(shared.time.value); },
    dispose() { for (const o of [...scene.children]) if (!before.has(o)) scene.remove(o); },
  };
}

/** Trample grass in a circle (a new fire, a tent): writes the mask's density channel and re-uploads it. */
export function clearGrass(mask, x, z, r) {
  const d = mask.image.data, i0 = Math.max(0, Math.floor((x - r + HALF) / STEP)), i1 = Math.min(RES - 1, Math.ceil((x + r + HALF) / STEP));
  const j0 = Math.max(0, Math.floor((z - r + HALF) / STEP)), j1 = Math.min(RES - 1, Math.ceil((z + r + HALF) / STEP));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const t = Math.hypot(-HALF + (i + 0.5) * STEP - x, -HALF + (j + 0.5) * STEP - z) / r; if (t < 1) d[(j * RES + i) * 4 + 1] *= t * t; }
  mask.needsUpdate = true;
}

/** RGBA8 biome look over the world (2 m): R leaf litter and needles, G heather, B fen, A grass height (÷1.5). */
export function lookField(world) {
  const bw = world.biomeWeights, data = new Uint8Array(BRES * BRES * 4), H = [1, 0.6, 0.45, 0.5, 1.35];
  for (let o = 0; o < BRES * BRES; o++) {
    const w = (b) => bw[o * 5 + b];
    data[o * 4] = Math.min(255, (w(1) + w(2) * 0.85) * 255); data[o * 4 + 1] = w(3) * 255; data[o * 4 + 2] = w(4) * 255;
    let h = 0; for (let b = 0; b < 5; b++) h += w(b) * H[b]; data[o * 4 + 3] = Math.min(255, (h / 1.5) * 255);
  }
  const t = new THREE.DataTexture(data, BRES, BRES, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
