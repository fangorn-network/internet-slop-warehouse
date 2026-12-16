import { ShaderChunk } from 'three';
import { Animal } from '../../parts/upstream/threejs-procedural-animals/src/animal.js';
import { readBake } from '../../parts/upstream/threejs-procedural-animals/src/bake.js';
import dog from '../../parts/upstream/threejs-procedural-animals/src/species/dog/index.js';
import wolf from '../../parts/upstream/threejs-procedural-animals/src/species/wolf/index.js';
import crow from '../../parts/upstream/threejs-procedural-animals/src/species/crow/index.js';

const individuals={
  kennel:[dog,'./assets/animals/kennel-dog.animal'],
  ditch:[dog,'./assets/animals/siltbank-dog.animal'],
  shepherd:[dog,'./assets/animals/siltbank-shepherd.animal'],
  greyWolf:[wolf,'./assets/animals/grey-wolf.animal'],
  blackWolf:[wolf,'./assets/animals/black-wolf.animal'],
  crow:[crow,'./assets/animals/siltbank-crow.animal'],
};
const pending=new Map();

function adaptLighting(animal) {
  // The vendored shaders also target versions newer than Greywater’s Three r170.
  const {base,shells,fins,membrane,eyes}=animal.render.materials;
  if (!ShaderChunk.lights_pars_begin.includes('NUM_SUN_LIGHTS')) {
    for (const material of [base,shells,fins,membrane,...eyes]) {
      material.defines={...material.defines,NUM_SUN_LIGHTS:0,NUM_SUN_LIGHT_SHADOWS:0};
    }
  }
  if (!ShaderChunk.lights_physical_pars_fragment.includes('diffuseContribution')) {
    for (const material of eyes) {
      const compile=material.onBeforeCompile;
      material.onBeforeCompile=function(shader,renderer) {
        compile.call(this,shader,renderer);
        shader.fragmentShader=shader.fragmentShader
          .replaceAll('material.diffuseContribution','material.diffuseColor')
          .replaceAll('material.specularColorBlended','material.specularColor');
      };
    }
  }
}
async function wildlifeBytes(response) {
  const bytes=await response.arrayBuffer();
  if (new Uint8Array(bytes,0,1)[0]!==0x7b) return bytes;
  const {format,data}=JSON.parse(new TextDecoder().decode(bytes));
  if (format!=='greywater-animal/gzip' || typeof data!=='string') throw Error('Unknown wildlife asset format');
  const compressed=Uint8Array.from(atob(data),char=>char.charCodeAt(0));
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export async function loadAnimal(key,options) {
  const [species,asset]=individuals[key];
  if (!pending.has(key)) {
    pending.set(key,fetch(new URL(asset,import.meta.url)).then(response=>{
      if (!response.ok) throw Error(`Could not load ${key} wildlife`);
      return wildlifeBytes(response);
    }).then(readBake).catch(error=>{
      pending.delete(key);
      throw error;
    }));
  }
  const data=await pending.get(key);
  const animal=new Animal(species,data,{castShadow:false,...options});
  adaptLighting(animal);
  return animal;
}
