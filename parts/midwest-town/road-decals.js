// SPDX-License-Identifier: MIT
import * as THREE from 'three';

export function roadDecals({ x, z, width, depth }, { seed = 314, seams = [], patches = [], resolution = 3072 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = resolution;
  canvas.height = Math.round(canvas.width * depth / width);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / depth);
  ctx.translate(-x, -z);
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  function seam(points, color, size) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [i, point] of points.entries()) i ? ctx.lineTo(...point) : ctx.moveTo(...point);
    ctx.stroke();
  }
  function crack(x, z, dx, dz, size) {
    const points = [[x, z]];
    for (let i = 1; i < 12; i++) {
      const t = i / 11;
      const jitter = (random() - 0.5) * 0.31;
      points.push([x + dx * t + jitter, z + dz * t + jitter * 0.82]);
    }
    seam(points, '#222322bb', size);
    seam(points, '#20211fe9', size * 0.54);
    const [bx, bz] = points[4];
    seam([[bx, bz], [bx + 0.37, bz - 0.21], [bx + 0.83, bz - 0.56], [bx + 0.98, bz - 1.14]], '#38352daa', 0.026);
  }
  for (const seam of seams) crack(...seam);
  function patch(px, pz, w, h, hole) {
    ctx.fillStyle = hole ? '#121315' : '#252424ba';
    ctx.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2;
      const offset = 0.74 + random() * 0.28;
      const point = [px + Math.cos(a) * w * offset, pz + Math.sin(a) * h * offset];
      i ? ctx.lineTo(...point) : ctx.moveTo(...point);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = hole ? '#554d3fd2' : '#555048b5';
    ctx.lineWidth = hole ? 0.075 : 0.032;
    ctx.stroke();
    if (hole) {
      ctx.fillStyle = '#7a6a55c8';
      for (let i = 0; i < 35; i++) {
        const a = random() * Math.PI * 2, distance = 0.56 + random() * 0.47;
        ctx.fillRect(px + Math.cos(a) * w * distance, pz + Math.sin(a) * h * distance, 0.035, 0.042);
      }
    }
  }
  for (const item of patches) patch(...item);
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export async function loadAsphalt(urls) {
  const loader = new THREE.TextureLoader();
  const [map, normalMap, roughnessMap] = await Promise.all(urls.map(url => loader.loadAsync(url)));
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map, normalMap, roughnessMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.setScalar(1 / (0.31 * 2));
    texture.anisotropy = 8;
  }
  return { map, normalMap, roughnessMap, normalScale: new THREE.Vector2(0.56, 0.56) };
}

export function attach(_object, {bounds, ...options}) {
  const map = roadDecals(bounds, options);
  return { map, update() {}, dispose() { map.dispose(); } };
}
