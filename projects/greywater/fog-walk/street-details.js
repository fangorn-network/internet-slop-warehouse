import * as THREE from 'three';
import { mistMaterial } from './river.js';
import { placeNames } from './place-names.js';
import { setFixture } from './road-fixtures.js';
import { addPedestrianSignal } from './street-assembly.js';

export const picnicShelter = [-21.3, 58.7];

function metalCylinder(parts, x, y, z, top, bottom, height, mat, sides = 12) {
  const shape = new THREE.CylinderGeometry(top, bottom, height, sides);
  shape.translate(x, y, z);
  parts.queue(shape, mat);
}

function boardMaterial(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return mistMaterial(new THREE.MeshBasicMaterial({ map }));
}

function face(parts, x, y, z, w, h, yaw, material) {
  const mesh = new THREE.PlaneGeometry(w, h);
  mesh.rotateY(yaw);
  mesh.translate(x, y, z);
  parts.queue(mesh, material);
}

export function pedestrianCorners(site, model, parts, m, kit) {
  const anchors=[];
  for (const index of [1,5]) {
    const cross = site.crosswalks[index];
    for (const [pos, target] of [[cross[0], cross.at(-1)], [cross.at(-1), cross[0]]]) {
      const dx = target[0] - pos[0], dz = target[1] - pos[1];
      const distance = Math.hypot(dx, dz);
      const ux = dx / distance, uz = dz / distance;
      const [x, z] = pos;
      const yaw = Math.atan2(ux, uz);
      if (index !== 1 || pos !== cross[0]) {
        const rampY = (px, pz) => {
          const behind = -((px - x) * ux + (pz - z) * uz);
          const surface = model.terrain(px, pz) + 0.065 + THREE.MathUtils.clamp(behind - 0.40, 0, 1) * 0.055;
          return surface;
        };
        const landing = new THREE.PlaneGeometry(1.72, 1.60, 5, 6);
        landing.rotateX(-Math.PI / 2);
        landing.rotateY(yaw);
        landing.translate(x - ux*0.81, 0, z - uz*0.81);
        const landingVertices = landing.getAttribute('position');
        for (let i = 0; i < landingVertices.count; i++) {
          landingVertices.setY(i, rampY(landingVertices.getX(i), landingVertices.getZ(i)) - 0.009);
        }
        landing.computeVertexNormals();
        parts.queue(landing, m.walk);
        const pad = new THREE.PlaneGeometry(1.56, 0.61, 5, 3);
        pad.rotateX(-Math.PI / 2);
        pad.rotateY(yaw);
        pad.translate(x - ux*0.29, 0, z - uz*0.29);
        const vertices = pad.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) vertices.setY(i, rampY(vertices.getX(i), vertices.getZ(i)));
        pad.computeVertexNormals();
        parts.queue(pad, m.tactile);
        const domes = new THREE.BufferGeometry();
        const points = [], uv = [];
        for (let across = -0.72; across <= 0.73; across += 0.060) {
          for (let along = -0.55; along <= -0.04; along += 0.060) {
            const px = x + uz*across + ux*along, pz = z - ux*across + uz*along;
            const y = rampY(px, pz);
            for (let side = 0; side < 6; side++) {
              const a = side * Math.PI / 3, b = (side + 1) * Math.PI / 3;
              const ax = Math.cos(a), az = Math.sin(a), bx = Math.cos(b), bz = Math.sin(b);
              const rimA = [px + ax * 0.012, y, pz + az * 0.012];
              const rimB = [px + bx * 0.012, y, pz + bz * 0.012];
              const topA = [px + ax * 0.007, y + 0.005, pz + az * 0.007];
              const topB = [px + bx * 0.007, y + 0.005, pz + bz * 0.007];
              points.push(...rimB, ...rimA, ...topA, ...rimB, ...topA, ...topB, ...topB, ...topA, px, y + 0.005, pz);
              uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0.5, 1);
            }
          }
        }
        domes.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
        domes.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        domes.computeVertexNormals();
        parts.queue(domes, m.tactileHighlight);

      }
      const px = x + uz * 1.16 - ux * 0.67, pz = z - ux * 1.16 - uz * 0.67;
      anchors.push(addPedestrianSignal(parts,kit,model,px,pz,yaw));
    }
  }
  return anchors;
}

export function parkFurniture(model, parts, m, kit) {
  const { box } = parts;
  const obstacles = [];
  const solid = (x, z, radius) => obstacles.push({ x, z, radius });
  const signX = -0.12, signZ = 63.4;
  const signY = model.terrain(signX, signZ);
  const rules = boardMaterial(640, 378, ctx => {
    ctx.fillStyle = '#e3e0cd'; ctx.fillRect(0, 0, 640, 378);
    ctx.fillStyle = '#355442'; ctx.fillRect(0, 0, 640, 109);
    ctx.fillStyle = '#f0eee1'; ctx.font = 'bold 52px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(placeNames.park, 320, 72);
    ctx.fillStyle = '#26342d'; ctx.font = 'bold 36px Arial';
    ctx.fillText('SHARED-USE TRAIL', 320, 169);
    ctx.font = '34px Arial';
    ctx.fillText('Keep dogs leashed', 320, 231);
    ctx.fillText('Pick up after your dog', 320, 282);
    ctx.font = '29px Arial';
    ctx.fillText('Picnic shelter  ↖', 320, 339);
    ctx.strokeStyle = '#355442'; ctx.lineWidth = 7; ctx.strokeRect(7, 7, 626, 364);
  });
  for (const dx of [-0.48, 0.48]) {
    box(signX + dx, signY + 0.87, signZ - 0.07, 0.09, 1.74, 0.095, m.wood);
    solid(signX + dx, signZ - 0.07, 0.17);
  }
  box(signX, signY + 1.44, signZ, 1.35, 0.80, 0.065, m.wood);
  face(parts, signX, signY + 1.44, signZ + 0.035, 1.32, 0.78, 0, rules);
  const bagX = signX - 1.07;
  const bagY = model.terrain(bagX, signZ);
  metalCylinder(parts, bagX, bagY + 0.57, signZ, 0.035, 0.041, 1.14, m.iron);
  box(bagX, bagY + 1.13, signZ, 0.29, 0.33, 0.19, m.sign);
  box(bagX, bagY + 1.04, signZ + 0.098, 0.18, 0.041, 0.023, m.black);
  solid(bagX, signZ, 0.21);

  for (const [x,z] of [[-0.58,53.7],[-1.46,112.3]]) {
    setFixture(parts,kit.bench,x,model.groundFoot(x,z),z,Math.PI/2);
    for (const offset of [-0.67,0,0.67]) solid(x,z+offset,0.28);
  }
  const [sx,sz]=picnicShelter;
  const corners=[[-2.57,-2.14],[-2.57,2.14],[2.57,-2.14],[2.57,2.14]];
  const floor=Math.max(...corners.map(([x,z])=>model.groundFoot(sx+x,sz+z)))+0.02;
  setFixture(parts,kit.shelter,sx,floor,sz);
  for (const [x,z] of corners) solid(sx+x,sz+z,0.25);
  for (const offset of [-1.34,1.34]) {
    setFixture(parts,kit.table,sx+offset,floor+0.012,sz,Math.PI/2);
    for (const z of [-0.68,0,0.68]) solid(sx+offset,sz+z,0.54);
  }
  const gx=sx+4.34,gz=sz+1.66;
  setFixture(parts,kit.grill,gx,model.groundFoot(gx,gz),gz,0.13);
  solid(gx,gz,0.26);
  return { obstacles, shelter: [sx, sz] };
}
