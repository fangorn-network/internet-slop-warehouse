import { buildSync } from '../../parts/upstream/threejs-procedural-animals/src/core/build/pipeline.js';
import { writeBake,readBake } from '../../parts/upstream/threejs-procedural-animals/src/bake.js';
import { Animal } from '../../parts/upstream/threejs-procedural-animals/src/animal.js';
import dog from '../../parts/upstream/threejs-procedural-animals/src/species/dog/index.js';
import wolf from '../../parts/upstream/threejs-procedural-animals/src/species/wolf/index.js';
import crow from '../../parts/upstream/threejs-procedural-animals/src/species/crow/index.js';
import { mkdirSync,writeFileSync } from 'node:fs';

const output=new URL('./assets/animals/',import.meta.url);
mkdirSync(output,{recursive:true});

for (const [name,species,variant,seed,quality,sex] of [
  ['kennel-dog',dog,'shepherd',46,'medium','female'],
  ['siltbank-dog',dog,'retriever',713,'low','male'],
  ['siltbank-shepherd',dog,'shepherd',386,'low','male'],
  ['grey-wolf',wolf,'grey',87,'low','female'],
  ['black-wolf',wolf,'black',215,'low','male'],
  ['siltbank-crow',crow,'american',111,'crowd','female'],
]) {
  const bake=writeBake(buildSync(species,{variant,seed,quality,sex,age:'adult'}));
  const data=readBake(bake), actor=new Animal(species,data,{});
  actor.move({speed:2,heading:.3});
  for (let frame=0;frame<30;frame++) actor.update(1/60);
  if (!actor.render.skeleton.bones.every(bone=>bone.matrixWorld.elements.every(Number.isFinite))) throw Error(name);
  actor.dispose();
  writeFileSync(new URL(name+'.animal',output),new Uint8Array(bake));
  console.log(name, data.nV, bake.byteLength);
}
