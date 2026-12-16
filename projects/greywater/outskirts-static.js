import * as T from 'three';
import { rng } from '../../parts/worldgen.js';

export function blackStatic(scene,position,seed) {
  const random=rng(seed^60713);
  const motes=Array.from({length:86},()=>({
    angle:random()*Math.PI*2, radius:.18+random()**1.8*2.3,
    height:.22+random()**1.7*3.1, drift:.24+random()*1.6,
  }));
  const vertices=new Float32Array(motes.length*3);
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  const ash=new T.PointsMaterial({color:'#b2aec5',size:.053,transparent:true,opacity:.74,depthWrite:false});
  const cloud=new T.Points(geometry,ash);
  cloud.position.set(position.x,position.y,position.z);
  cloud.frustumCulled=false;
  scene.add(cloud);
  return (player,seconds,sheltered)=>{
    const distance=Math.hypot(player.x-position.x,player.z-position.z);
    cloud.visible=distance<57;
    const pulse=(.5+.5*Math.sin(seconds*.89))**3;
    if (cloud.visible) {
      ash.opacity=.38+pulse*.49;
      for (const [i,mote] of motes.entries()) {
        const angle=mote.angle+seconds*mote.drift;
        const reach=mote.radius*(.83+.21*pulse);
        positions.setXYZ(i,Math.cos(angle)*reach,.20+mote.height+Math.sin(angle*2+i)*.17,Math.sin(angle)*reach);
      }
      positions.needsUpdate=true;
    }
    return sheltered?0:Math.max(0,1-distance/15)*(.55+pulse*.45);
  };
}
