import * as T from 'three';
import { material } from './buildings.js';

export function townPalette(atlas,scans,concreteMaps) {
  const scanned=(color,scan)=>{
    const mat=material(color,.94,scan.maps);
    mat.userData={tileSize:scan.tileSize,facadeScan:true};
    return mat;
  };
  const siding=['#d9dfd2','#e3dfd4','#c6d2d2','#e2cfc3'].map(color=>scanned(color,scans.lap));
  const concrete=material('#c2beb4',.96,concreteMaps);
  concrete.userData.tileSize=[2.5,2.5];
  return {
    siding,gable:siding.map(m=>{const d=m.clone();d.side=T.DoubleSide;return d;}),
    masonry:{
      red:scanned('#dfd5ca',scans.brick),brown:scanned('#baae9e',scans.brick),
      ochre:scanned('#ddc09a',scans.brick),cream:scanned('#beb6a7',scans.stucco),
    },
    roofing:scanned('#a49d94',scans.shingle),
    castWall:scanned('#c1b9aa',scans.block),
    red:material('#6a3c32'),green:material('#3c5449'),steel:atlas.steel,concrete,wood:atlas.wood,
    trim:material('#b5b0a0'),plaster:scanned('#b2ad9c',scans.stucco),rubber:material('#4f4b43'),dark:material('#323b38'),
    glass:material('#9aaeb0',.19,{transparent:true,opacity:.21,depthWrite:false}),
    warm:material('#e0d2ac',.67,{emissive:'#ebd8b5',emissiveIntensity:.48}),
    aluminum:material('#727971',.46,{metalness:.37}),
    doorWood:material('#514a3a',.78), serviceDoor:material('#4c5550',.76),
    hardware:material('#9c9c8c',.38,{metalness:.56}),
    doorGlass:material('#b4c9bc',.15,{transparent:true,opacity:.30,depthWrite:false}),
    darkGlass:material('#283632',.26),
  };
}
