import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const streetsStart = 77;
export const sidewalkEnd = 291;
const fenceX = 4.5;
const fenceStart = 101;
const fenceEnd = 115;
const garage = { x: 13.7, s: 105.2, width: 7.4, length: 6.1 };
const houses = [
  { s: 94, x: 13, width: 9, length: 8, h: 3.5, roof: 2.4, facade: 0 },
  { s: 119, x: 15, width: 8, length: 12, h: 3.7, roof: 1.8, facade: 1 },
  { s: 150, x: 12, width: 8, length: 10, h: 4.2, roof: 2.4, facade: 0 },
  { s: 181, x: 14, width: 7, length: 9, h: 3.1, roof: 2.3, facade: 1 },
  { s: 207, x: 14, width: 9, length: 8, h: 4.3, roof: 2.1, facade: 0 },
  { s: 103, x: -21, width: 9, length: 13, h: 4.2, roof: 2.4, facade: 1 },
  { s: 135, x: -19, width: 8, length: 10, h: 3.2, roof: 1.9, facade: 0 },
  { s: 165, x: -21, width: 9, length: 10, h: 3.2, roof: 1.5, facade: 1 },
  { s: 196, x: -22, width: 12, length: 11, h: 4.5, roof: 2.5, facade: 0 },
  { s: 229, x: -18, width: 8, length: 9, h: 3.3, roof: 2.1, facade: 1 },
  { s: 253, x: 14, width: 10, length: 12, h: 3.7, roof: 2.0, facade: 0 },
  { s: 274, x: -19, width: 8, length: 10, h: 3.2, roof: 1.8, facade: 1 },
  { s: 285, x: 13, width: 7, length: 9, h: 3.5, roof: 1.9, facade: 0 },
];

function porchFor(home) {
  const side = Math.sign(home.x);
  return {
    side,
    face: home.x - side * home.width / 2,
    s: home.s + home.length * (home.facade ? -0.23 : 0.23),
    half: 1.46,
    deck: 1.66,
    stair: 1.10,
    rise: 0.68,
  };
}

export function porchHeight(x, s, ground) {
  for (const home of houses) {
    const porch = porchFor(home);
    const load = (porch.face - x) * porch.side;
    if (load < 0 || load > porch.deck + porch.stair) continue;
    const edge = Math.abs(s - porch.s);
    if (load <= porch.deck && edge <= porch.half) return ground(porch.face, porch.s) + porch.rise;
    if (edge < 0.59 && load > porch.deck) {
      const flight = (porch.deck + porch.stair - load) / porch.stair;
      return ground(porch.face, porch.s) + Math.ceil(flight * 4) * (porch.rise / 4);
    }
  }
  return -Infinity;
}

function porchRailBlocks(x, s, elevation, ground) {
  for (const home of houses) {
    const porch = porchFor(home);
    const reach = (porch.face - x) * porch.side;
    if (reach < -0.12 || reach > porch.deck + porch.stair + 0.13) continue;
    if (elevation < ground(porch.face, porch.s) + 0.16) continue;
    const edge = Math.abs(s - porch.s);
    if (reach <= porch.deck + 0.14 && Math.abs(edge - porch.half) < 0.13) return true;
    if (Math.abs(reach - porch.deck) < 0.13 && edge > 0.58 && edge < porch.half + 0.13) return true;
  }
  return false;
}

export function neighborhoodBlocks(x, s, elevation, ground) {
  const fence = Math.abs(x - fenceX) < 0.29 && s >= fenceStart - 0.29 && s <= fenceEnd + 0.29;
  const garageWall = Math.abs(x - garage.x) < garage.width / 2 + 0.28
    && Math.abs(s - garage.s) < garage.length / 2 + 0.28;
  return fence || garageWall || porchRailBlocks(x, s, elevation, ground) || houses.some(house => Math.abs(x - house.x) < house.width / 2 + 0.28
    && Math.abs(s - house.s) < house.length / 2 + 0.28);
}

export async function buildNeighborhood(scene, { load, material, strip, center, ground, asphalt }) {
  const [sidewalk, litter, siding, boards, pane] = await Promise.all(
    ['sidewalk', 'leaf-litter', 'siding', 'porch-boards', 'window-glass'].map(load),
  );
  const pavement = map => material(new THREE.MeshBasicMaterial({ map }));
  const concrete = pavement(sidewalk);
  const road = pavement(asphalt);
  const yard = pavement(litter);
  strip(scene, yard, streetsStart - 7, 310, 510, s => [center(s) - 25, center(s) + 20], 0.035);
  strip(scene, road, streetsStart, 310, 570, s => [center(s) - 10.1, center(s) - 2.6], 0.061);
  const edge = material(new THREE.MeshBasicMaterial({ map: sidewalk, color: 0xc5c1b8 }));
  const wall = material(new THREE.MeshBasicMaterial({ map: siding, color: 0xd2cdc2 }));
  const shadow = material(new THREE.MeshBasicMaterial({ color: 0x4d4b45 }));
  const roof = material(new THREE.MeshBasicMaterial({ map: asphalt, color: 0x686360, side: THREE.DoubleSide }));
  const trim = material(new THREE.MeshBasicMaterial({ color: 0xb9b6ae }));
  const doorPaint = material(new THREE.MeshBasicMaterial({ map: boards, color: 0x9d9180 }));
  const wood = material(new THREE.MeshBasicMaterial({ map: boards, color: 0xa6a49b }));
  const darkWood = material(new THREE.MeshBasicMaterial({ map: boards, color: 0x71695b }));
  const glass = material(new THREE.MeshBasicMaterial({ map: pane, color: 0x989c9c }));
  const gourd = material(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const stalk = material(new THREE.MeshBasicMaterial({ color: 0x64563c }));
  const shadeSize = 48;
  const shadePixels = new Uint8Array(shadeSize * shadeSize * 4);
  for (let v = 0; v < shadeSize; v++) {
    for (let u = 0; u < shadeSize; u++) {
      const r = Math.hypot((u + 0.5) / shadeSize * 2 - 1, (v + 0.5) / shadeSize * 2 - 1);
      shadePixels[(v * shadeSize + u) * 4 + 3] = Math.round(135 * Math.max(0, 1 - r * r) ** 2);
    }
  }
  const shadeMap = new THREE.DataTexture(shadePixels, shadeSize, shadeSize);
  shadeMap.needsUpdate = true;
  shadeMap.minFilter = THREE.LinearFilter;
  shadeMap.magFilter = THREE.LinearFilter;
  const contact = material(new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false }));

  const iron = material(new THREE.MeshBasicMaterial({ color: 0x3d3e3a }));
  const mail = material(new THREE.MeshBasicMaterial({ map: siding, color: 0x807c73 }));

  const meshes = new Map();
  function mesh(geometry, mat, x, y, z) {
    const object = new THREE.Mesh(geometry, mat);
    object.position.set(x, y, z);
    if (!meshes.has(mat)) meshes.set(mat, []);
    meshes.get(mat).push(object);
    return object;
  }

  function box(x, y, s, w, h, length, mat) {
    return mesh(new THREE.BoxGeometry(w, h, length), mat, x, y, -s);
  }

  for (let s = streetsStart; s < 308; s += 1.72) {
    const x = center(s);
    const y = ground(x, s);
    const angle = Math.atan2(center(s + 0.6) - center(s - 0.6), 1.2);
    const slab = box(x, y + 0.076, s, 1.67, 0.09, 1.69, concrete);
    slab.rotation.y = -angle;
    slab.rotation.z = Math.sin(s * 4.423) * 0.012;
    const curb = box(x - 2.59, y + 0.082, s, 0.19, 0.13, 1.72, edge);
    curb.rotation.y = -angle;
    const far = box(x - 10.07, ground(x - 10.07, s) + 0.08, s, 0.18, 0.13, 1.73, edge);
    far.rotation.y = -angle;
  }

  for (let s = fenceStart; s <= fenceEnd; s += 2.8) {
    const y = ground(fenceX, s);
    box(fenceX, y + 0.60, s, 0.046, 1.2, 0.046, iron);
    if (s + 2.7 > fenceEnd) continue;
    box(fenceX, y + 1.11, s + 1.4, 0.023, 0.023, 2.8, iron);
    box(fenceX, y + 0.09, s + 1.4, 0.016, 0.016, 2.8, iron);
    for (let offset = 0.19; offset <= 2.61; offset += 0.12) {
      for (const lean of [-0.18, 0.18]) {
        const wire = box(fenceX, y + 0.60, s + offset, 0.006, 1.035, 0.006, iron);
        wire.rotation.x = lean;
      }
    }
  }

  for (const home of houses) {
    const { x, s, width, length, h } = home;
    const y = ground(x, s) + 0.32;
    const side = Math.sign(x);
    const front = x - side * width / 2;
    box(x, y - 0.15, s, width + 0.12, 0.60, length + 0.13, edge);
    const walls = box(x, y + h / 2, s, width, h, length, wall);
    const uv = walls.geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const face = Math.floor(i / 4);
      uv.setXY(i, uv.getX(i) * (face < 2 ? length : width) / 2.7, uv.getY(i) * h / 0.97);
    }
    const porch = porchFor(home);
    const base = ground(front, porch.s);
    const atFace = (reach, high, localS, w, height, depth, mat) =>
      box(front - side * reach, base + high, porch.s + localS, w, height, depth, mat);

    // Window glass stops behind the projecting sill, casing and muntins.
    const fitWindow = (localS, localY, windowWidth, windowHeight) => {
      atFace(0.034, localY, localS, 0.07, windowHeight, windowWidth, shadow);
      atFace(0.076, localY, localS, 0.026, windowHeight - 0.14, windowWidth - 0.14, glass);
      for (const sign of [-1, 1]) {
        atFace(0.11, localY, localS + sign * windowWidth * 0.5, 0.10, windowHeight + 0.13, 0.085, trim);
        atFace(0.11, localY + sign * windowHeight * 0.5, localS, 0.10, 0.08, windowWidth, trim);
      }
      atFace(0.10, localY, localS, 0.044, 0.039, windowWidth, trim);
      atFace(0.15, localY - windowHeight * 0.52, localS, 0.20, 0.075, windowWidth + 0.25, trim);
    };
    for (const offset of [-0.35, 0.18, 0.37]) {
      const localS = (offset * length) + s - porch.s;
      if (Math.abs(localS) > 0.82 && Math.abs(localS + porch.s - s) < length / 2 - 0.72) {
        fitWindow(localS, 1.77, home.facade ? 1.13 : 0.88, 1.20);
      }
    }
    if (h > 3.6) {
      for (const offset of [-0.26, 0.25]) fitWindow(offset * length + s - porch.s, 3.35, 0.75, 0.95);
    }

    const doorY = porch.rise + 1.02;
    atFace(0.045, doorY, 0, 0.08, 2.04, 0.97, shadow);
    atFace(0.091, doorY - 0.035, 0, 0.048, 1.96, 0.86, doorPaint);
    for (const jamb of [-0.49, 0.49]) atFace(0.12, doorY, jamb, 0.13, 2.10, 0.078, trim);
    atFace(0.12, doorY + 1.05, 0, 0.13, 0.09, 1.01, trim);
    atFace(0.129, doorY + 0.44, 0, 0.028, 0.55, 0.56, glass);
    mesh(new THREE.SphereGeometry(0.043, 10, 6), iron, front - side * 0.178, base + doorY - 0.09, -porch.s - 0.32);

    const deckShadow = new THREE.PlaneGeometry(porch.deck * 1.5, porch.half * 2.2, 3, 3);
    deckShadow.rotateX(-Math.PI / 2);
    const shadeX = front - side * porch.deck * 0.58;
    const shadowVerts = deckShadow.getAttribute('position');
    for (let i = 0; i < shadowVerts.count; i++) {
      shadowVerts.setY(i, ground(shadeX + shadowVerts.getX(i), porch.s - shadowVerts.getZ(i)) + 0.052);
    }
    mesh(deckShadow, contact, shadeX, 0, -porch.s);
    for (let board = 0; board < 11; board++) {
      atFace((board + 0.5) * porch.deck / 11, porch.rise - 0.033, 0,
        porch.deck / 11 - 0.006, 0.066, porch.half * 2, wood);
    }
    for (const edge of [-porch.half + 0.05, porch.half - 0.05]) {
      atFace(porch.deck - 0.09, porch.rise + 0.44, edge, 0.115, 0.94, 0.115, darkWood);
      atFace(0.17, porch.rise + 0.44, edge, 0.097, 0.90, 0.097, darkWood);
      atFace(0.88, porch.rise + 0.88, edge, 1.62, 0.088, 0.10, darkWood);
      atFace(0.88, porch.rise + 0.16, edge, 1.62, 0.068, 0.066, darkWood);
      atFace(porch.deck - 0.12, porch.rise + 0.88, edge * 0.73, 0.105, 0.088, 0.78, darkWood);
      for (let post = 1; post <= 7; post++) {
        atFace(0.12 + post * 0.19, porch.rise + 0.52, edge, 0.036, 0.67, 0.036, wood);
      }
      for (let post = 0; post < 4; post++) {
        atFace(porch.deck - 0.12, porch.rise + 0.49, Math.sign(edge) * (0.68 + post * 0.18), 0.043, 0.72, 0.042, wood);
      }
      atFace(porch.deck - 0.18, porch.rise * 0.39, edge * 0.78, 0.19, porch.rise * 0.83, 0.19, darkWood);
    }
    for (let stair = 0; stair < 4; stair++) {
      const height = porch.rise * (4 - stair) / 4;
      atFace(porch.deck + porch.stair / 4 * (stair + 0.5), height / 2, 0, porch.stair / 4 + 0.005, height, 1.19, darkWood);
    }
    if (s === 94) {
      for (const [r, reach, localS] of [[0.215, 1.22, 1.00], [0.145, 0.93, 0.83]]) {
        const shape = new THREE.SphereGeometry(r, 40, 17);
        const positions = shape.getAttribute('position');
        const colors = [];
        for (let point = 0; point < positions.count; point++) {
          const x = positions.getX(point);
          const y = positions.getY(point);
          const z = positions.getZ(point);
          const rib = Math.cos(10 * Math.atan2(z, x));
          const bulge = 1 + 0.10 * rib;
          positions.setXYZ(point, x * bulge, y * 0.72, z * bulge);
          const tint = 0.79 + 0.13 * rib + y / r * 0.13;
          colors.push(0.51 * tint, 0.19 * tint, 0.042 * tint);
        }
        shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        const pumpkinX = front - side * reach;
        const pumpkinY = base + porch.rise + r * 0.70;
        mesh(shape, gourd, pumpkinX, pumpkinY, -porch.s - localS);
        const shadow = mesh(new THREE.PlaneGeometry(r * 2.72, r * 2.7), contact,
          pumpkinX, base + porch.rise + 0.003, -porch.s - localS);
        shadow.rotation.x = -Math.PI / 2;
        const stem = mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.17, r * 0.29, 7),
          stalk, pumpkinX, pumpkinY + r * 0.77, -porch.s - localS);
        stem.rotation.z = -0.29;
      }
    }
    const top = y + h;
    const facesStreet = home.facade === 0;
    const span = facesStreet ? length : width;
    const ridge = facesStreet ? width : length;
    const roofRun = span / 2 + 0.36;
    const roofRise = home.roof + 0.20;
    const up = new THREE.Vector3(0, 1, 0);
    for (const slope of [-1, 1]) {
      const shift = slope * roofRun / 2;
      const sheet = mesh(new THREE.PlaneGeometry(Math.hypot(roofRun, roofRise), ridge + 0.84),
        roof, x + (facesStreet ? 0 : shift), top + home.roof - roofRise / 2, -s - (facesStreet ? shift : 0));
      sheet.rotation.set(-Math.PI / 2, 0, -slope * Math.atan2(roofRise, roofRun), 'ZYX');
      if (facesStreet) sheet.rotateOnWorldAxis(up, Math.PI / 2);
    }
    const gableShape = new THREE.Shape().moveTo(-span / 2, 0).lineTo(span / 2, 0).lineTo(0, home.roof).closePath();
    for (const sideWall of [-1, 1]) {
      const shift = sideWall * ridge / 2;
      const gable = mesh(new THREE.ShapeGeometry(gableShape), wall,
        x + (facesStreet ? shift : 0), top, -s + (facesStreet ? 0 : shift));
      gable.rotation.y = (sideWall < 0 ? Math.PI : 0) + (facesStreet ? Math.PI / 2 : 0);
    }
    if (facesStreet) fitWindow(s - porch.s, top - base + 0.69, 0.68, 0.81);
    const stepX = front - side * (porch.deck + porch.stair);
    const roadEdge = center(porch.s) + (side > 0 ? 0.83 : -10.14);
    const apron = (roadEdge + stepX) / 2;
    if (s < 100 || s > 140) {
      box(apron, ground(apron, porch.s) + 0.057, porch.s, Math.abs(roadEdge - stepX), 0.063, 1.18, concrete);
    }
    const letterX = side > 0 ? center(s) + 1.9 : center(s) - 11.0;
    const ly = ground(letterX, s + 5.5);
    box(letterX, ly + 0.48, s + 5.5, 0.09, 0.99, 0.09, wall);
    box(letterX, ly + 1.0, s + 5.5, 0.24, 0.22, 0.45, mail);
  }
  const garageY = ground(garage.x, garage.s);
  const garageFront = garage.x - garage.width / 2;
  box(garage.x, garageY + 0.11, garage.s, garage.width + 0.13, 0.22, garage.length + 0.15, edge);
  box(garage.x, garageY + 1.59, garage.s, garage.width, 2.96, garage.length, wall);
  const garageRoof = box(garage.x, garageY + 3.18, garage.s, garage.width + 0.42, 0.15, garage.length + 0.48, roof);
  garageRoof.rotation.x = -0.08;
  box(garageFront - 0.011, garageY + 1.25, garage.s, 0.035, 2.29, 3.53, shadow);
  for (let panel = 0; panel < 5; panel++) {
    box(garageFront - 0.052, garageY + 0.36 + panel * 0.414, garage.s, 0.065, 0.398, 3.41, doorPaint);
  }
  for (const offset of [-1.78, 1.78]) {
    box(garageFront - 0.069, garageY + 1.28, garage.s + offset, 0.13, 2.36, 0.084, trim);
  }
  box(garageFront - 0.069, garageY + 2.47, garage.s, 0.13, 0.084, 3.65, trim);
  const passage = 99.54;
  for (let x = 1.75; x < 20.5; x += 1.81) {
    box(x, ground(x, passage) + 0.053, passage, 1.77, 0.053, 1.12, concrete);
  }

  for (const [mat, items] of meshes) {
    const pieces = items.map(item => {
      item.updateMatrix();
      const geometry = item.geometry;
      geometry.applyMatrix4(item.matrix);
      if (geometry.index) return geometry.toNonIndexed();
      return geometry;
    });
    scene.add(new THREE.Mesh(mergeGeometries(pieces), mat));
  }

}
