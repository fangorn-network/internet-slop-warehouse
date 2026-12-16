import * as T from 'three';
import { loadAsphalt } from '../../parts/midwest-town/road-decals.js';

const standard = (color, roughness, metalness) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
const paint = standard('#376d83', .68, .16);
const casting = standard('#41555a', .76, .24);
const brass = standard('#ac8048', .53, .55);
const steel = standard('#92968d', .59, .58);
const oxide = standard('#684535', .84, .22);
const rubber = standard('#252a28', .92, .03);
const pipe = new T.CylinderGeometry(1, 1, 1, 24);
const openPipe = new T.CylinderGeometry(1, 1, 1, 24, 1, true);
const nut = new T.CylinderGeometry(1, 1, 1, 6);
const box = new T.BoxGeometry();
const rim = new T.TorusGeometry(1, .115, 10, 32);
const ring = new T.RingGeometry(.75, 1, 24).rotateX(-Math.PI / 2);
const up = new T.Vector3(0, 1, 0);
const across = new T.Vector3(1, 0, 0);
let paintMaps;

function loadPaint() {
  paintMaps ??= loadAsphalt([
    new URL('./assets/utilities/blue-metal-plate-color.jpg', import.meta.url).href,
    new URL('./assets/utilities/blue-metal-plate-normal.jpg', import.meta.url).href,
    new URL('./assets/utilities/blue-metal-plate-roughness.jpg', import.meta.url).href,
  ]).then(maps => {
    for (const texture of [maps.map, maps.normalMap, maps.roughnessMap]) {
      texture.repeat.set(1, 1);
    }
    Object.assign(paint, maps);
    paint.color.set('#e4ebec');
    paint.normalScale.set(.42, .42);
    paint.roughness = .87;
    paint.needsUpdate = true;
  }).catch(error => console.warn('Millrace pipe paint could not load', error));
}

function part(parent, geometry, material, x, y, z, sx, sy, sz) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function collar(parent, x, y, z, radius, thickness, material) {
  const mesh = part(parent, pipe, material, x, y, z, radius, thickness, radius);
  mesh.quaternion.setFromUnitVectors(up, across);
  return mesh;
}

function fasteners(parent, x, y, z, orbit, count, size) {
  for (let i = 0; i < count; i++) {
    const angle = i * 2 * Math.PI / count + Math.PI / count;
    part(parent, nut, steel, x, y + orbit * Math.sin(angle), z + orbit * Math.cos(angle),
      size, size * 1.4, size).quaternion.setFromUnitVectors(up, across);
  }
}

export function paintedWaterRun(parent, from, to) {
  loadPaint();
  const direction = new T.Vector3().subVectors(to, from);
  const length = direction.length();
  const center = new T.Vector3().lerpVectors(from, to, .5);
  const geometry = pipe.clone();
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * length / .42);
  part(parent, geometry, paint, center.x, center.y, center.z, .047, length, .047)
    .quaternion.setFromUnitVectors(up, direction.normalize());
}

export function waterLineInlet(parent, end, direction, ground) {
  const rise = end.clone().addScaledVector(direction, -.15);
  const bottom = rise.clone().setY(ground - .03);
  const entry = rise.clone().setY(end.y - .15);
  const control = rise.clone().setY(end.y);
  const curve = new T.CurvePath();
  curve.add(new T.LineCurve3(bottom, entry));
  curve.add(new T.QuadraticBezierCurve3(entry, control, end));
  parent.add(new T.Mesh(new T.TubeGeometry(curve, 18, .047, 24, false), paint));
}

export function waterPipeSupport(parent, center, ground, direction) {
  const bracket = new T.Group();
  bracket.position.copy(center);
  bracket.rotation.y = -Math.atan2(direction.z, direction.x);
  parent.add(bracket);
  const height = Math.max(.04, center.y - ground);
  part(bracket, box, casting, 0, -height / 2, 0, .055, height, .085);
  part(bracket, box, casting, 0, -height + .017, 0, .14, .034, .15);
  collar(bracket, 0, 0, 0, .055, .046, casting);
  for (const z of [-.052, .052]) part(bracket, nut, steel, 0, -height + .037, z, .013, .013, .013);
}

export function waterIsolationValve(parent) {
  const y = .50;
  collar(parent, 0, y, 0, .075, .194, casting);
  for (const side of [-1, 1]) {
    collar(parent, side * .11, y, 0, .093, .030, paint);
    collar(parent, side * .129, y, 0, .078, .012, oxide);
    fasteners(parent, side * .131, y, 0, .073, 6, .009);
  }
  part(parent, pipe, casting, 0, .576, 0, .060, .13, .060);
  part(parent, nut, brass, 0, .647, 0, .038, .042, .038);
  part(parent, pipe, steel, 0, .656, .054, .020, .105, .020).rotation.x = Math.PI / 2;

  const handle = new T.Group();
  handle.name = 'Isolation handwheel';
  handle.position.set(0, .656, .109);
  parent.add(handle);
  part(handle, rim, brass, 0, 0, 0, .104, .104, .104);
  for (let i = 0; i < 3; i++) {
    const angle = (i + .25) * 2 * Math.PI / 3;
    part(handle, box, brass, .051 * Math.cos(angle), .051 * Math.sin(angle), 0, .103, .014, .016)
      .rotation.z = angle;
  }
  part(handle, nut, steel, 0, 0, .01, .026, .032, .026).rotation.x = Math.PI / 2;
  part(handle, box, paint, .073, .073, .013, .030, .015, .012).rotation.z = -.65;
  return handle;
}

export function waterLineBreak(parent) {
  for (const side of [-1, 1]) {
    part(parent, openPipe, paint, side * .092, .50, 0, .047, .068, .047)
      .rotation.z = -Math.PI / 2;
    part(parent, ring, oxide, side * .058, .50, 0, .047, 1, .047)
      .rotation.z = side * Math.PI / 2;
    part(parent, pipe, rubber, side * .071, .50, 0, .035, .008, .035)
      .rotation.z = -Math.PI / 2;
  }
  const clamp = new T.Group();
  clamp.name = 'Split repair coupling';
  parent.add(clamp);
  collar(clamp, 0, .50, 0, .058, .205, steel);
  for (const side of [-1, 1]) {
    collar(clamp, side * .099, .50, 0, .065, .026, brass);
    collar(clamp, side * .116, .50, 0, .052, .009, rubber);
  }
  part(clamp, box, steel, 0, .505, .060, .168, .034, .039);
  for (const x of [-.057, .057]) part(clamp, nut, brass, x, .527, .069, .011, .014, .011);
  return clamp;
}

export function waterTestingTap(parent) {
  part(parent, pipe, casting, 0, .265, 0, .047, .53, .047);
  collar(parent, .064, .50, 0, .064, .041, paint);
  part(parent, nut, brass, 0, .566, 0, .044, .082, .044);
  const centerline = [
    [0, .581, .018], [0, .593, .105], [0, .586, .178], [0, .545, .220], [0, .506, .231],
  ].map(point => new T.Vector3(...point));
  const bend = new T.TubeGeometry(new T.CatmullRomCurve3(centerline), 16, .023, 16, false);
  parent.add(new T.Mesh(bend, brass));
  part(parent, nut, brass, 0, .510, .231, .028, .027, .028);
  part(parent, pipe, rubber, 0, .495, .231, .019, .006, .019);
  part(parent, pipe, brass, 0, .627, .062, .013, .069, .013);
  part(parent, box, brass, 0, .658, .062, .133, .017, .024);
  part(parent, nut, steel, 0, .667, .062, .017, .013, .017);
}
