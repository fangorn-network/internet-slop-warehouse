import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rng } from '../../parts/worldgen.js';
import { loadAsphalt } from '../../parts/midwest-town/road-decals.js';
import { sign } from './buildings.js';
import { microDetail } from './fog-walk/micro-detail.js';

const grain = microDetail();
const worn = (color, bumpScale, metalness = 0) => new T.MeshStandardMaterial({
  color, roughness: .88, roughnessMap: grain, bumpMap: grain, bumpScale, metalness,
});
const concrete = worn('#797669', .029), timber = worn('#63503b', .022);
const iron = worn('#434641', .016, .36), orange = worn('#a36b3c', .011);
const steel = worn('#83867b', .012, .43), basin = worn('#2b322e', .013);
const box = new T.BoxGeometry(), bolt = new T.CylinderGeometry(.011, .011, .014, 6);
const slottedGrate = new T.BoxGeometry(.26, .019, .018);
const cautionStripe = new T.PlaneGeometry(.095, .25);
const stripePositions = cautionStripe.attributes.position;
for (let i = 0; i < stripePositions.count; i++) {
  const y = stripePositions.getY(i);
  stripePositions.setXYZ(i, stripePositions.getX(i) - y * .34, y, .139 - y * .083);
}
cautionStripe.computeVertexNormals();
const barrierProfile = new T.Shape();
barrierProfile.moveTo(-.255, 0);
for (const [x, y] of [[.255,0],[.255,.115],[.13,.30],[.10,.66],[-.10,.66],[-.13,.30],[-.255,.115]]) {
  barrierProfile.lineTo(x, y);
}
const barrierShape = new T.ExtrudeGeometry(barrierProfile, {
  depth: 1.76, bevelThickness: .018, bevelSize: .018, bevelSegments: 1, steps: 1,
}).translate(0, 0, -.88).rotateY(Math.PI / 2);
barrierShape.computeVertexNormals();
const concreteUV = barrierShape.attributes.uv;
const barrierPositions = barrierShape.attributes.position;
const barrierNormals = barrierShape.attributes.normal;
for (let i = 0; i < concreteUV.count; i++) {
  concreteUV.setXY(i, (Math.abs(barrierNormals.getX(i)) > .6 ?
    barrierPositions.getZ(i) : barrierPositions.getX(i)) / 1.4, barrierPositions.getY(i) / 1.4);
}
let surfaceLoad, drumLoad;

function piece(root, material, x, y, z, w, h, d, geometry = box) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  root.add(mesh);
  return mesh;
}

function barrier(group) {
  group.add(new T.Mesh(barrierShape, concrete));
  for (const x of [-.52, 0, .52]) {
    piece(group, orange, x, .479, 0, 1, 1, 1, cautionStripe);
  }
  for (const x of [-.63, .63]) piece(group, iron, x, .65, 0, .034, .058, .098);
}

function bench(group) {
  for (const x of [-.67, .67]) {
    for (const z of [-.22, .22]) piece(group, iron, x, .437, z, .045, .875, .045);
    piece(group, iron, x, .19, 0, .046, .046, .48);
  }
  for (const z of [-.205, 0, .205]) piece(group, timber, 0, .873, z, 1.48, .074, .195);
  piece(group, timber, 0, .216, 0, 1.42, .043, .48);
  piece(group, iron, -.44, .929, -.11, .28, .048, .22);
  piece(group, iron, -.44, .984, -.11, .155, .12, .14);
  for (const x of [-.52, -.37]) piece(group, steel, x, 1.055, -.11, .048, .052, .15);
  for (const x of [-.66, .66]) for (const z of [-.197, .197]) {
    piece(group, steel, x, .914, z, 1, 1, 1, bolt);
  }
  piece(group, iron, .42, .928, .08, .26, .028, .15).rotation.y = -.27;
}

function drainage(group) {
  piece(group, basin, 0, .021, 0, .34, .037, .36);
  for (let i = -3; i <= 3; i++) piece(group, iron, 0, .041, i * .036, 1, 1, 1, slottedGrate);
}

function siltMesh(crossing, x, z, width, length) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const random = rng(725);
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const u = column / (size - 1) * 2 - 1, v = row / (size - 1) * 2 - 1;
    const radius = Math.hypot(u + .06 * Math.sin(v * 11), v);
    const grain = random();
    const alpha = (1 - T.MathUtils.smoothstep(radius, .43, .98)) * (.48 + .48 * grain);
    data.set([53 + grain * 31, 45 + grain * 26, 29 + grain * 17, alpha * 190], (row * size + column) * 4);
  }
  const map = new T.DataTexture(data, size, size);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const geometry = new T.PlaneGeometry(width, length, 12, 12).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const px = x + positions.getX(i), pz = z + positions.getZ(i);
    positions.setXYZ(i, px, crossing.ground(px, pz) + .018, pz);
  }
  geometry.computeVertexNormals();
  return new T.Mesh(geometry, new T.MeshStandardMaterial({
    map, roughness: .9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
}

export function dressMillrace(root, crossing, furnish) {
  const fixtures = new T.Group();
  fixtures.name = 'Millrace roadside work site';
  root.add(fixtures);
  const obstacles = [];

  // The broken cordon marks the work site from the road. The bench, spares, and
  // rain drum sit against the service edge, leaving the full repair route open.
  function place(name, x, z, yaw, width, depth, height) {
    const group = new T.Group();
    const ground = crossing.ground(x, z);
    group.name = name;
    group.position.set(x, ground, z);
    group.rotation.y = yaw;
    fixtures.add(group);
    if (height) obstacles.push({ x, z, ground, yaw, width, depth, height });
    return group;
  }
  barrier(place('Shifted road barrier', 265.7, -13.05, -.19, 1.76, .51, .68));
  const checkpoint = place('Water works cordon', 262.9, -13.22, .08, 1.76, .51, .94);
  barrier(checkpoint);
  for (const x of [-.41, .41]) piece(checkpoint, iron, x, .72, .09, .026, .29, .032);
  const notice = sign('KEEP CLEAR', .99, .24, '#484538', { ink: '#e3cc95', font: 'bold 68px Arial' });
  notice.position.set(0, .815, .114);
  checkpoint.add(notice);

  // Leave the approaches to both cabinets and the diagonal route back to the tap open.
  const repair = place('Abandoned pipe repair bench', 256, -20.45, 1.45, 1.48, .61, 1.1);
  bench(repair);
  furnish('crate', repair, .32, .238, -.018, .50, .36, .12);
  const drum = place('Rain catch drum', 257.65, -19.3, -.43, .57, .57, .84);
  drainage(place('Tap drain', 259, -18.74, 0));
  fixtures.add(siltMesh(crossing, 258.48, -18.42, 3.5, 1.40));

  surfaceLoad ??= Promise.all([
    surface(concrete, '#b7b4a7', [
      new URL('./assets/facades/concrete-slab-wall-color.jpg', import.meta.url).href,
      new URL('./assets/facades/concrete-slab-wall-normal.jpg', import.meta.url).href,
      new URL('./assets/facades/concrete-slab-wall-roughness.jpg', import.meta.url).href,
    ]),
    surface(timber, '#a59883', [
      new URL('./assets/facades/weathered-plank-siding-color.jpg', import.meta.url).href,
      new URL('./assets/facades/weathered-plank-siding-normal.jpg', import.meta.url).href,
      new URL('./assets/facades/weathered-plank-siding-roughness.jpg', import.meta.url).href,
    ]),
  ]).catch(error => console.warn('Millrace scanned finishes could not load', error));
  drumLoad ??= new GLTFLoader().loadAsync(new URL('./assets/utilities/millrace-drum.glb', import.meta.url).href);
  drumLoad.then(({ scene }) => {
    const model = scene.clone(true);
    const bounds = new T.Box3().setFromObject(model);
    const center = bounds.getCenter(new T.Vector3());
    const scale = .84 / (bounds.max.y - bounds.min.y);
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    drum.add(model);
  }).catch(error => console.warn('Millrace drum could not load', error));

  return (x, y, z) => obstacles.some(({ x: cx, z: cz, ground, yaw, width, depth, height }) => {
    if (y < ground - .35 || y > ground + height) return false;
    const dx = x - cx, dz = z - cz, sin = Math.sin(yaw), cos = Math.cos(yaw);
    return Math.abs(dx * cos - dz * sin) < width / 2 + .19 &&
      Math.abs(dx * sin + dz * cos) < depth / 2 + .19;
  });
}

async function surface(material, tint, urls) {
  const maps = await loadAsphalt(urls);
  for (const texture of [maps.map, maps.normalMap, maps.roughnessMap]) texture.repeat.set(1, 1);
  Object.assign(material, maps);
  material.bumpMap = null;
  material.color.set(tint);
  material.needsUpdate = true;
}
