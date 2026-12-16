import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const shell=new T.MeshStandardMaterial({color:0x3d3c39,roughness:.71});
const bezel=new T.MeshStandardMaterial({color:0x171a1a,roughness:.82});
const control=new T.MeshStandardMaterial({color:0x95978d,roughness:.52,metalness:.38});
const glass=new T.MeshPhysicalMaterial({color:0x384449,roughness:.27,clearcoat:.76,clearcoatRoughness:.18});
const groove=new T.MeshStandardMaterial({color:0x121717,roughness:.84});
const shared=resource=>{resource.userData.shared=true;return resource;};
const cubes=new Map();
for (const mat of [shell,bezel,control,glass,groove]) shared(mat);

function box(width,height,depth,radius) {
  const key=[width,height,depth,radius].join('/');
  if (!cubes.has(key)) cubes.set(key,shared(new RoundedBoxGeometry(width,height,depth,2,radius)));
  return cubes.get(key);
}

const screen=shared(new T.PlaneGeometry(.374,.273,24,18));
const dots=screen.attributes.position;
for (let i=0;i<dots.count;i++) {
  const u=dots.getX(i)/.187, v=dots.getY(i)/.1365;
  dots.setXYZ(i,.187*u*Math.sqrt(1-.13*v*v),.1365*v*Math.sqrt(1-.09*u*u),.023*(1-u*u*.55-v*v*.45));
}
screen.computeVertexNormals();
const dial=shared(new T.CylinderGeometry(.014,.014,.014,14).rotateX(Math.PI/2));

export function portableCRT() {
  const panel=new T.Group();
  panel.name='Portable CRT television';
  function piece(geometry,material,x,y,z) {
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.receiveShadow=true;
    panel.add(mesh);
  }
  piece(box(.492,.376,.32,.029),shell,0,.211,-.018);
  piece(box(.43,.31,.123,.034),shell,-.012,.21,-.181);
  piece(box(.484,.350,.049,.019),bezel,0,.211,.147);
  piece(box(.397,.293,.018,.009),shell,-.027,.221,.173);
  piece(screen,glass,-.027,.221,.18);
  for (let i=0;i<8;i++) piece(box(.039,.005,.003,.001),groove,.196,.125+i*.011,.172);
  for (const y of [.26,.304]) piece(dial,control,.194,y,.176);
  for (let i=0;i<9;i++) {
    piece(box(.012,.003,.119,.001),groove,-.12+i*.028,.40,-.059);
  }
  for (const side of [-1,1]) {
    for (const z of [-.103,.098]) piece(box(.075,.028,.05,.009),bezel,side*.171,.016,z);
  }
  piece(box(.055,.030,.01,.003),control,.126,.134,-.248);
  return panel;
}
