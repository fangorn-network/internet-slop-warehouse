import { loadAsphalt } from '../../parts/midwest-town/road-decals.js';

let finishes;
export function facadeScans() {
  return finishes ??= Promise.all([
    loadFacade([1.6,1.6],
      './assets/facades/weathered-plank-siding-color.jpg',
      './assets/facades/weathered-plank-siding-normal.jpg',
      './assets/facades/weathered-plank-siding-roughness.jpg'),
    loadFacade([2,2],
      './assets/facades/brick-wall-09-color.jpg',
      './assets/facades/brick-wall-09-normal.jpg',
      './assets/facades/brick-wall-09-roughness.jpg'),
    loadFacade([2.3,2.3],
      './assets/facades/concrete-slab-wall-color.jpg',
      './assets/facades/concrete-slab-wall-normal.jpg',
      './assets/facades/concrete-slab-wall-roughness.jpg'),
    loadFacade([3,3],
      './assets/facades/roof-slates-03-color.jpg',
      './assets/facades/roof-slates-03-normal.jpg',
      './assets/facades/roof-slates-03-roughness.jpg'),
    loadFacade([2,2],
      '../../parts/haven/cartagena/ph-white-plaster-02-color.jpg',
      '../../parts/haven/cartagena/ph-white-plaster-02-normal.jpg',
      '../../parts/haven/cartagena/ph-white-plaster-02-orm.jpg'),
  ]).then(([lap,brick,block,shingle,stucco])=>({lap,wideLap:lap,brick,block,shingle,stucco}));
}

async function loadFacade(tileSize,...paths) {
  const maps=await loadAsphalt(paths.map(path=>new URL(path,import.meta.url).href));
  for (const texture of [maps.map,maps.normalMap,maps.roughnessMap]) {
    texture.repeat.set(1,1);
    texture.userData.shared=true;
  }
  return {maps,tileSize};
}

// Adjacent wall strips and their trim share one metric origin.
export function facadeUV(geometry,material,x,y,z) {
  const {position,normal,uv}=geometry.attributes, [width,height]=material.userData.tileSize;
  for (let i=0;i<uv.count;i++) {
    const side=Math.abs(normal.getX(i))>.5, top=Math.abs(normal.getY(i))>.5;
    const u=side?position.getZ(i)+z:position.getX(i)+x;
    const v=top?position.getZ(i)+z:position.getY(i)+y;
    uv.setXY(i,u/width,v/height);
  }
  return geometry;
}
