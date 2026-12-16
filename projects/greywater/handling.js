import * as T from 'three';
import { banks, strokes } from './plan.js';
import { attach, createWorld } from '../../parts/physics-world.js';

export async function createHandling(scene, camera, homes, { surfaces, cars }) {
  const world=await createWorld();
  const { raw,rapier:R }=world;
  const fixed=raw.createRigidBody(R.RigidBodyDesc.fixed());
  const position=new T.Vector3(), scale=new T.Vector3(), rotation=new T.Quaternion();
  function cuboid(w,h,d,p,q) {
    const shape=R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(p.x,p.y,p.z);
    if(q)shape.setRotation(q);
    raw.createCollider(shape.setFriction(.66),fixed);
  }
  // Leave a real gap between the banks. The road and curb collision comes
  // from the drawn road meshes, including the deck and its raised sidewalk.
  const [west,east]=banks;
  cuboid(west+140,.25,160,new T.Vector3((west-140)/2,-.170,0));
  cuboid(170-east,.25,160,new T.Vector3((east+170)/2,-.170,0));
  cuboid(east-west,.22,160,new T.Vector3((west+east)/2,-2.20,0));
  for (const surface of surfaces) attach(surface,{world,body:'fixed',shape:'mesh',friction:.72});
  // Provide a solid under the thin upper pavement mesh. Rapier's triangle
  // contacts alone can let a small spinning hull catch or cross a triangle seam.
  for (const stroke of strokes) {
    const angle=stroke.heading;
    const center=new T.Vector3(
      stroke.x+Math.cos(angle)*stroke.length/2,-.18,-stroke.y-Math.sin(angle)*stroke.length/2,
    );
    rotation.setFromAxisAngle(new T.Vector3(0,1,0),angle);
    cuboid(stroke.length,.37,stroke.cls==='collector'?10.20:6.50,center,rotation);
  }
  for (const car of cars) cuboid(car.halfLength*2,car.height,car.halfWidth*2,new T.Vector3(car.x,car.height/2+.012,car.z));
  for(const home of homes) {
    const movableDoors=new Set(home.doors.map(door=>door.pivot));
    function shell(group) {
      for(const object of group.children) {
        if(movableDoors.has(object))continue;
        if(object.userData.birchBox){
          object.matrixWorld.decompose(position,rotation,scale);
          cuboid(scale.x,scale.y,scale.z,position,rotation);
        } else if(object.isGroup&&object.userData.birchAssembly) shell(object);
      }
    }
    home.root.updateWorldMatrix(true,true);
    shell(home.root);
    for(const prop of home.fixedProps)attach(prop,{world,body:'fixed',shape:'mesh'});
    for(const {pivot,len,height} of home.doors){
      const proxy=new T.Mesh(new T.BoxGeometry(len,height,.066));
      proxy.position.set(len/2,height/2,0);
      pivot.add(proxy);
      proxy.visible=false;
      attach(proxy,{world,body:'kinematic'});
    }
  }

  const loose=new Map();
  let held=null;
  function grab(item) {
    loose.get(item)?.dispose();
    loose.delete(item);
    camera.add(item.root);
    item.root.position.set(.24,-.30,-.57);
    item.root.rotation.set(.04,-.22,-.08);
    held=item;
  }
  function release(throwing) {
    if(!held)return false;
    const item=held;
    const velocity=camera.getWorldDirection(new T.Vector3()).multiplyScalar(throwing?5.5:.19);
    if(throwing)velocity.y+=.82;
    camera.updateWorldMatrix(true,true);
    const hand=item.root.getWorldPosition(new T.Vector3());
    const eye=camera.getWorldPosition(new T.Vector3());
    const toward=hand.clone().sub(eye);
    const obstruction=world.raycast(eye,toward,toward.length()+.08);
    if(obstruction){
      // Pull the release point back before the contacted wall, car or road.
      const safe=Math.max(.04,obstruction.distance-(item.clearance??.16));
      hand.copy(eye).add(toward.normalize().multiplyScalar(safe));
    }
    scene.attach(item.root);
    item.root.position.copy(hand);
    const body=activate(item);
    body.velocity(velocity.toArray());
    if(throwing)body.body.setAngvel({x:2.9,y:.7,z:1.4},true);
    held=null;
    return true;
  }
  function activate(item) {
    const body=attach(item.root,{world,shape:'hull',mass:item.mass,friction:.65,restitution:.23,damping:1.1,settle:5,ccd:true});
    loose.set(item,body);
    return body;
  }
  function stir(x,z,radius,strength) {
    if(strength<=0)return;
    for(const [item,body] of loose){
      const p=item.root.position, dx=x-p.x, dz=z-p.z, d=Math.hypot(dx,dz);
      if(d<.1||d>=radius||p.y<-.5||p.y>2.2)continue;
      const scale=(1-d/radius)*strength*item.mass;
      body.impulse([dx/d*scale,.11*scale,dz/d*scale]);
    }
  }
  return {
    get held(){return held;}, grab, drop:()=>release(false), throw:()=>release(true),
    update:dt=>world.update(dt), activate, stir,
    surfaceY(x,z){
      const hit=raw.castRayAndGetNormal(new R.Ray({x,y:10,z},{x:0,y:-1,z:0}),20,true,R.QueryFilterFlags.EXCLUDE_DYNAMIC);
      return hit?10-(hit.timeOfImpact??hit.toi):undefined;
    },
  };
}
