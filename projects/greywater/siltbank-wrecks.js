import * as T from 'three';
import { contactShadow } from '../../parts/midwest-town/house-weathering.js';
import { siltbankBlaze } from './siltbank-blaze.js';

export function siltbankWrecks(scene,crossing,furnish) {
  const root=new T.Group();
  root.name='Siltbank wreck and fire';
  scene.add(root);
  const wrecks=[
    {type:'pickup',x:263.7,z:11.9,yaw:1.19,width:4.9,depth:2.03,tilt:-.19},
    {type:'serviceCar',x:257.5,z:12.4,yaw:-1.13,width:4.65,depth:1.82,tilt:.23},
  ];
  const stain=contactShadow();
  for (const wreck of wrecks) {
    const {type,x,z,yaw,width,depth,tilt}=wreck;
    const y=crossing.outdoorFloor(x,z);
    const {root:car}=furnish(type,root,x,y,z,width,depth,yaw,true);
    car.name=type==='pickup'?'Burned pickup':'Abandoned wagon';
    car.children[0].rotation.z=tilt;
    car.position.y+=y+.022-new T.Box3().setFromObject(car).min.y;
    car.traverse(mesh=>{
      if (!mesh.isMesh) return;
      const darken=material=>{
        const surface=material.clone();
        surface.color.multiply(new T.Color(type==='pickup'?'#4f463b':'#716651'));
        surface.roughness=Math.max(surface.roughness??0,.83);
        return surface;
      };
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(darken):darken(mesh.material);
    });
    const footprint=new T.Mesh(new T.PlaneGeometry(width*.96,depth*1.15,5,5).rotateX(-Math.PI/2),stain);
    const points=footprint.geometry.attributes.position;
    for (let i=0;i<points.count;i++) {
      const px=x+points.getX(i), pz=z+points.getZ(i);
      points.setXYZ(i,px,crossing.outdoorFloor(px,pz)+.025,pz);
    }
    root.add(footprint);
  }
  const blaze=siltbankBlaze(scene,root,crossing,furnish);

  return {
    audibleAt(player) {
      return Math.max(0,1-Math.hypot(player.x-blaze.x,player.y-blaze.y,player.z-blaze.z)/32);
    },
    blocks(x,y,z) {
      return (Math.abs(y-blaze.y)<2 && Math.hypot(x-blaze.x,z-blaze.z)<2.25) ||
        wrecks.some(wreck=>Math.abs(x-wreck.x)<wreck.width/2+.17 &&
        Math.abs(z-wreck.z)<wreck.depth/2+.23 && Math.abs(y-crossing.outdoorFloor(wreck.x,wreck.z))<1.4);
    },
    update(player,seconds,daylight) {
      root.visible=Math.hypot(player.x-234,player.z-15)<154;
      if (root.visible) blaze.update(player,seconds,daylight);
    },
  };
}
