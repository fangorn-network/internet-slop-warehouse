import * as T from 'three';
import { rng } from './worldgen.js';

export function makeDamagedCarpet(history) {
  const {width,depth,seed,base,fire,traffic,damp}=history;
  const size=512, canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'), image=ctx.createImageData(size,size);
  const random=rng(seed);
  const grid=Array.from({length:17*17},()=>random());
  function noise(x,y) {
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    const a=grid[j*17+i], b=grid[j*17+i+1], c=grid[(j+1)*17+i], d=grid[(j+1)*17+i+1];
    return T.MathUtils.lerp(T.MathUtils.lerp(a,b,u),T.MathUtils.lerp(c,d,u),v);
  }
  const blend=(a,b,t)=>a+(b-a)*T.MathUtils.clamp(t,0,1);
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const u=x/size,v=y/size, blot=noise(u*7,v*7), grain=noise(u*15,v*15), fiber=random()-.5;
    const burn=Math.max(0,1-Math.hypot((u-fire.x)*width,(v-fire.z)*depth*.84)/
      (1.09+blot*fire.ragged+(grain-.49)*.32))*fire.strength;
    const wear=Math.max(0,1-Math.hypot((u-traffic.x)*width,(v-traffic.z)*depth*.42)/(traffic.edge+.18*grain));
    const dampness=Math.max(0,1-Math.hypot((u-damp.x)*width,(v-damp.z)*depth*.64)/(.42+damp.spread*blot));
    const ashes=Math.max(0,burn-.17)*(.28+grain*.48);
    const hole=burn>.49+grain*.16+fiber*.031 || (wear>.74 && grain>.62) || (dampness>.55 && blot>.54 && grain>.72);
    const index=(y*size+x)*4;
    for (let c=0;c<3;c++) {
      const tuft=base[c]+fiber*31+Math.sin(x*1.73+Math.floor(y/2)*.25)*5+(grain-.5)*21;
      const char=blend(tuft,c===0?24:20,burn*2.3);
      const scuffed=blend(char,base[c]*.73,wear*.71);
      const stained=blend(scuffed,[38,42,26][c],dampness*.93);
      image.data[index+c]=blend(stained,126+fiber*17,ashes);
    }
    image.data[index+3]=hole?0:255;
  }
  ctx.putImageData(image,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map,roughness:1,alphaTest:.54});
  const carpet=new T.Mesh(new T.PlaneGeometry(width-.16,depth-.14).rotateX(-Math.PI/2),mat);
  carpet.receiveShadow=true;
  carpet.name='Damaged fitted carpet';
  return carpet;
}
