import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { facade } from '../cartagena/src/building-wfc.js';
import * as worldgen from '../../parts/worldgen.js';
import { material } from './buildings.js';

export async function colonialFinishes(palette) {
  const loader = new T.TextureLoader();
  const [plaster,clay,cobble,kit,{scene}] = await Promise.all([
    'plaster-rough','roof-tile-clay','cobble-granite',
  ].map(name=>loader.loadAsync(new URL(`../cartagena/textures/${name}-albedo.jpg`,import.meta.url).href)).concat([
    fetch(new URL('../cartagena/out/cartagena-tiles.json',import.meta.url)).then(response=>{
      if (!response.ok) throw Error('Cartagena facade catalog unavailable');
      return response.json();
    }),
    new GLTFLoader().loadAsync(new URL('../cartagena/out/cartagena-kit-lo.glb',import.meta.url).href),
  ]));
  for (const map of [plaster,clay,cobble]) {
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.userData.shared = true;
  }
  const siding = ['#d9ad69','#a8c0b7','#d68b71','#e4d1a0'].map(color=>material(color,.92,{map:plaster}));
  const colonia = {...palette,siding,gable:siding,clay:material('#c2886c',.95,{map:clay}),
    doorWood:material('#396058',.85),wood:material('#795e41',.92)};
  const street = material('#93897e',.89,{map:cobble});
  const modules = new Map();
  scene.traverse(mesh=>{
    if (mesh.name) modules.set(mesh.name,mesh);
    if (!mesh.isMesh) return;
    mesh.geometry.userData.shared = true;
    for (const mat of [mesh.material].flat()) mat.userData.shared = true;
  });
  return {colonia,street,kit,modules};
}

export function addColonialFacade(lot, building, pack) {
  if (lot.infill) return;
  const uppers = lot.floors-1;
  if (!uppers) return;
  const {rows} = facade({seed:lot.seed,bays:3,uppers,kit:pack.kit,worldgen});
  const heightScale = 3/pack.kit.heights.upper;
  const siding = pack.colonia.siding[Math.floor(lot.tint*pack.colonia.siding.length)];
  const bay = lot.width/3;
  for (const [level,row] of rows.slice(1,uppers+1).entries()) {
    for (const [i,id] of row.entries()) {
      const template = pack.modules.get(id);
      if (!template) continue;
      const bayMesh = template.clone(true);
      bayMesh.position.set(lot.width/2-i*bay,3+level*3,-lot.depth/2-.145);
      bayMesh.scale.set(bay/pack.kit.bay,heightScale,1);
      bayMesh.rotation.y = Math.PI;
      bayMesh.traverse(mesh=>{
        if (!mesh.isMesh) return;
        const tint = mat=>mat.name==='paint'?siding:mat.name==='accent'?pack.colonia.doorWood:mat;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(tint) : tint(mesh.material);
      });
      building.root.add(bayMesh);
    }
  }
}
