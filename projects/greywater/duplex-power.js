import * as T from 'three';

const cordMat=new T.MeshStandardMaterial({color:0x171715,roughness:.84});
const plugGeo=new T.BoxGeometry(.034,.029,.032);
const DOWN=new T.Vector3(0,-1,0);
const lead=1.8;

export function duplexPower(scene,changes,save) {
  let powered=false;
  const devices=[], lamps=[];
  function mount(lot,building,base) {
    for (const item of building.devices) {
      const id=`${lot.id}/${item.id}`;
      const at=new T.Vector3(lot.x+item.at.x*lot.side,base+item.at.y,lot.z+item.at.z*lot.side);
      const forward=item.forward?.clone().multiplyScalar(lot.side);
      const device={...item,id,lot:lot.id,at,forward,floorY:base+item.floor};
      devices.push(device);
      if (device.kind==='switch') device.toggle.rotation.x=changes[id]===false ? -.28 : .28;
    }
  }
  function addLamp(row,lot,base) {
    const floor=Math.floor(row.item.y/3);
    const room=row.item.slot.split('/')[0];
    const defaultSocket=lot.unit?`${lot.id}/lamp-${floor}`:`${lot.id}/outlet-${room}`;
    const socketId=changes[row.item.id]?.socket;
    const socket=devices.find(device=>device.id===(socketId===undefined?defaultSocket:socketId));
    const plug=new T.Mesh(plugGeo,cordMat);
    plug.name='Lamp plug';
    const cord=new T.Mesh(new T.BufferGeometry(),cordMat);
    cord.name='Lamp power cord';
    scene.add(plug,cord);
    const lamp={row,lot:lot.id,base:base+floor*3,plug,cord,socket,last:new T.Vector3(Infinity,0,0)};
    row.lamp=lamp;
    if (socket) socket.lamp=lamp;
    lamps.push(lamp);
  }
  function connect(lamp,socket) {
    if (lamp.socket) lamp.socket.lamp=null;
    lamp.socket=socket;
    lamp.last.set(Infinity,0,0);
    if (socket) socket.lamp=lamp;
    changes[lamp.row.item.id]={...changes[lamp.row.item.id],socket:socket?.id??null};
    save();
  }
  function step(live,world) {
    powered=live;
    for (const lamp of lamps) {
      const {row,plug,cord}=lamp;
      const origin=row.mesh.localToWorld(new T.Vector3(0,.037,-.07));
      if (lamp.socket && origin.distanceTo(lamp.socket.at)>lead) connect(lamp,null);
      if (origin.distanceToSquared(lamp.last)<.00009 && row.mesh.quaternion.equals(lamp.rotation)) continue;
      lamp.last.copy(origin);
      lamp.rotation=row.mesh.quaternion.clone();
      const floorHit=world.raycast(origin.clone().add(new T.Vector3(.17,.08,.13)),DOWN,8);
      const floor=floorHit?.point.y??lamp.base;
      let points,end;
      if (lamp.socket) {
        const {at,forward,floorY}=lamp.socket;
        end=at.clone().addScaledVector(forward,.016);
        const tail=at.clone().addScaledVector(forward,.092).setY(floorY+.042);
        const edge=origin.clone().lerp(tail,.06); edge.y=origin.y-.036;
        const foot=origin.clone().lerp(tail,.29).setY(floorY+.026);
        points=[origin,edge,foot,tail,end];
      } else {
        end=new T.Vector3(origin.x+.32,Math.min(origin.y-.027,floor+.025),origin.z+.23);
        points=[origin,origin.clone().lerp(end,.29).add(new T.Vector3(-.039,-.039,.13)),
          origin.clone().lerp(end,.66).add(new T.Vector3(.067,-.08,.041)),end];
      }
      cord.geometry.dispose();
      cord.geometry=new T.TubeGeometry(new T.CatmullRomCurve3(points),22,.006,6,false);
      plug.position.copy(end);
      plug.lookAt(points.at(-2));
    }
  }
  function target(camera,world) {
    const direction=camera.getWorldDirection(new T.Vector3());
    const obstacle=world.raycast(camera.position,direction,1.98);
    let best,bestDistance=2;
    for (const device of devices) {
      const delta=device.at.clone().sub(camera.position);
      const depth=delta.dot(direction);
      if (depth<.14 || depth>1.95 || depth>(obstacle?.distance??Infinity)+.07 || depth>=bestDistance) continue;
      if (delta.addScaledVector(direction,-depth).lengthSq()>.105**2) continue;
      const candidate=device.kind==='outlet' && !device.lamp && lamps.find(lamp=>
        !lamp.socket && lamp.row.mesh.position.distanceTo(device.at)<lead-.12);
      if (device.kind==='outlet' && !device.lamp && !candidate) continue;
      bestDistance=depth;
      best=device.kind==='switch'
        ? {label:changes[device.id]===false?'Switch ceiling light on':'Switch ceiling light off',use(){
          changes[device.id]=changes[device.id]===false;
          device.toggle.rotation.x=changes[device.id] ? .28 : -.28;
          save();
        }}
        : device.lamp ? {label:'Unplug lamp',use:()=>connect(device.lamp,null)}
          : {label:'Plug in lamp',use:()=>connect(candidate,device)};
    }
    return best;
  }
  function circuit(lot,y) {
    return changes[`${lot.id}/lighting-${Math.round(y/3)}`]!==false;
  }
  function lightAt(camera,lot) {
    if (!powered) return null;
    let closest,distance=4.2;
    for (const lamp of lamps) {
      if (!lamp.socket || lot && lamp.lot!==lot.id) continue;
      const p=lamp.row.mesh.localToWorld(new T.Vector3(0,.34,0));
      const d=p.distanceTo(camera.position);
      if (d>=distance || Math.abs(p.y-camera.position.y)>2.1) continue;
      distance=d;
      closest=p;
    }
    return closest;
  }
  function clear() {
    for (const {plug,cord} of lamps) {
      plug.removeFromParent();
      cord.removeFromParent();
      cord.geometry.dispose();
    }
    lamps.length=0;
    devices.length=0;
  }
  return {mount,addLamp,step,target,circuit,lightAt,clear,devices,lamps};
}
