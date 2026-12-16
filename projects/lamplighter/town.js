// SPDX-License-Identifier: CC0-1.0
// The square, as LanternTown baked it: zalo's town GLB (MIT © Johnathon Selstad), lit in Cycles with every lantern
// burning, drawn unchanged except for one thing the game needs, the light going out. Each baked material is patched
// so a lamp that has run dry darkens its own patch of the bake, the night closes in away from living light, and the
// player's lantern adds warm light on top. Walking is zalo's own capsule walker (web/glbtown/bvhwalk.js, MIT, after
// three-mesh-bvh's character-movement example) on the town's triangles; floors and the dark's navigation query the same
// BVH; the lamps are found from the bake's own glow.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export const AREA = { x0: -46, x1: 30, z0: -30, z1: 44 }; // the square, its quays and the street to the Market Gate
export const MAX_LAMPS = 64;

/** draw: the level to look at (town_best on desktops); collide: the coarse level to walk on (town_lo), as zalo's walker
 *  notes recommend: the finest file is 8 M triangles, too many to collide with; the lowest is 0.5 M and the same town. */
export async function buildTown({ draw, collide }, walk, { onProgress = () => {}, anisotropy = 8 } = {}) {
  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco), got = [0, 0], all = [0, 0];
  const progress = (k) => (e) => { got[k] = e.loaded; all[k] = e.total || all[k]; if (all[0] && all[1]) onProgress((got[0] + got[1]) / (all[0] + all[1])); };
  const [gltf, coarse] = await Promise.all([loader.loadAsync(draw, progress(0)), collide === draw ? null : loader.loadAsync(collide, progress(1))]);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh && o.material.map) o.material.map.anisotropy = anisotropy; });

  // ---- the lamps: warm, saturated glow at lamp height, clustered
  const v = new THREE.Vector3(), c = new THREE.Color(), cells = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.color || o.material.userData?.kind === 'sky') return;
    const p = o.geometry.attributes.position, col = o.geometry.attributes.color;
    for (let i = 0; i < p.count; i++) {
      c.fromBufferAttribute(col, i);
      if (!(c.r > 0.97 && c.g > 0.6)) continue;
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y < 1.8 || v.y > 5.2 || v.x < AREA.x0 || v.x > AREA.x1 || v.z < AREA.z0 || v.z > AREA.z1) continue;
      const k = Math.round(v.x / 3) + ',' + Math.round(v.z / 3), e = cells.get(k) ?? { n: 0, x: 0, y: 0, z: 0 };
      e.n++; e.x += v.x; e.y += v.y; e.z += v.z; cells.set(k, e);
    }
  });
  let lamps = [...cells.values()].filter((e) => e.n >= 30).map((e) => ({ x: e.x / e.n, y: e.y / e.n, z: e.z / e.n, n: e.n }));
  lamps.sort((a, b) => b.n - a.n);
  lamps = lamps.slice(0, MAX_LAMPS);

  // ---- the shader: baked light, minus dead lamps, darkening with the night, plus the player's lantern
  const uniforms = {
    uLamps: { value: Array.from({ length: MAX_LAMPS }, (_, i) => new THREE.Vector4(lamps[i]?.x ?? 0, lamps[i]?.y ?? -100, lamps[i]?.z ?? 0, lamps[i] ? 1 : 0)) },
    uNight: { value: 0 },
    uLantern: { value: new THREE.Vector4(0, -100, 0, 0) },
  };
  const header = `uniform vec4 uLamps[${MAX_LAMPS}]; uniform float uNight; uniform vec4 uLantern; varying vec3 vWorld;\n`;
  const shade = `
    float live = 0.0, dead = 0.0;
    for (int i = 0; i < ${MAX_LAMPS}; i++) {
      vec4 L = uLamps[i];
      float d = distance(vWorld, L.xyz);
      if (L.w > 0.5) live = max(live, smoothstep(9.0, 1.5, d));
      else if (L.w > -0.5 && L.y > -50.0) dead = max(dead, smoothstep(6.5, 0.4, d));
    }
    vec3 lit = outgoingLight * (1.0 - 0.72 * dead);
    lit *= mix(1.0, 0.4, uNight * (1.0 - live));
    float dl = distance(vWorld, uLantern.xyz);
    lit += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * uLantern.w * smoothstep(6.0, 0.8, dl) * 0.32;
    outgoingLight = lit;
  `;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.userData?.kind === 'sky') { m.fog = false; m.toneMapped = false; return; }
    m.toneMapped = false; // the bake is display-ready: linear light capped at 1, no tone curve
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = 'varying vec3 vWorld;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = header + s.fragmentShader.replace('#include <opaque_fragment>', shade + '\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'lamplighter-town';
  });

  // ---- collision: zalo's walker, on the solid triangles in a band around street level
  const { geometry, stats } = walk.collect(coarse ? coarse.scene : root, { band: true, lo: -4, hi: 5 });
  const walker = new walk.Walker(geometry, stats, { radius: 0.3, height: 1.75, steps: 5 });
  const bvh = walker.bvh;
  const ray = new THREE.Ray(), down = new THREE.Vector3(0, -1, 0);
  const target = { point: new THREE.Vector3(), distance: 0 };
  /** The floor under (x, z), searching down from y + 0.6: its height, or null. */
  function floorAt(x, z, y = 1.5) {
    ray.origin.set(x, y + 0.6, z); ray.direction.copy(down);
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    if (!hit || ray.origin.y - hit.point.y > 4) return null;
    return hit.point.y;
  }
  // ---- the dark's grid: a cell is open if it has a floor near street level and nothing at knee or chest height
  const cols = AREA.x1 - AREA.x0, rowsN = AREA.z1 - AREA.z0, rows = [], floors = new Float32Array(cols * rowsN).fill(NaN);
  const p = new THREE.Vector3();
  for (let j = 0; j < rowsN; j++) {
    let line = '';
    for (let i = 0; i < cols; i++) {
      const x = AREA.x0 + i + 0.5, z = AREA.z0 + j + 0.5, f = floorAt(x, z, 3);
      let open = f !== null && f > -1.5 && f < 3.2;
      if (open) for (const h of [0.6, 1.3]) { p.set(x, f + h, z); if (bvh.closestPointToPoint(p, target, 0, 0.42)) { open = false; break; } }
      if (open) floors[j * cols + i] = f;
      line += open ? '.' : '#';
    }
    rows.push(line);
  }
  return { root, lamps, uniforms, floorAt, walker, rows, floors, cols, origin: [AREA.x0, AREA.z0], spawn: gltf.parser.json.scenes?.[0]?.extras?.baked?.spawn };
}
