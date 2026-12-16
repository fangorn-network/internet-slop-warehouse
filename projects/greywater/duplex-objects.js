import * as T from 'three';
import { attach, createWorld } from '../../parts/physics-world.js';
import { hash, rng } from '../../parts/worldgen.js';
import { portableCRT } from '../../parts/portable-crt.js';
import { duplexPower } from './duplex-power.js';

const bottleShape=new T.LatheGeometry([
  [.037,-.126],[.047,-.117],[.047,.047],[.042,.066],[.022,.084],[.017,.099],
  [.017,.122],[.022,.124],[.022,.135],[.013,.136],[.013,.116],
].map(([x,y])=>new T.Vector2(x,y)),16);
const boxShape=new T.BoxGeometry(1,1,1);
const bottleMats={amber:0x634124,green:0x344633};
const props={
  book:{name:'Book',mass:.37,shape:'box'},
  mug:{name:'Ceramic mug',mass:.33},
  kettle:{name:'Kettle',mass:1.2},
  tableLamp:{name:'Table lamp',mass:1.45},
  stool:{name:'Stool',mass:3.8},
  crate:{name:'Wooden crate',mass:6.2,shape:'box'},
  crt:{name:'CRT television',mass:15,shape:'box'},
};
const surface=new T.MeshBasicMaterial();
const validPose = value => Array.isArray(value) && value.length===7 && value.every(Number.isFinite);

export function duplexObjects(seed,scene,furnish,onBreak) {
  const key=`greywater/duplex-objects/${seed}/1`;
  let changes={};
  try { changes=JSON.parse(sessionStorage.getItem(key)) ?? {}; } catch {}
  const save=()=>{try { sessionStorage.setItem(key,JSON.stringify(changes)); } catch {}};
  const power=duplexPower(scene,changes,save);
  const objects=new Map(), pending=new Set(), fixed=[];
  let world, request, active, holding, fault=false;
  const viewDirection=new T.Vector3();
  const bottleRadius=.137;
  const upright=new T.Quaternion();
  let sweepShape;
  function castBottle(origin,delta,row) {
    const hit=world.raw.castShape(origin,upright,delta,sweepShape,.002,1,true,
      world.rapier.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,row.body.collider);
    let fraction=hit?.time_of_impact??Infinity;
    // The shell's colliders are also a continuous barrier, even when the
    // physics query pipeline has yet to process a newly streamed block.
    for (const bounds of fixed) {
      let enter=0,leave=1;
      for (const axis of ['x','y','z']) {
        const low=bounds.min[axis]-bottleRadius, high=bounds.max[axis]+bottleRadius;
        if (Math.abs(delta[axis])<1e-7) {
          if (origin[axis]<low || origin[axis]>high) leave=-1;
          continue;
        }
        const t0=(low-origin[axis])/delta[axis], t1=(high-origin[axis])/delta[axis];
        enter=Math.max(enter,Math.min(t0,t1));
        leave=Math.min(leave,Math.max(t0,t1));
      }
      if (enter<=leave) fraction=Math.min(fraction,enter);
    }
    return fraction;
  }
  function pose(row) {
    const {position,quaternion}=row.mesh;
    return {...changes[row.item.id],pose:[...position.toArray(),...quaternion.toArray()],broken:row.broken};
  }
  function shards(row) {
    const random=rng(hash(seed,row.item.id.length,Math.floor(row.mesh.position.x*51)));
    const vertices=[];
    const origin=row.mesh.position;
    for (let i=0;i<16;i++) {
      const x=(random()-.5)*.49, z=(random()-.5)*.49, span=.02+random()*.06;
      const corners=[[x,.005,z],[x+span,.01+random()*.06,z+.028],[x+.019,.004,z+span]];
      if (corners.some(([dx,dy,dz])=>{
        const offset=new T.Vector3(dx,dy+.035,dz);
        const hit=world.raycast(origin.clone().add(new T.Vector3(0,.032,0)),offset,offset.length());
        return hit && !objects.has(hit.object);
      })) continue;
      vertices.push(...corners.flat());
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.computeVertexNormals();
    const material=new T.MeshStandardMaterial({color:0x7b988e,roughness:.23,metalness:.40,side:T.DoubleSide});
    row.mesh.material.dispose();
    const mesh=new T.Mesh(geo,material);
    mesh.position.copy(row.mesh.position);
    mesh.name='Broken bottle';
    return mesh;
  }
  function clear() {
    if (holding) holding.body.release();
    holding=null;
    for (const row of objects.values()) {
      if (row.touched) changes[row.item.id]=pose(row);
      row.mesh.removeFromParent();
      if (row.broken) row.mesh.geometry.dispose();
      if (!row.item.model) row.mesh.material.dispose();
    }
    if (objects.size) save();
    objects.clear();
    power.clear();
    fixed.length=0;
    pending.clear();
    world?.dispose();
    world=null;
    active=null;
  }
  function fixedBox(x,y,z,w,h,d) {
    const fixed=new T.Mesh(boxShape,surface);
    fixed.position.set(x,y,z);
    fixed.scale.set(w,h,d);
    attach(fixed,{world,body:'fixed'});
    const min=new T.Vector3(x-w/2,y-h/2,z-d/2),max=new T.Vector3(x+w/2,y+h/2,z+d/2);
    return {min,max};
  }
  function mount(district) {
    sweepShape=new world.rapier.Ball(bottleRadius);
    const units=district.buildings.filter(entry=>entry.lot.unit || entry.building.interiorPlan?.ordinary);
    for (const {lot,building,base} of units) power.mount(lot,building,base);
    for (const {lot,base,building} of units) {
      for (const {x0,x1,y0,y1,z0,z1,windowOpening,playerOnly} of building.propSolids??building.solids) {
        if (windowOpening || playerOnly) continue;
        fixed.push(fixedBox(lot.x+(x0+x1)/2*lot.side,base+(y0+y1)/2,lot.z+(z0+z1)/2*lot.side,x1-x0,y1-y0,z1-z0));
      }
      for (const table of building.propBodies) attach(table,{world,body:'fixed',shape:'mesh'});
      attach(building.doorBody,{world,body:'kinematic'});
      for (const item of building.objects) {
        const x=lot.x+item.x*lot.side, y=base+item.y, z=lot.z+item.z*lot.side;
        const yaw=(item.yaw??0)+(lot.side<0?Math.PI:0);
        const spec=props[item.kind] ?? {name:'Glass bottle',mass:.24};
        let mesh;
        if (item.model==='crt') {
          mesh=portableCRT();
          mesh.position.set(x,y,z);
          mesh.rotation.y=yaw;
        } else if (item.model) {
          mesh=furnish(item.model==='book'?'flatBook':item.model,scene,x,y,z,item.width,item.depth,yaw,true).root;
        } else {
          const mat=new T.MeshStandardMaterial({color:bottleMats[item.kind],roughness:.36,metalness:.11,side:T.DoubleSide});
          mesh=new T.Mesh(bottleShape,mat);
          mesh.position.set(x,y,z);
        }
        mesh.name=spec.name;
        const saved=changes[item.id];
        if (validPose(saved?.pose)) {
          mesh.position.fromArray(saved.pose);
          mesh.quaternion.fromArray(saved.pose,3);
        }
        const row={item,mesh,spec,base,broken:!item.model && saved?.broken===true,touched:Boolean(saved)};
        if (row.broken) {
          const floor=base+Math.round((mesh.position.y-base)/3)*3;
          const offset=mesh.position.y-floor;
          if (offset>=0 && offset<.031) mesh.position.y=floor+.031;
          row.mesh=shards(row);
        }
        else {
          row.body=attach(mesh,{world,shape:spec.shape??'hull',mass:spec.mass,ccd:true,settle:4,
            onContact:item.model?undefined:({speed})=>{if (row.touched && speed>4.4) pending.add(row);},
          });
        }
        scene.add(row.mesh);
        objects.set(row.mesh,row);
        if (item.model==='tableLamp') power.addLamp(row,lot,base);
      }
    }
    fixedBox(district.data.ox,district.base-.19,district.data.oz,62,.26,60);
  }
  function step(dt,district,camera,live) {
    const desired=district && (district===active || district.buildings.some(({lot,building})=>
      (lot.unit || building.interiorPlan?.ordinary) &&
      Math.abs(camera.position.x-lot.x)<lot.width/2+2.6 &&
      Math.abs(camera.position.z-lot.z)<lot.depth/2+2.6)) ? district : null;
    if (desired!==active && world) clear();
    if (!desired || fault) return;
    if (!world) {
      if (!request) request=createWorld().then(created=>{
        world=created; active=desired; mount(desired);
      }).catch(error=>{clear(); fault=true; console.warn('Duplex object physics unavailable',error);}).finally(()=>{request=null;});
      return;
    }
    if (holding) placeInHand(camera);
    for (const row of objects.values()) {
      if (row===holding || row.item.model || row.broken || !row.touched) continue;
      const velocity=new T.Vector3(...row.body.velocity());
      if (velocity.lengthSq()<4.4**2) continue;
      const delta=velocity.multiplyScalar(dt+1/60);
      const hit=castBottle(row.mesh.position,delta,row);
      if (!Number.isFinite(hit)) continue;
      row.impact=row.mesh.position.clone().addScaledVector(delta,Math.max(0,hit-.09));
      row.body.velocity([0,0,0]);
      pending.add(row);
    }
    world.update(dt);
    for (const row of pending) {
      if (row===holding) continue;
      if (row.broken) continue;
      objects.delete(row.mesh);
      row.body.dispose();
      row.mesh.removeFromParent();
      if (row.impact) row.mesh.position.copy(row.impact);
      const landing=world.raycast(row.mesh.position,new T.Vector3(0,-1,0),5);
      if (landing) {
        const level=(landing.point.y-row.base)/3;
        const floorFinish=Math.abs(level-Math.round(level))<.014 ? .031 : .012;
        row.mesh.position.y=landing.point.y+floorFinish;
      }
      row.broken=true;
      row.mesh=shards(row);
      scene.add(row.mesh);
      objects.set(row.mesh,row);
      changes[row.item.id]=pose(row);
      save();
      onBreak?.();
    }
    pending.clear();
    power.step(live,world);
  }
  function nearby(camera) {
    if (holding) return 'held';
    if (!world) return;
    const hit=world.raycast(camera.position,camera.getWorldDirection(viewDirection),1.95);
    const row=objects.get(hit?.object);
    if (row?.body && !row.broken) return row;
  }
  function placeInHand(camera) {
    const direction=camera.getWorldDirection(viewDirection);
    const hit=world.raycast(camera.position,direction,.86);
    const reach=hit&&hit.object!==holding.mesh ? Math.max(.16,hit.distance-.11) : .83;
    holding.mesh.position.copy(camera.position).addScaledVector(direction,reach);
    holding.mesh.position.y-=.12;
    if (!holding.item.model) {
      const delta=holding.mesh.position.clone().sub(camera.position);
      const hit=castBottle(camera.position,delta,holding);
      if (Number.isFinite(hit)) holding.mesh.position.copy(camera.position).addScaledVector(delta,Math.max(0,hit-.04));
    }
  }
  function use(camera,throwing=false) {
    if (holding) {
      placeInHand(camera);
      const vector=camera.getWorldDirection(viewDirection);
      const speed=7.6/Math.max(1,Math.sqrt(holding.spec.mass/2.8));
      holding.body.body.setTranslation(holding.mesh.position,true);
      holding.body.collider.setEnabled(true);
      holding.body.release(throwing ? [vector.x*speed,vector.y*speed+.46,vector.z*speed] : [0,-.18,0]);
      holding=null;
      return true;
    }
    if (throwing) return false;
    const row=nearby(camera);
    if (!row) return false;
    row.touched=true;
    row.body.grab();
    row.body.collider.setEnabled(false);
    holding=row;
    placeInHand(camera);
    row.body.body.setTranslation(row.mesh.position,true);
    return true;
  }
  window.addEventListener('pagehide',()=>{
    for (const row of objects.values()) if (row.touched) changes[row.item.id]=pose(row);
    save();
  });
  return {nearby,use,step,power,electrical:camera=>world && power.target(camera,world),get objects(){return objects;}};
}
