import * as THREE from 'three';

// A tileable linear data texture that breaks up materials which would otherwise have one roughness everywhere.
// R: fine grain for bumpMap. G: roughness in 0.62–1.0 (three samples roughnessMap.g). B: broad blotches.
let shared;
export function microDetail(size = 256) {
  if (shared) return shared;
  let seed = 7;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const lattice = cells => Float32Array.from({ length: cells * cells }, random);
  const sample = (grid, cells, x, y) => {
    const fx = x * cells / size, fy = y * cells / size;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const at = (i, j) => grid[((j % cells + cells) % cells) * cells + ((i % cells + cells) % cells)];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(ix, iy), at(ix + 1, iy), tx),
      THREE.MathUtils.lerp(at(ix, iy + 1), at(ix + 1, iy + 1), tx), ty);
  };
  const octaves = [[64, 0.5], [32, 0.3], [16, 0.2]].map(([cells, weight]) => [lattice(cells), cells, weight]);
  const broad = [[8, 0.6], [4, 0.4]].map(([cells, weight]) => [lattice(cells), cells, weight]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let fine = 0, blot = 0;
    for (const [grid, cells, weight] of octaves) fine += sample(grid, cells, x, y) * weight;
    for (const [grid, cells, weight] of broad) blot += sample(grid, cells, x, y) * weight;
    const i = (y * size + x) * 4;
    data[i] = fine * 255;
    data[i + 1] = (0.62 + 0.38 * THREE.MathUtils.clamp(fine * 0.55 + blot * 0.6 - 0.05, 0, 1)) * 255;
    data[i + 2] = blot * 255;
    data[i + 3] = 255;
  }
  shared = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  shared.colorSpace = THREE.NoColorSpace;
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
  shared.magFilter = THREE.LinearFilter;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.generateMipmaps = true;
  shared.anisotropy = 4;
  shared.needsUpdate = true;
  return shared;
}
