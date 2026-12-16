import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mistMaterial } from './river.js';
import { deckFailures } from './deck-condition.js';

const fixtureUrl = file => new URL(`../../../parts/midwest-town/fixtures/${file}`, import.meta.url).href;

function meshParts(root, materials = new Map()) {
  const pieces = [];
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (!materials.has(mesh.material)) {
      const standard = mesh.material.clone();
      standard.envMapIntensity = 0.85;
      // Kit v2 components arrive with baked colour/ORM/normal maps; they carry their own wear.
      if (standard.map) {
        materials.set(mesh.material, mistMaterial(standard));
      } else materials.set(mesh.material, mistMaterial(standard, `
        vec3 p = vMistWorld;
        vec3 grain = floor(p*255.0);
        float speckle = fract(sin(dot(grain,vec3(12.73,19.19,43.72)))*4181.22);
        float oxidation = sin(p.x*2.18+p.y*1.77)*sin(p.y*3.93+p.z*2.31);
        diffuseColor.rgb *= 0.84+speckle*.14+oxidation*.035;
      `));
    }
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const attr of Object.keys(geometry.attributes)) {
      // Baked normal maps were authored against the exported (MikkTSpace) tangents, so keep them.
      if (!['position','normal','uv','tangent'].includes(attr)) geometry.deleteAttribute(attr);
    }
    if (!geometry.hasAttribute('uv')) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count*2),2));
    }
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld));
    pieces.push({geometry,material:materials.get(mesh.material)});
  });
  return pieces;
}

export async function loadRoadFixtures() {
  const loader = new GLTFLoader();
  const [lamp, rubble, log, street, hardwoods, distantHardwoods] = await Promise.all([
    loader.loadAsync(fixtureUrl('roadway-luminaire.glb')),
    loader.loadAsync(fixtureUrl('roadway-debris.glb')),
    loader.loadAsync(fixtureUrl('dead-log-lod.glb')),
    loader.loadAsync(fixtureUrl('street-infrastructure.glb')),
    loader.loadAsync(fixtureUrl('dead-hardwoods.glb')),
    loader.loadAsync(fixtureUrl('dead-hardwoods-far.glb')),

  ]);
  const components = ['mast','arm','head','pedestrian','cabinet','grate','wayfinding','bench','table','grill','shelter','railPost','rail'];
  const nodes=street.scene.children.toSorted((a,b)=>a.position.x-b.position.x);
  const streetMaterials=new Map(), treeMaterials=new Map(), rubbleMaterials=new Map();
  if (nodes.length!==components.length || hardwoods.scene.children.length!==4 || distantHardwoods.scene.children.length!==4) {
    throw new Error('The Blender street-kit component list is incomplete.');
  }
  return {
    street:Object.fromEntries(components.map((key,i)=>[key,meshParts(nodes[i],streetMaterials)])),
    trees:[hardwoods,distantHardwoods].map(asset=>asset.scene.children.toSorted((a,b)=>a.position.x-b.position.x)
      .map(node=>meshParts(node,treeMaterials))),
    lamp: meshParts(lamp.scene),
    rubble: rubble.scene.children.toSorted((a,b)=>a.position.x-b.position.x).map(node=>meshParts(node,rubbleMaterials)),
    log: meshParts(log.scene),
  };
}

export function setFixture(parts, meshes, x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) {
  const transform=new THREE.Matrix4().makeScale(sx,sy,sz).premultiply(new THREE.Matrix4().makeRotationY(yaw));
  transform.setPosition(x,y,z);
  for (const {geometry,material} of meshes) {
    if (parts.instance) parts.instance(geometry,material,transform);
    else parts.queue(geometry.clone(),material,transform);
  }
}

export function setRoadLamp(parts, lamps, x, y, z, across, height) {
  const transform = new THREE.Matrix4().makeScale(1,height/8.31,1);
  if (across < 0) transform.premultiply(new THREE.Matrix4().makeRotationY(Math.PI));
  transform.setPosition(x,y-0.032,z);
  for (const piece of lamps) parts.queue(piece.geometry.clone(),piece.material,transform);
}

export function scatterRoadDebris(parts, kits, model, span) {
  let seed = 41875;
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
  const positions = [[9.2,8.53],[24.3,-8.55],[47.2,5.95],[64.1,-8.46],[96.6,8.56],
    [139.4,8.61],[211.8,-8.39],[283.1,8.54],[351.5,-8.53],[387.1,8.44]];
  const transform = new THREE.Matrix4();
  const axis = new THREE.Vector3(0,1,0);
  for (const [baseX,baseZ] of positions) {
    if (baseX > span - 2) continue;
    for(let i=0;i<5+Math.floor(random()*5);i++) {
      const x=baseX+(random()-0.5)*4.3, z=baseZ+(random()-0.5)*0.83;
      const ratio=i===0?0.92:0.17+random()*0.62;
      const y=model.deckAt(x,z)-0.006;
      transform.compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromAxisAngle(axis,random()*Math.PI*2),
        new THREE.Vector3(ratio,ratio,ratio));
      const lot=kits[(i+Math.round(baseX))%kits.length];
      for (const piece of lot) parts.queue(piece.geometry.clone(),piece.material,transform);
    }
  }
  const rubble=kits[0];
  for (const [cx,cz,l,w] of deckFailures.slice(0,10)) {
    for(let i=0;i<12;i++) {
      const angle=random()*Math.PI*2;
      const distance=0.76+random()*0.48;
      const x=cx+Math.cos(angle)*l*distance,z=cz+Math.sin(angle)*w*distance;
      const ratio=0.04+random()*0.23;
      transform.compose(new THREE.Vector3(x,model.deckAt(x,z)-0.007,z),
        new THREE.Quaternion().setFromAxisAngle(axis,angle),new THREE.Vector3(ratio,ratio,ratio));
      for (const piece of rubble) parts.queue(piece.geometry.clone(),piece.material,transform);
    }
  }
}


export function setFallenLog(parts, pieces, model, x, z, yaw) {
  const bounds = new THREE.Box3();
  for (const {geometry} of pieces) {
    geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox);
  }
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const transform = new THREE.Matrix4().makeRotationY(yaw);
  const longAxis = (size.x>size.z?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1)).transformDirection(transform);
  const half = Math.max(size.x,size.z)*0.47;
  const y1=model.terrain(x-longAxis.x*half,z-longAxis.z*half);
  const y2=model.terrain(x+longAxis.x*half,z+longAxis.z*half);
  const angle=Math.atan2(y2-y1,half*2);
  const tilt = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(longAxis.z,0,-longAxis.x),angle);
  transform.premultiply(tilt).setPosition(x,model.terrain(x,z)-0.025,z);
  transform.multiply(new THREE.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
  for (const {geometry,material} of pieces) parts.queue(geometry.clone(),material,transform);
  return [-0.73,-0.36,0,0.36,0.73].map(t=>({x:x+t*longAxis.x*half,z:z+t*longAxis.z*half,radius:0.34}));
}
