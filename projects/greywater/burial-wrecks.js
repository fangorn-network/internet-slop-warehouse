import * as T from 'three';
import { fireEffect } from './siltbank-blaze.js';
import { underpassDebris, groundShadow } from './burial-props.js';

const distance=(x,z,p)=>Math.hypot(x-p.x,z-p.z);

export function burialWrecks(scene,crossing,{pickup,sedan,covered,can,rubble,oxidized}) {
  const road=(x,z)=>crossing.drive(x,z)??crossing.outdoorFloor(x,z);
  const locations=[
    {x:343.9,z:6.65,yaw:1.32,tilt:-.11,model:pickup,color:'#544135',burning:true},
    {x:324.1,z:5.9,yaw:1.21,tilt:.08,model:sedan,color:'#665750'},
    {x:304.8,z:-3.33,yaw:-1.97,tilt:-.07,model:covered,color:'#837972'},
  ];
  let blaze;
  for (const site of locations) {
    site.y=road(site.x,site.z);
    const root=new T.Group(), car=site.model.clone(true);
    root.position.set(site.x,site.y,site.z);
    root.name=site.burning?'Burning pickup at the bridge approach':'Abandoned car';
    scene.add(root);
    const body=new T.Box3().setFromObject(car), size=body.getSize(new T.Vector3()), pivot=body.getCenter(new T.Vector3());
    const longest=Math.max(size.x,size.z);
    const fit=4.65/longest;
    const wheelBase=new T.Group();
    car.position.set(-pivot.x*fit,-body.min.y*fit,-pivot.z*fit);
    car.scale.setScalar(fit);
    car.traverse(part=>{
      if (!part.isMesh) return;
      part.material=[part.material].flat().map(mat=>{
        const worn=mat.clone();
        worn.color?.multiply(new T.Color(site.color));
        if(worn.name.includes('body_pbr') && site.burning) {
          worn.map=oxidized;
          worn.color.set('#a0866c');
        }
        if ('roughness' in worn) worn.roughness=.91;
        if ('metalness' in worn) worn.metalness=Math.min(worn.metalness,.19);
        return worn;
      });
      if (part.material.length===1) part.material=part.material[0];
    });
    wheelBase.rotation.set(0,site.yaw+(size.x>size.z?Math.PI/2:0),site.tilt);
    wheelBase.add(car);root.add(wheelBase);
    const shadow=groundShadow(4.9,2.4);
    shadow.rotation.z=site.yaw;
    shadow.position.set(site.x,site.y+.052,site.z);
    scene.add(shadow);
    scene.add(underpassDebris(road,site.x-1.8,site.z,rubble));
    if (site.burning) {
      const plume=new T.Group();
      plume.name='Engine fire and drifting smoke';
      plume.position.set(site.x+1.15,site.y+.45,site.z+.03);
      scene.add(plume);
      blaze=fireEffect(scene,plume,{width:4.7,height:7.9});
    }
  }
  const parkFloor=(x,z)=>crossing.outdoorFloor(x,z);
  for (const [x,z] of [[350.3,-29.2],[344.6,59.9],[331.4,63.5],[353.3,23.8]]) {
    scene.add(underpassDebris(parkFloor,x,z,rubble));
    for (const [i,offset] of [0,.44,-.73].entries()) {
      const litter=can.clone(true);
      litter.position.set(x+offset,parkFloor(x+offset,z)+.072,z+i*.24);
      litter.rotation.set(.49+i*.33,.32+i,1.22);
      scene.add(litter);
    }
  }
  return {
    blaze,
    update(player,time){blaze.update(player,time,.6);},
    audibleAt(player){return Math.max(0,1-Math.hypot(player.x-blaze.x,player.y-blaze.y,player.z-blaze.z)/37);},
    blocks(x,y,z) {
      return locations.some(site=>{
        if (Math.abs(y-site.y)>1.3 || distance(x,z,site)>2.55) return false;
        const dx=x-site.x,dz=z-site.z;
        const sin=Math.sin(site.yaw),cos=Math.cos(site.yaw);
        return Math.abs(dx*sin+dz*cos)<2.32 && Math.abs(dx*cos-dz*sin)<1.06;
      });
    },
  };
}
