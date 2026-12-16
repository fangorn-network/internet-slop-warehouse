import * as T from 'three';
import { rng } from '../../parts/worldgen.js';

const damp = new T.Color('#30372a');
const exposed = new T.Color('#564335');
let materials;
let decayField;

function fieldTexture() {
  if (decayField) return decayField;
  const random=rng(27194), size=32;
  const data=Uint8Array.from({length:size**3},()=>Math.floor(random()*256));
  decayField=new T.Data3DTexture(data,size,size,size);
  decayField.format=T.RedFormat;
  decayField.minFilter=decayField.magFilter=T.LinearFilter;
  decayField.wrapS=decayField.wrapT=decayField.wrapR=T.RepeatWrapping;
  decayField.needsUpdate=true;
  return decayField;
}

function stainTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext('2d');
  const random = rng({damp:207,fallout:412,plaster:981}[kind]);
  const image = ctx.createImageData(384,384);
  const field = Array.from({length:24*24},()=>random());
  function noise(x,y) {
    const ix=Math.floor(x), iy=Math.floor(y), tx=x-ix, ty=y-iy;
    const at=(x,y)=>field[(y%24)*24+x%24];
    return T.MathUtils.lerp(T.MathUtils.lerp(at(ix,iy),at(ix+1,iy),tx),
      T.MathUtils.lerp(at(ix,iy+1),at(ix+1,iy+1),tx),ty);
  }
  for (let j=0;j<384;j++) for (let i=0;i<384;i++) {
    const x=i/384, y=j/384;
    const broad=noise(x*6,y*5), grain=noise(x*23,y*23);
    const drip=noise(x*23,y*2);
    const falloff=Math.max(0,1-Math.hypot((x-.5)*2,(y-.50)*2));
    const density=falloff*(.61+.39*broad)+.18*grain-.21;
    const edge=Math.min(1,Math.max(0,density*8));
    const chip=kind==='plaster' && density>.24+grain*.16;
    const streak=kind==='damp' ? Math.max(0,drip-.44)*.48 : 0;
    const shade=Math.round((grain-.5)*24+(random()-.5)*17);
    const rgb=chip?[147,122,95]:kind==='fallout'?[49,46,42]:kind==='plaster'?[74,66,52]:[39,43,30];
    const index=(j*384+i)*4;
    for (let c=0;c<3;c++) image.data[index+c]=rgb[c]+shade;
    image.data[index+3]=edge*(chip?213:kind==='plaster'?91:kind==='fallout'?Math.max(0,density)*245:Math.max(0,density+streak)*222);
  }
  ctx.putImageData(image,0,0);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.userData.shared=true;
  return map;
}

function getMaterials() {
  if (materials) return materials;
  materials=Object.fromEntries(['damp','fallout','plaster'].map(kind=>[kind,new T.MeshStandardMaterial({
    map:stainTexture(kind),transparent:true,depthWrite:false,roughness:.98,polygonOffset:true,
    polygonOffsetFactor:-1,
  })]));
  materials.shard=new T.MeshStandardMaterial({
    color:'#9baea5',transparent:true,opacity:.34,metalness:.15,roughness:.35,side:T.DoubleSide,depthWrite:false,
  });
  materials.gypsum=new T.MeshStandardMaterial({color:'#655b4c',roughness:.99,side:T.DoubleSide});
  for (const material of Object.values(materials)) material.userData.shared=true;
  return materials;
}

function decal(root,kind,x,y,z,w,h,yaw=0,pitch=0) {
  const mark=new T.Mesh(new T.PlaneGeometry(w,h),getMaterials()[kind]);
  mark.rotation.set(pitch,yaw,0,'YXZ');
  mark.position.set(x,y,z);
  root.add(mark);
}

export function shatteredPane(root,x,y,z,width,height,yaw,seed) {
  const random=rng(seed);
  const left=-width/2, right=width/2, low=-height/2, high=height/2;
  const perimeter=[
    [left,low],[width*.04,low],[right,low],[right,-height*.1],
    [right,high],[-width*.09,high],[left,high],[left,height*.12],
  ];
  const triangles=[];
  for (let i=0;i<perimeter.length;i++) {
    const [ax,ay]=perimeter[i], [bx,by]=perimeter[(i+1)%perimeter.length];
    const corner=perimeter[(i+2)%perimeter.length];
    const cx=(ax+bx)*.5*.83+corner[0]*.05+(random()-.5)*width*.27;
    const cy=(ay+by)*.5*.83+corner[1]*.05+(random()-.5)*height*.26;
    triangles.push(ax,ay,0,bx,by,0,cx,cy,0);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(triangles,3));
  geometry.computeVertexNormals();
  const opening=new T.Group();
  opening.name='Shattered window';
  opening.position.set(x,y,z);
  opening.rotation.y=yaw;
  opening.add(new T.Mesh(geometry,getMaterials().shard));
  root.add(opening);
}

function litter(root,x,y,z,seed,{glass=false}={}) {
  const random=rng(seed), triangles=[], colors=[];
  const palette=glass?['#a2b0a4','#657c73','#464f49']:['#877e64','#6b6558','#443c31','#aa9980'];
  for (let i=0;i<35;i++) {
    const radius=random()**1.6*1.22, angle=random()*Math.PI*2;
    const px=x+Math.cos(angle)*radius, pz=z+Math.sin(angle)*radius*.62;
    const size=.018+random()**2*.19, top=.012+random()*size*.39;
    const points=[[px-size,y,pz-size*.4],[px+size*.8,y+.004,pz-size*.3],[px+size*.3,y,pz+size*.7],[px,y+top,pz]];
    const color=new T.Color(palette[Math.floor(random()*palette.length)]).multiplyScalar(.64+random()*.4);
    for (const face of [[0,3,1],[1,3,2],[2,3,0]]) {
      for (const index of face) {
        triangles.push(...points[index]);
        colors.push(color.r,color.g,color.b);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(triangles,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const rubble=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:glass?.54:.95,side:T.DoubleSide}));
  rubble.name=glass?'Glass on floor':'Fallen plaster and debris';
  root.add(rubble);
}

function splitCeiling(root,box,palette,x,y,z,seed) {
  const random=rng(seed);
  const rim=[];
  for (let i=0;i<18;i++) {
    const angle=i*Math.PI/9, radius=.72+random()*.28;
    rim.push(new T.Vector2(Math.cos(angle)*radius*.85,Math.sin(angle)*radius*.69));
  }
  function patch(scale,height,material) {
    const shape=new T.Shape(rim.map(point=>point.clone().multiplyScalar(scale)));
    const mesh=new T.Mesh(new T.ShapeGeometry(shape),material);
    mesh.rotation.x=Math.PI/2;
    mesh.position.set(x,height,z);
    root.add(mesh);
  }
  patch(1.16,y,palette.trim);
  patch(1,y-.004,palette.dark);
  for (const offset of [-.45,-.23,-.03,.19,.40]) {
    box(x,y-.026,z+offset,1.33-Math.abs(offset)*.91,.044,.051,palette.doorWood);
  }
  const flap=new T.BufferGeometry();
  flap.setAttribute('position',new T.Float32BufferAttribute([
    -.35,0,.11, .48,0,.45, .31,-.39,.59,
    -.35,0,.11, .31,-.39,.59, -.25,-.25,.65,
  ],3));
  flap.computeVertexNormals();
  const gypsum=new T.Mesh(flap,getMaterials().gypsum);
  gypsum.position.set(x,y-.026,z);
  root.add(gypsum);
}

export function dressDecay(plan,{root,y,seed,box,palette}) {
  for (const {id,bounds,side,carpet} of plan.rooms) {
    const [left,front,right,back]=bounds;
    const width=right-left, depth=back-front, middle=(left+right)/2;
    const retail=id==='sales'||id==='stock';
    const wallY=retail?3.52:2.9;
    const sideInset=retail?.152:.096;
    const run=id==='sales'?front+3.78:id==='living'?back-1.45:front+depth*.53;
    const leakX=side===-1?left+sideInset+.005:right-sideInset-.005;
    const leakYaw=(side===-1?1:-1)*Math.PI/2;
    const floorLeak=side===-1?left+.68:right-.68;
    const upperHeight=retail?1.12:.46;
    decal(root,'damp',leakX,y+wallY-upperHeight/2-.015,run,Math.min(depth*.8,3.35),upperHeight,leakYaw);
    decal(root,'plaster',leakX+(side===-1?.003:-.003),y+.46,run+.32,Math.min(depth*.56,2.5),.76,leakYaw);
    decal(root,'damp',floorLeak,y+wallY-(retail?.144:.042),run,1.8,2.32,0,Math.PI/2);
    decal(root,'fallout',floorLeak,y+.030,run,2.35,2.3,0,-Math.PI/2);
    litter(root,floorLeak,y+.031,run,seed+id.length*931);
    if (id==='stock'||id==='kitchen'||id==='bedroom') {
      splitCeiling(root,box,palette,right-.94,y+wallY-(retail?.151:.046),run,seed+id.length);
    }
    const backWall=id==='stock'||id==='kitchen'||id==='bedroom';
    if (backWall) {
      decal(root,'damp',middle,y+.53,back-sideInset-.008,width*.91,1.15,Math.PI);
      decal(root,'plaster',left+width*.30,y+1.75,back-sideInset-.009,width*.52,1.63,Math.PI);
    }
    if (id==='living'||id==='bedroom'||id==='sales') {
      const x=id==='sales'?middle-width*.26:side===-1?left+width*.39:right-width*.39;
      const z=front+.55;
      decal(root,'fallout',x,y+.031,z,2.3,1.07,0,-Math.PI/2);
      litter(root,x,y+.033,z,seed+31,{glass:true});
    }
    if (carpet) {
      const random=rng(seed+id.length*61), positions=[],colors=[];
      for (let i=0;i<14;i++) {
        const x=left+.28+random()*(width-.56), z=front+.26+random()*(depth-.52);
        const w=.07+random()*.14,h=.10+random()*.18,a=random()*6.283;
        const shade=new T.Color('#998a6a').multiplyScalar(.62+random()*.42);
        function point(u,v,rise) {
          positions.push(x+u*Math.cos(a)-v*Math.sin(a),y+.034+rise,z+u*Math.sin(a)+v*Math.cos(a));
          colors.push(shade.r,shade.g,shade.b);
        }
        point(0,0,0);point(w,0,0);point(w*.91,h,.016);
        point(0,0,0);point(w*.91,h,.016);point(w*.07,h*.93,0);
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geometry.computeVertexNormals();
      const paper=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}));
      paper.name='Scattered paper';
      root.add(paper);
    }
    if (id==='stock') {
      box(left+1.27,y+.043,front+1.47,.91,.055,.83,palette.doorWood);
      for (const dx of [-.36,0,.36]) box(left+1.27+dx,y+.076,front+1.47,.11,.034,.84,palette.wood);
    }
  }
}

export function ageInteriorFinish(material,kind) {
  const original = material.onBeforeCompile;
  material.onBeforeCompile = function(shader,renderer) {
    original.call(this,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vDecayPosition;')
      .replace('#include <project_vertex>',`
        vec4 decayPosition=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          decayPosition=instanceMatrix*decayPosition;
        #endif
        vDecayPosition=(modelMatrix*decayPosition).xyz;
        #include <project_vertex>
      `);
    const tint=kind==='metal'?exposed:damp;
    shader.uniforms.decayTint={value:tint};
    shader.uniforms.decayField={value:fieldTexture()};
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
      #include <common>
      varying vec3 vDecayPosition;
      uniform vec3 decayTint;
      uniform highp sampler3D decayField;
      float decayNoise(vec3 p) {
        vec3 f=fract(p);
        f=f*f*(3.-2.*f);
        return texture(decayField,(floor(p)+f+.5)/32.).r;
      }
    `).replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=vDecayPosition;
      float clouds=decayNoise(p*3.1)*.67+decayNoise(p*12.1)*.25+decayNoise(p*58.)*.08;
      float wear=smoothstep(.54,.76,clouds*.78+decayNoise(p*vec3(14.,1.8,14.))*.22);
      diffuseColor.rgb=mix(diffuseColor.rgb*(.74+.27*clouds),decayTint,wear*${kind==='metal'?'.68':'.43'});
    `);
  };
  material.customProgramCacheKey=()=>`reference-decay-${kind}`;
  material.userData.shared=true;
  return material;
}
