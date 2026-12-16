import * as T from 'three';
import { rng } from '../../parts/worldgen.js';

const riverX=41, riverZ=16.3;

export function createRiver(scene, furnish, seed) {
  const material=(color,roughness=.84,extra={})=>new T.MeshStandardMaterial({ color,roughness,...extra });
  const green=material('#35443d'), enamel=material('#a8956b'), rail=material('#454c44',.66);
  const dark=material('#182020'), filament=material('#b19757',.35,{emissive:'#e0c891',emissiveIntensity:.9});
  function mesh(geometry,mat,x,y,z,parent=scene) {
    const piece=new T.Mesh(geometry,mat);
    piece.position.set(x,y,z);
    parent.add(piece);
    return piece;
  }
  const box=(x,y,z,w,h,d,mat,parent)=>mesh(new T.BoxGeometry(w,h,d),mat,x,y,z,parent);
  const relay=new T.Group();
  relay.name='Bridge relay';
  relay.position.set(24.15,0,8.18);
  scene.add(relay);
  box(0,.13,0,.72,.26,.51,rail,relay);
  box(0,.83,0,.57,1.14,.37,green,relay);
  box(0,1.42,0,.63,.082,.43,rail,relay);
  box(0,.87,-.203,.49,.88,.062,green,relay);
  box(.114,1.07,-.251,.12,.19,.048,enamel,relay);
  const handle=box(.12,1.08,-.288,.045,.14,.051,rail,relay);
  const indicator=mesh(new T.SphereGeometry(.023,10,7),filament,-.14,1.19,-.242,relay);
  const interactAt=new T.Vector3(24.23,1.08,7.93);
  const lampMaterials=[], lamps=[];
  for (const [x,z] of [[32.1,-7.22],[49.8,7.22]]) {
    box(x,1.77,z,.085,3.54,.086,rail);
    box(x,3.49,z,.24,.121,.36,dark);
    const shade=filament.clone();
    box(x,3.42,z,.197,.044,.28,shade);
    lampMaterials.push(shade);
    const light=new T.PointLight('#dfc28a',20,11);
    light.position.set(x,3.32,z);
    scene.add(light);
    lamps.push(light);
  }

  const items=[
    ['road-cone','Traffic cone','cone',22.65,6.88,.29,.29,.8],
    ['bank-crate','Wooden crate','crate',24.96,9.32,.52,.44,2.1],
    ['bridge-crate','Field crate','crate',31.45,5.66,.48,.41,1.8],
  ].map(([id,name,model,x,z,w,d,mass])=>{
    // Grounded after the street collision mesh is registered.
    const placement=furnish(model,scene,x,.3,z,w,d,0,true);
    placement.root.name=name;
    return { id,name,mass,root:placement.root,offset:placement.height*.5,clearance:Math.max(w,d)*.65 };
  });

  const shape=new T.Group();
  shape.name='The figure in the river';
  shape.position.set(riverX,-2.8,riverZ);
  scene.add(shape);
  const surface=new T.MeshStandardMaterial({color:'#101919',roughness:.49,metalness:.22,side:T.DoubleSide});
  const edge=new T.MeshBasicMaterial({color:'#7f9687',transparent:true,opacity:.42,depthWrite:false});
  const ribs=[], random=rng(seed ^ 0x6141);
  // Scaled and misaligned repeated ribs make the silhouette fold inward as it turns.
  for(let k=0;k<11;k++){
    const frame=new T.Group(), size=2.4+(1-k/11)*3.7, depth=.10+random()*.12;
    frame.position.y=k*.66;
    frame.rotation.y=k*.36;
    shape.add(frame);
    for(let side=0;side<3;side++){
      const a=(side/3)*Math.PI*2+.28, b=((side+1)/3)*Math.PI*2+.28;
      const from=new T.Vector3(Math.cos(a)*size,0,Math.sin(a)*size);
      const to=new T.Vector3(Math.cos(b)*size,.20,Math.sin(b)*size);
      const mid=from.clone().lerp(to,.5);
      const strut=mesh(new T.BoxGeometry(depth,from.distanceTo(to),depth*2.2),surface,mid.x,mid.y,mid.z,frame);
      strut.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.sub(from).normalize());
      if(k%3===0)mesh(new T.SphereGeometry(.046,5,4),edge,from.x,.015,from.z,frame);
    }
    ribs.push(frame);
  }
  const spine=mesh(new T.IcosahedronGeometry(1.15,1),surface,0,3.3,0,shape);
  spine.scale.set(.38,3.7,.56);
  const rings=[];
  const ringMat=new T.MeshBasicMaterial({color:'#637971',transparent:true,opacity:.25,depthWrite:false,side:T.DoubleSide});
  for(let i=0;i<5;i++){
    const ring=mesh(new T.RingGeometry(.92,1,70),ringMat,riverX,-.903+i*.002,riverZ);
    ring.rotation.x=-Math.PI/2;
    rings.push(ring);
  }

  let online=true, time=0, reveal=.09, audio;
  const fog=scene.fog;
  function toggle() {
    online=!online;
    handle.rotation.x=online?-.34:.45;
    indicator.material.emissiveIntensity=online?.9:0;
    return online;
  }
  function startAudio() {
    if(audio||!globalThis.AudioContext)return;
    const context=new AudioContext();
    const gain=context.createGain();
    gain.gain.value=0;
    gain.connect(context.destination);
    for(const [frequency,level] of [[43,.66],[58.9,.22],[86.4,.12]]){
      const oscillator=context.createOscillator(), voice=context.createGain();
      oscillator.frequency.value=frequency;voice.gain.value=level;
      oscillator.connect(voice);voice.connect(gain);oscillator.start();
    }
    audio={context,gain};
    void context.resume().catch(()=>{});
  }
  function update(dt,player,handling) {
    time+=dt;
    const near=Math.max(0,1-Math.hypot(player.x-riverX,player.z-riverZ)/42);
    const swell=.5+.5*Math.sin(time*.73);
    reveal=T.MathUtils.damp(reveal,online?.09+near*swell*.16:.87+near*swell*.11,2.5,dt);
    shape.position.y=-3.65+reveal*4.51;
    shape.rotation.y=.07*time;
    shape.scale.setScalar(.65+reveal*.37);
    for(let k=0;k<ribs.length;k++){
      const frame=ribs[k];
      frame.rotation.y=k*.36+Math.sin(time*.62+k*.47)*(.12+reveal*.17);
      frame.rotation.z=Math.cos(time*.71+k*.52)*reveal*.21;
    }
    rings.forEach((ring,i)=>ring.scale.setScalar(2.4+((time*.38+i/5)%1)*9.0));
    ringMat.opacity=.08+near*reveal*.29;
    edge.opacity=.12+reveal*.42;
    const relayPower=online?1-(near*swell)**7*.38:0;
    lamps.forEach((light,i)=>{
      light.intensity=20*relayPower;
      lampMaterials[i].emissiveIntensity=.8*relayPower;
    });
    fog.density=.0145+near*reveal*.0095;
    if(!online)handling.stir(riverX,riverZ,30,dt*(3+21*swell));
    if(audio&&audio.context.state==='running')audio.gain.gain.setTargetAtTime(near*reveal*.044,audio.context.currentTime,.24);
  }
  return { relay,items,interactAt,toggle,update,startAudio,get online(){return online;},get reveal(){return reveal;} };
}
