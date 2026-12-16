import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../parts/worldgen.js';

export async function loadDuplexSiding() {
  const loader=new T.TextureLoader();
  const maps=await Promise.all(['color','normal','orm'].map(name=>loader.loadAsync(new URL(
    `../../parts/haven/cartagena/ph-wood-peeling-paint-weathered-${name}.jpg`,import.meta.url).href)));
  const [source,normalMap,roughnessMap]=maps;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const context=canvas.getContext('2d');
  context.drawImage(source.image,0,0,1024,1024);
  const pixels=context.getImageData(0,0,1024,1024);
  for (let i=0;i<pixels.data.length;i+=4) {
    const [r,g,b]=[pixels.data[i],pixels.data[i+1],pixels.data[i+2]];
    const peeled=T.MathUtils.smoothstep(r-b,13,35), grain=(g-79)*.55;
    pixels.data[i]=T.MathUtils.lerp(165+grain,136+grain,peeled);
    pixels.data[i+1]=T.MathUtils.lerp(174+grain,110+grain,peeled);
    pixels.data[i+2]=T.MathUtils.lerp(164+grain,83+grain,peeled);
  }
  context.putImageData(pixels,0,0);
  source.dispose();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  for (const texture of [map,normalMap,roughnessMap]) {
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=4;
    texture.userData.shared=true;
  }
  const finishes=[
    new T.MeshStandardMaterial({color:0xd5d9d0,map,normalMap,normalScale:new T.Vector2(.55,.55),roughnessMap,roughness:.96}),
    new T.MeshStandardMaterial({color:0xb7b8a7,map,normalMap,normalScale:new T.Vector2(.60,.60),roughnessMap,roughness:.98}),
    new T.MeshStandardMaterial({color:0x7b654e,roughness:.98}),
  ];
  for (const m of finishes) m.userData.shared=true;
  return finishes;
}

export function duplexSiding(kit,finishes,palette,seed,unit) {
  const random=rng(seed+192+(unit==='A'?0:814));
  const buffers=finishes.map(()=>[]);
  function board(axis,n,at,lo,hi,y0,y1,index,exposure,taper=0) {
    const span=hi-lo, height=y1-y0, depth=.032;
    if (span<.025 || height<.027) return;
    const geometry=new T.BoxGeometry(span,height,depth);
    const p=geometry.attributes.position, uv=geometry.attributes.uv;
    for (let i=0;i<p.count;i++) {
      const y=p.getY(i), x=p.getX(i)*(1-taper*(y+height/2)/height);
      const z=p.getZ(i)+(axis==='x'?n:-n)*(-y*exposure);
      p.setXYZ(i,x,y,z);
      uv.setXY(i,(x+(lo+hi)*.5)/2.04+index*.183,
        (y+(y0+y1)*.5)/.94+index*.071);
    }
    geometry.computeVertexNormals();
    if (axis==='z') geometry.rotateY(-Math.PI/2);
    if (axis==='x') geometry.translate((lo+hi)/2,(y0+y1)/2,at+n*.109);
    else geometry.translate(at+n*.109,(y0+y1)/2,(lo+hi)/2);
    buffers[index].push(geometry);
  }
  function cladding(axis,n,at,openings,floor,lo,hi) {
    const pitch=.165;
    for (let i=0;i<18;i++) {
      const lower=i*pitch, upper=i===17?2.993:lower+.165;
      if (lower>=upper) break;
      // Split the course horizontally at the exact jambs. At a sill or lintel,
      // put only the portion above or below the rough opening back into the span.
      let end=lo;
      for (const [center,span,bottom,top] of [...openings,[hi,0,0,2.98]]) {
        const left=center-span/2, right=center+span/2;
        const y0=floor+lower, y1=floor+upper;
        const wear=i<4 || (axis==='z' && i>13) ? 1 : 0;
        const broken=unit==='A' && axis==='x' && n===-1 && floor===0 && i<5 && Math.abs(left-end)>1.12;
        if (broken) {
          const tip=left-.21-random()*.36;
          board(axis,n,at,end,tip,y0,y1,wear,.15);
          board(axis,n,at,tip,left,y0,y1,2,.015);
        } else board(axis,n,at,end,left,y0,y1,wear,.13+random()*.13);
        if (lower<bottom) board(axis,n,at,left,right,y0,floor+Math.min(upper,bottom),wear,.16);
        if (upper>top) board(axis,n,at,left,right,floor+Math.max(lower,top),y1,wear,.16);
        end=right;
      }
    }
  }
  function gable(n,at,width,rise) {
    for (let lower=0;lower<rise;lower+=.165) {
      const upper=Math.min(rise,lower+.165);
      const half=width*.5*(1-lower/rise);
      board('z',n,at,-half,half,6+lower,6+upper,0,.13,(upper-lower)/(rise-lower));
    }
  }
  function casing(axis,n,wall,[center,span,bottom,top],y) {
    const at=wall+n*.139, {trim,hardware}=palette;
    for (const u of [center-span/2-.027,center+span/2+.027]) {
      if (axis==='x') kit.box(trim,u,y+(bottom+top)/2,at,.061,top-bottom+.08,.039);
      else kit.box(trim,at,y+(bottom+top)/2,u,.039,top-bottom+.08,.061);
    }
    for (const v of bottom?[bottom-.022,top+.022]:[top+.022]) {
      if (axis==='x') kit.box(v>top?hardware:trim,center,y+v,at+n*.008,span+.135,.059,.071);
      else kit.box(v>top?hardware:trim,at+n*.008,y+v,center,.071,.059,span+.135);
    }
  }
  function finish() {
    for (const [index,sections] of buffers.entries()) {
      if (!sections.length) continue;
      const mesh=new T.Mesh(mergeGeometries(sections),finishes[index]);
      mesh.name='Lapped clapboard';
      mesh.castShadow=mesh.receiveShadow=true;
      kit.root.add(mesh);
      for (const geometry of sections) geometry.dispose();
    }
  }
  return {cladding,casing,gable,finish};
}
