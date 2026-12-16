import * as THREE from 'three';
import { hazeGLSL, hazeMaterial, hazeUniforms } from '../../../parts/midwest-town/dusty-daylight.js';
import { look } from './look.js';
import { buildNeighborhood, sidewalkEnd, streetsStart } from './neighborhood.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const mist = new THREE.Color(0xb6b7ae);
export const riverHeight = -0.69;
export const center = s => Math.sin(s * 0.054) * 2.4 + Math.sin(s * 0.123) * 0.62;
export const riverEdge = s => center(s) + 4.3 + Math.sin(s * 0.29) * 0.51 + 27 * THREE.MathUtils.smoothstep(s, 58, 102);
export const crossing = 49;
export const trailEnd = sidewalkEnd;
export const bridgeStart = -45;
export const bridgeEnd = 106;
const bridgeWest = -17;
const bridgeEast = 79;
const deck = 4.95;
const oppositeEdge = s => 74 + Math.sin(s * 0.080) * 2.6 + Math.sin(s * 0.19) * 0.85;
const oppositePath = s => oppositeEdge(s) + 4.15;
const halfPath = 1.42;

export function ground(x, s) {
  const offset = x - center(s);
  const slope = THREE.MathUtils.smoothstep(x, riverEdge(s) - 2, riverEdge(s) + 0.85);
  const rise = THREE.MathUtils.smoothstep(-offset, 2.1, 9);
  const park = 1 - THREE.MathUtils.smoothstep(s, 69, 82);
  const near = 0.045 * Math.sin(s * 0.21) + park * 0.047 * Math.sin(s * 0.12 + x * 0.72) * THREE.MathUtils.smoothstep(Math.abs(offset), halfPath, halfPath + 1.1)
    + rise * park * (0.27 + 0.18 * Math.sin(s * 0.21 + x * 0.25)) - slope * 1.10;
  if (x < 65 || s > 131) return near;
  const shore = THREE.MathUtils.smoothstep(x, oppositeEdge(s) - 1.8, oppositeEdge(s) + 1.7);
  const far = -1.17 + shore * (1.48 + 0.09 * Math.sin(x * 0.53 + s * 0.42))
    * (1 - THREE.MathUtils.smoothstep(s, 119, 131));
  return Math.max(near, far);
}

export function bridgeHeight(x, s) {
  if (Math.abs(s - crossing) > 4.96 || x < bridgeStart || x > bridgeEnd) return -Infinity;
  if (x < bridgeWest) {
    return THREE.MathUtils.lerp(ground(bridgeStart, s), deck, (x - bridgeStart) / (bridgeWest - bridgeStart));
  }
  if (x > bridgeEast) {
    return THREE.MathUtils.lerp(deck, ground(bridgeEnd, s), (x - bridgeEast) / (bridgeEnd - bridgeEast));
  }
  return deck;
}

const clearBand = [0, -1, 76, 105];

// Every hazed material and the river share these, so the look-dev panel moves the whole fog at once.
export const haze = hazeUniforms({ color: mist, clearBand, density: look.fog.density, groundDensity: look.fog.groundDensity,
  clear: look.fog.clear, scale: look.fog.scale, damp: look.surface.damp });

export function mistMaterial(material, surface = '', roughness = '') {
  return hazeMaterial(material, surface, { uniforms: haze, roughness });
}

function strip(scene, material, start, end, resolution, bounds, heightOffset = 0, altitude = ground) {
  const coordinates = [];
  const uv = [];
  const indices = [];

  for (let row = 0; row <= resolution; row++) {
    const s = THREE.MathUtils.lerp(start, end, row / resolution);
    const [left, right] = bounds(s);
    for (let column = 0; column <= 12; column++) {
      const x = THREE.MathUtils.lerp(left, right, column / 12);
      coordinates.push(x, altitude(x, s) + heightOffset, -s);
      uv.push(x / 3.5, s / 3.5);
      if (row && column) {
        const point = row * 13 + column;
        indices.push(point - 14, point - 13, point, point, point - 1, point - 14);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  scene.add(new THREE.Mesh(geometry, material));
}

function approachPath(scene, material) {
  const points = [
    [center(33), 33], [-3.8, 31.8], [-14.5, 31.0], [-28.7, 34.7], [-44.5, 40.7], [-46.4, 45.3], [-44.8, 49],
  ];
  const route = new THREE.CatmullRomCurve3(points.map(([x, s]) => new THREE.Vector3(x, 0, -s)));
  const coordinates = [];
  const uvs = [];
  const triangles = [];
  const segments = 156;
  for (let index = 0; index <= segments; index++) {
    const at = index / segments;
    const position = route.getPointAt(at);
    const tangent = route.getTangentAt(at);
    for (const side of [-1, 1]) {
      const x = position.x + tangent.z * side * 0.93;
      const s = -position.z + tangent.x * side * 0.93;
      coordinates.push(x, ground(x, s) + 0.028, -s);
      uvs.push(x / 3.5, s / 3.5);
    }
    if (index) {
      const offset = index * 2;
      triangles.push(offset - 2, offset + 1, offset - 1, offset + 1, offset - 2, offset);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(triangles);
  scene.add(new THREE.Mesh(geometry, material));
}

export function makeWater(scene, { width = 137, depth = 260, x = 61, z = -70, y = riverHeight, reflectionInterval=0 } = {}) {
  const water = new Reflector(new THREE.PlaneGeometry(width, depth), {
    multisample: 0, textureWidth: reflectionInterval?480:768, textureHeight: reflectionInterval?300:480, clipBias: 0.001,
    shader: {
      uniforms: {
        tDiffuse: { value: null }, textureMatrix: { value: null }, color: haze.mistColor,
        time: { value: 0 }, reflectionEnabled: { value: 1 },
        hazeDensity: haze.hazeDensity, clearBand: haze.clearBand, hazeShape: haze.hazeShape,
        hazeDatum: haze.hazeDatum, surfaceDamp: haze.surfaceDamp,
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflection;
        varying vec3 world;
        void main() {
          reflection = textureMatrix * vec4(position, 1.0);
          world = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec3 color;
        uniform float time;
        uniform float reflectionEnabled;
        varying vec4 reflection;
        varying vec3 world;
        ${hazeGLSL}
        void main() {
          vec2 p = reflection.xy / reflection.w;
          float a = sin(world.x * 2.6 + world.z * 6.1 - time * 0.77);
          float b = sin(world.z * 2.2 - world.x * 0.72 + time * 0.47);
          vec2 offset = vec2(a + b, b * 0.31 + a * 0.19) * 0.0025;
          vec3 reflected = mix(color * 0.64, texture2D(tDiffuse, clamp(p + offset, 0.003, 0.997)).rgb,
            reflectionEnabled);
          vec3 view = normalize(cameraPosition - world);
          float shine = pow(1.0 - abs(view.y), 3.0);
          vec3 deep = vec3(0.034, 0.041, 0.044);
          vec3 body = mix(deep, reflected, 0.29 + 0.59 * shine) + (a*b) * 0.006;
          gl_FragColor = vec4(mix(color, body, pow(transmission(world), 0.68)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    },
    color: mist,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(x, y, z);
  const reflect = water.onBeforeRender;
  let reflectedAt=-Infinity;
  const lastEye=new THREE.Vector3(), lastLook=new THREE.Quaternion();
  water.onBeforeRender = (renderer,scene,camera,...args) => {
    const {time,reflectionEnabled}=water.material.uniforms;
    if (!reflectionEnabled.value) { reflectedAt=-Infinity; return; }
    if (time.value-reflectedAt<reflectionInterval) return;
    if (reflectionInterval && time.value-reflectedAt<1.6 && lastEye.distanceToSquared(camera.position)<.09 &&
        lastLook.angleTo(camera.quaternion)<.035) return;
    reflectedAt=time.value;
    lastEye.copy(camera.position);
    lastLook.copy(camera.quaternion);
    reflect(renderer,scene,camera,...args);
  };
  scene.add(water);
  return water;
}

export function textureLoader() {
  const loader = new THREE.TextureLoader();
  return async name => {
    let result;
    try {
      const url = name.endsWith('.png') ? name : `./capture/${name}.webp`;
      result = await loader.loadAsync(new URL(url, import.meta.url));
    } catch {
      throw new Error('River walk materials are missing. Run prepare-capture.py with the capture ZIP.');
    }
    result.colorSpace = THREE.SRGBColorSpace;
    result.anisotropy = 8;
    if (!['far-bank', 'window-glass'].includes(name)) result.wrapS = result.wrapT = THREE.RepeatWrapping;
    return result;
  };
}

function bridge(scene, texture, asphalt) {
  const material = mistMaterial(new THREE.MeshBasicMaterial({ map: texture, color: 0xbcc0bb }));
  const dark = mistMaterial(new THREE.MeshBasicMaterial({ map: texture, color: 0x919597 }));
  const batches = new Map([[material, []], [dark, []]]);
  const append = (mesh, mat) => {
    mesh.updateMatrix();
    batches.get(mat).push(mesh.geometry.applyMatrix4(mesh.matrix).toNonIndexed());
  };
  const beam = (x, y, s, w, h, d, mat = material) => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const uv = geometry.getAttribute('uv');
    for (let face = 0; face < 6; face++) {
      const width = face < 2 ? d : w;
      const height = face === 2 || face === 3 ? d : h;
      for (let point = face * 4; point < face * 4 + 4; point++) {
        uv.setXY(point, uv.getX(point) * width / 4.5, uv.getY(point) * height / 4.5);
      }
    }
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, -s);
    append(mesh, mat);
  };
  beam(31, 4.73, crossing, 96, 0.44, 10.7);
  for (let i = -4; i <= 4; i++) beam(31, 4.22, crossing + i * 1.18, 96, 0.75, 0.35, dark);
  for (const x of [-7, 9, 26, 45, 62]) {
    beam(x, 3.50, crossing, 2.1, 0.63, 9.7);
    beam(x, -0.56, crossing, 2.6, 0.73, 9.4, dark);
    for (const offset of [-3.7, 0, 3.7]) beam(x, 1.1, crossing + offset, 1.3, 5.05, 0.84);
  }
  for (const side of [-1, 1]) {
    beam(31, 5.02, crossing + side * 5.15, 96, 0.40, 0.38);
    beam(31, 5.76, crossing + side * 5.19, 96, 0.13, 0.13, dark);
    for (let x = -16; x < 80; x += 1.95) beam(x, 5.43, crossing + side * 5.19, 0.13, 0.63, 0.13, dark);
  }
  const pavement = mistMaterial(new THREE.MeshBasicMaterial({ map: asphalt, color: 0x939796 }));
  const walkway = mistMaterial(new THREE.MeshBasicMaterial({ map: texture, color: 0xd0ccc1 }));
  for (const section of [[bridgeStart, bridgeWest], [bridgeWest, bridgeEast], [bridgeEast, bridgeEnd]]) {
    strip(scene, pavement, crossing - 4.91, crossing + 4.91, 17, () => section, 0.021, bridgeHeight);
    for (const start of [crossing - 4.92, crossing + 3.55]) {
      strip(scene, walkway, start, start + 1.37, 2, () => section, 0.050, bridgeHeight);
    }
  }
  for (const [start, end] of [[bridgeStart, bridgeWest], [bridgeEast, bridgeEnd]]) {
    const mid = (start + end) / 2;
    const lowY = bridgeHeight(start, crossing);
    const highY = bridgeHeight(end, crossing);
    const rise = highY - lowY;
    const span = end - start;
    const angle = Math.atan2(rise, span);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(span, rise), 0.15, 0.15), dark);
      rail.rotation.z = angle;
      rail.position.set(mid, (lowY + highY) / 2 + 0.89, -(crossing + side * 4.88));
      append(rail, dark);
      for (let x = start + 0.75; x < end; x += 2.1) {
        beam(x, bridgeHeight(x, crossing) + 0.43, crossing + side * 4.88, 0.105, 0.85, 0.105, dark);
      }
    }
    // The sloped embankment fills beneath the road and leaves the path below the main span open.
    const land = new THREE.BufferGeometry();
    const positions = [];
    for (const direction of [-1, 1]) {
      const s = crossing + direction * 4.91;
      const z = -s;
      positions.push(start, ground(start, s) - 0.03, z, end, ground(end, s) - 0.03, z,
        end, bridgeHeight(end, s), z, start, ground(start, s) - 0.03, z,
        end, bridgeHeight(end, s), z, start, bridgeHeight(start, s), z);
    }
    land.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    scene.add(new THREE.Mesh(land, mistMaterial(new THREE.MeshBasicMaterial({ color: 0x53504a, side: THREE.DoubleSide }))));
  }
  for (const [material, geometries] of batches) scene.add(new THREE.Mesh(mergeGeometries(geometries), material));
}

function islands(scene, texture) {
  const canopy = mistMaterial(new THREE.MeshBasicMaterial({
    map: texture, side: THREE.DoubleSide, transparent: true, depthWrite: false,
  }), `
    float fade = smoothstep(0.0, 0.13, vMapUv.x) * (1.0 - smoothstep(0.87, 1.0, vMapUv.x));
    float sky = smoothstep(0.34, 0.56, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
    diffuseColor.a *= fade * (1.0 - sky) * (1.0 - smoothstep(0.83, 1.0, vMapUv.y));
  `);
  const soil = mistMaterial(new THREE.MeshBasicMaterial({ color: 0x504a3c }));
  for (const [x, s, length, width, comparedHeight] of [[34, 5, 22, 11, 10], [43, 35, 17, 15, 11]]) {
    const vertices = [x, riverHeight + 0.48, -s];
    const triangles = [];
    const count = 32;
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count;
      const distortion = 1 + Math.cos(a * 3 + x) * 0.11 + Math.sin(a * 5) * 0.06;
      vertices.push(x + Math.cos(a) * width * 0.5 * distortion, riverHeight - 0.025,
        -s + Math.sin(a) * length * 0.5 * distortion);
      triangles.push(0, (i + 1) % count + 1, i + 1);
    }
    const bed = new THREE.BufferGeometry();
    bed.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    bed.setIndex(triangles);
    scene.add(new THREE.Mesh(bed, soil));
    for (const [shift, yaw, scale] of [[-1.5, -1.49, 0.98], [1.4, -2.26, 0.78], [2.6, -0.62, 0.72]]) {
      const treeLine = new THREE.Mesh(new THREE.PlaneGeometry(length * scale, comparedHeight), canopy);
      treeLine.position.set(x + shift, riverHeight + comparedHeight * 0.50, -s);
      treeLine.rotation.y = yaw;
      scene.add(treeLine);
    }
  }
}

function randomSource(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
}

function woodland(scene, bark) {
  const random = randomSource(1986);
  const branches = [];
  const shades = [];
  const uvs = [];
  const trunks = [];
  function branch(base, tip, width, endWidth, shade, trunk = false) {
    const axis = new THREE.Vector3().subVectors(tip, base).normalize();
    const reference = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = trunk ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(reference, axis).normalize();
    const v = trunk ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3().crossVectors(axis, u);
    const sides = trunk ? 14 : width > 0.14 ? 9 : 5;
    const run = base.distanceTo(tip);
    const corners = Array.from({ length: sides }, (_, i) => {
      const angle = i * 2 * Math.PI / sides;
      return u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle))
        .multiplyScalar(0.91 + 0.12 * Math.sin(i * 2.29 + (trunk ? 0 : base.y)));
    });
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      const points = [
        base.clone().addScaledVector(corners[i], width), base.clone().addScaledVector(corners[n], width),
        tip.clone().addScaledVector(corners[n], endWidth), tip.clone().addScaledVector(corners[i], endWidth),
      ];
      const color = shade * (0.76 + 0.29 * Math.sin(i * 2.1 + 0.8) ** 2);
      for (const vertex of [0, 1, 2, 0, 2, 3]) {
        branches.push(...points[vertex].toArray());
        shades.push(color * 1.02, color, color * 0.87);
        const across = (i + Number(vertex === 1 || vertex === 2)) / sides;
        const segments = trunk ? 2 : Math.max(0.25, width * 5.5);
        const up = trunk ? points[vertex].y : base.y + Number(vertex > 1) * run;
        uvs.push(across * segments, up * 0.61);
      }
    }
  }

  function limb(base, direction, length, width, levels, shade) {
    const elbow = base.clone().addScaledVector(direction, length * 0.49);
    const bend = direction.clone().add(new THREE.Vector3(random() * 0.58 - 0.29, 0.19, random() * 0.58 - 0.29)).normalize();
    const tip = elbow.clone().addScaledVector(bend, length * 0.51);
    branch(base, elbow, width, width * 0.63, shade);
    branch(elbow, tip, width * 0.63, width * 0.17, shade);
    if (!levels) return;
    for (let i = 0; i < (levels === 1 ? 3 : 4); i++) {
      const angle = random() * Math.PI * 2;
      const lateral = new THREE.Vector3(Math.cos(angle), 0.28 + random() * 0.4, Math.sin(angle));
      const grow = bend.clone().multiplyScalar(0.65).add(lateral).normalize();
      const start = elbow.clone().lerp(tip, 0.09 + i * 0.21);
      limb(start, grow, length * (0.33 + random() * 0.30), width * (0.27 + random() * 0.17), levels - 1, shade);
    }
  }
  function tree(x, s, height, radius, detail = 2) {
    const base = new THREE.Vector3(x, ground(x, s) - 0.03, -s);
    const lean = new THREE.Vector3(random() * 1.7 - 0.85, 0, random() * 1.7 - 0.85);
    const foot = base.clone().add(new THREE.Vector3(0, height * 0.048, 0)).addScaledVector(lean, 0.06);
    const low = base.clone().add(new THREE.Vector3(0, height * 0.23, 0)).addScaledVector(lean, 0.17);
    const fork = base.clone().add(new THREE.Vector3(0, height * (0.38 + random() * 0.13), 0)).addScaledVector(lean, 0.52);
    const high = base.clone().add(new THREE.Vector3(0, height * 0.76, 0)).add(lean);
    const shade = 0.036 + random() * 0.048;
    branch(base, foot, radius * 1.29, radius, shade, true);
    branch(foot, low, radius, radius * 0.79, shade, true);
    branch(low, fork, radius * 0.79, radius * 0.59, shade, true);
    branch(fork, high, radius * 0.59, radius * 0.28, shade, true);
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.399 + random() * 1.25;
      const radial = new THREE.Vector3(Math.cos(angle), 0.67 + i * 0.11 + random() * 0.36, Math.sin(angle)).normalize();
      const start = low.clone().lerp(high, 0.21 + i * 0.105);
      limb(start, radial, height * (0.30 + random() * 0.23) * (1 - i * 0.061), radius * (0.56 - i * 0.044), detail, shade * 0.85);
    }
    const lead = new THREE.Vector3(lean.x * 0.32, 1, lean.z * 0.32).normalize();
    limb(high, lead, height * 0.34, radius * 0.28, detail, shade);
    trunks.push({ x, s, radius });
  }
  for (const [x, s, h, r] of [[-3.4, 7.5, 14, 0.53], [3.9, 17, 10.5, 0.30], [-3.2, 29, 13, 0.48], [2.9, 45, 12, 0.36], [-4.0, 68, 14, 0.50]]) {
    tree(center(s) + x, s, h, r, 3);
  }
  for (let i = 0; i < 47; i++) {
    const s = -18 + random() * 166;
    if (Math.abs(s - crossing) < 7 || s > streetsStart - 3) continue;
    tree(center(s) - 4.6 - random() ** 1.4 * 25, s, 5 + random() * 10, 0.17 + random() * 0.37);
  }
  for (const [x, s, height, radius] of [[5.1, 87, 10, 0.47], [-13, 97, 12, 0.34], [4.5, 115, 10, 0.35],
    [-15, 142, 16, 0.56], [7, 164, 11, 0.35], [4, 187, 10, 0.41], [-13, 210, 11, 0.39]]) {
    tree(center(s) + x, s, height, radius, 2);
  }
  for (const [x, s, height, radius] of [[84, -12, 12, 0.37], [88, 7, 9, 0.29], [93, 25, 11, 0.36],
    [84, 36, 10, 0.39], [89, 64, 13, 0.41], [92, 82, 9, 0.34], [83, 108, 10, 0.36],
    [7, 236, 10, 0.39], [-15, 247, 12, 0.33], [5, 280, 10, 0.36]]) {
    tree(x, s, height, radius, 2);
  }
  const canopy = new THREE.BufferGeometry();
  canopy.setAttribute('position', new THREE.Float32BufferAttribute(branches, 3));
  canopy.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  canopy.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const barkMaterial = mistMaterial(new THREE.MeshBasicMaterial({ map: bark, vertexColors: true, side: THREE.DoubleSide }), `
    diffuseColor.rgb = diffuseColor.rgb * 1.8 + vColor * 0.20;
  `);
  scene.add(new THREE.Mesh(canopy, barkMaterial));
  return trunks;
}

function verge(scene) {
  const random = randomSource(4403);
  const vertices = [];
  const colors = [];
  function blade(x, y, z, height, width) {
    const angle = random() * Math.PI * 2;
    const dx = Math.cos(angle) * width;
    const dz = Math.sin(angle) * width;
    const lean = 0.035 + random() * height * 0.67;
    vertices.push(x - dx, y, z - dz, x + dx, y, z + dz,
      x + Math.sin(angle) * lean, y + height, z + Math.cos(angle) * lean);
    const brown = 0.09 + random() * 0.14;
    colors.push(brown, brown * 0.83, brown * 0.57, brown, brown * 0.83, brown * 0.57, brown * 1.25, brown * 1.08, brown * 0.74);
  }
  for (let i = 0; i < 3050; i++) {
    const s = -14 + random() * 149;
    const side = random() < 0.58 ? 1 : -1;
    const spread = side > 0 ? riverEdge(s) - center(s) - halfPath + 0.22 : 7.6;
    const x = center(s) + side * (halfPath + 0.13 + random() * spread);
    const y = ground(x, s);
    if (y < riverHeight + 0.09 || Math.abs(s - crossing) < 5.6) continue;
    const height = side > 0 && random() > 0.86 ? 0.34 + random() * 0.39 : 0.055 + random() * 0.21;
    for (let stem = 0; stem < 4; stem++) {
      const ox = (random() - 0.5) * 0.16;
      const oz = (random() - 0.5) * 0.19;
      blade(x + ox, ground(x + ox, s - oz) - 0.008, -s + oz, height * (0.48 + random() * 0.52), 0.004 + random() * 0.005);
    }
  }
  const bed = new THREE.BufferGeometry();
  bed.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  bed.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(bed, mistMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))));
}

export async function createRiver(scene) {
  const load = textureLoader();
  const [asphalt, bank, concrete, horizon, bark] = await Promise.all(
    ['asphalt', 'bank', 'concrete', 'far-bank', '../../../parts/northwoods/pine-bark.png'].map(load),
  );
  scene.background = mist;
  const bankMat = mistMaterial(new THREE.MeshBasicMaterial({ map: bank }), `
    float damp = smoothstep(-0.63, -0.30, vMistWorld.y);
    float patches = sin(vMistWorld.z*0.67 + vMistWorld.x*1.33) * sin(vMistWorld.x*0.83 - vMistWorld.z*0.37);
    diffuseColor.rgb *= vec3(0.88, 0.83, 0.76) * (0.52 + 0.48 * damp) * (0.94 + patches * 0.22);
  `);
  const pathMat = mistMaterial(new THREE.MeshBasicMaterial({ map: asphalt }), `
    float r = sin(vMistWorld.z * 0.83 + sin(vMistWorld.x * 5.1)) * sin(vMistWorld.z * 1.27 - vMistWorld.x * 4.5);
    float wet = smoothstep(0.72, 0.98, r) * 0.38;
    float sheen = pow(1.0 - abs(normalize(cameraPosition - vMistWorld).y), 4.5);
    diffuseColor.rgb = diffuseColor.rgb * (0.91 - wet * 0.12) + mistColor * sheen * (0.022 + wet * 0.07);
  `);
  strip(scene, bankMat, -40, 315, 660, s => [center(s) - 50, riverEdge(s) + 2]);
  strip(scene, bankMat, -28, 136, 300, s => [oppositeEdge(s) - 3, 122]);
  strip(scene, pathMat, -15, 113, 295, s => [oppositePath(s) - 1.1, oppositePath(s) + 1.1], 0.019);
  strip(scene, pathMat, -26, streetsStart + 0.5, 260, s => {
    const ragged = 0.052 * Math.sin(s * 4.85) + 0.057 * Math.cos(s * 1.37);
    return [center(s) - halfPath - ragged, center(s) + halfPath + ragged];
  }, 0.016);
  approachPath(scene, mistMaterial(new THREE.MeshBasicMaterial({ map: bank, color: 0xab9d8a })));
  islands(scene, horizon);
  const water = makeWater(scene);
  await buildNeighborhood(scene, { load, material: mistMaterial, strip, center, ground, asphalt });
  bridge(scene, concrete, asphalt);
  const trunks = woodland(scene, bark);
  verge(scene);
  return { water, trunks };
}
