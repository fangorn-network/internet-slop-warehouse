import { loadAsphalt } from '../../parts/midwest-town/road-decals.js';

let roadMaps, trailMaps, concreteMaps;

export function roadAsphalt() {
  return roadMaps ??= loadAsphalt([
    new URL('../../parts/haven/ph-store-asphalt-color.jpg',import.meta.url),
    new URL('../../parts/haven/ph-store-asphalt-normal.jpg',import.meta.url),
    new URL('../../parts/haven/ph-store-asphalt-roughness.jpg',import.meta.url),
  ].map(url=>url.href));
}

export function trailAsphalt() {
  return trailMaps ??= loadAsphalt([
    new URL('./assets/paving/worn-asphalt-color.jpg',import.meta.url),
    new URL('./assets/paving/worn-asphalt-normal.jpg',import.meta.url),
    new URL('./assets/paving/worn-asphalt-roughness.jpg',import.meta.url),
  ].map(url=>url.href));
}

export function brushedConcrete() {
  return concreteMaps ??= loadAsphalt([
    new URL('../../parts/haven/ph-hotel-concrete-color.jpg',import.meta.url),
    new URL('../../parts/haven/ph-hotel-concrete-normal.jpg',import.meta.url),
    new URL('../../parts/haven/ph-hotel-concrete-roughness.jpg',import.meta.url),
  ].map(url=>url.href)).then(maps=>{
    for (const texture of [maps.map,maps.normalMap,maps.roughnessMap]) texture.repeat.set(1,1);
    return maps;
  });
}
