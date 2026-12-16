import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../parts/worldgen.js';

const random=rng(1281);
const material=(color,roughness=.88,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const steel=material('#817b62',.54,.49), rust=material('#6d402b',.88,.18);
const rubber=material('#242720'), fleece=material('#b6a08f'), cloth=material('#827968');
const belt=material('#534636'), plywood=material('#706247'), canvas=material('#746245');
const jug=material('#a49e82',.72), paper=material('#b4a386'), wire=material('#726d58',.62,.33);
const boxGeometry=new T.BoxGeometry(), sphereGeometry=new T.SphereGeometry(1,10,7);
const cylinderGeometry=new T.CylinderGeometry(1,1,1,8);
const up=new T.Vector3(0,1,0);
const at=(x,y,z)=>new T.Vector3(x,y,z);

function piece(root,geometry,finish,x,y,z,w,h,d) {
  const mesh=new T.Mesh(geometry,finish);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  root.add(mesh);
  return mesh;
}
const box=(root,finish,x,y,z,w,h,d)=>piece(root,boxGeometry,finish,x,y,z,w,h,d);
const blob=(root,finish,x,y,z,w,h,d)=>piece(root,sphereGeometry,finish,x,y,z,w,h,d);

function rod(root,finish,a,b,radius) {
  const delta=b.clone().sub(a), center=a.clone().lerp(b,.5);
  const mesh=piece(root,cylinderGeometry,finish,center.x,center.y,center.z,radius,delta.length(),radius);
  mesh.quaternion.setFromUnitVectors(up,delta.normalize());
  return mesh;
}

function batch(root) {
  const lists=new Map();
  root.updateMatrixWorld(true);
  for (const child of [...root.children]) {
    if (!child.isMesh) continue;
    const geometry=child.geometry.clone().applyMatrix4(child.matrix);
    const materials=lists.get(child.material)??[];
    materials.push(geometry.index?geometry.toNonIndexed():geometry);
    lists.set(child.material,materials);
    root.remove(child);
  }
  for (const [finish,parts] of lists) {
    const mesh=new T.Mesh(mergeGeometries(parts),finish);
    root.add(mesh);
    for (const part of parts) part.dispose();
  }
}

function fabricPattern() {
  const surface=document.createElement('canvas');
  surface.width=surface.height=128;
  const ctx=surface.getContext('2d');
  ctx.fillStyle='#928677';
  ctx.fillRect(0,0,128,128);
  for (let i=0;i<2600;i++) {
    ctx.fillStyle=i%2?'#312a2423':'#e5d8bd24';
    ctx.fillRect(random()*128,random()*128,1+random()*6,1);
  }
  for (const [x,y] of [[12,23],[65,47],[100,21],[25,87],[88,107]]) {
    ctx.fillStyle='#6b725b';
    ctx.fillRect(x,y,2,19);
    ctx.beginPath();
    ctx.ellipse(x+5,y+9,5,2,-.5,0,2*Math.PI);
    ctx.fill();
    for (let petal=0;petal<5;petal++) {
      const a=petal*2*Math.PI/5;
      ctx.fillStyle='#975f5e';
      ctx.beginPath();
      ctx.ellipse(x+Math.cos(a)*4,y+Math.sin(a)*4,3.5,2.5,a,0,2*Math.PI);
      ctx.fill();
    }
    ctx.fillStyle='#be9d75';
    ctx.fillRect(x-1,y-1,3,3);
  }
  const map=new T.CanvasTexture(surface);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,roughness:.96,side:T.DoubleSide});
}

export function shoppingCart(rustMap) {
  rustMap.colorSpace=T.SRGBColorSpace;
  rust.map=rustMap;
  rust.color.set('#b0a48a');
  const tipped=new T.Group(), body=new T.Group();
  tipped.name='Broken stroller cart';
  tipped.add(body);
  body.rotation.z=-1.15;
  body.rotation.x=.12;
  const [rear,front]=[-.48,.44];
  const low=.43, high=.89;
  const width=y=>T.MathUtils.lerp(.235,.31,(y-low)/(high-low));
  for (const side of [-1,1]) {
    rod(body,rust,at(side*.25,.16,-.45),at(side*.24,.18,.43),.015);
    rod(body,steel,at(side*.23,.18,.38),at(side*.26,high,.38),.014);
    rod(body,steel,at(side*.25,.16,-.43),at(side*.315,1.01,-.60),.017);
    for (let z=rear;z<=front+.01;z+=.061) {
      rod(body,wire,at(side*width(low),low,z*.93),at(side*width(high),high,z),.0042);
    }
    for (let y=low;y<=high+.008;y+=.056) {
      rod(body,y>high-.09?steel:wire,at(side*width(y),y,rear),at(side*width(y),y,front),y>high-.09?.009:.004);
    }
    for (const z of [-.43,.40]) {
      const x=side*.248;
      rod(body,rust,at(x,.16,z),at(x,.085,z),.016);
      if (side===1 && z<0) {
        box(body,steel,x,.107,z,.063,.015,.047);
        continue;
      }
      const wheel=piece(body,cylinderGeometry,rubber,x,.078,z,.084,.048,.084);
      wheel.rotation.z=Math.PI/2;
      const hub=piece(body,cylinderGeometry,rust,x,.078,z,.044,.055,.044);
      hub.rotation.z=Math.PI/2;
    }
  }
  for (let x=-.28;x<=.286;x+=.052) {
    rod(body,wire,at(x*.82,low,front*.93),at(x,high,front),.004);
    rod(body,wire,at(x*.82,low,rear),at(x*.82,low,front),.004);
  }
  for (let y=low;y<=high+.01;y+=.057) rod(body,wire,at(-width(y),y,front),at(width(y),y,front),.004);
  rod(body,steel,at(-.315,1.01,-.60),at(.315,1.01,-.60),.019);
  rod(body,material('#513c36'),at(-.248,1.01,-.60),at(.225,1.01,-.60),.025);
  for (let x=-.20;x<.23;x+=.023) rod(body,wire,at(x,.85,-.488),at(x,.99,-.547),.004);
  const divider=box(body,plywood,0,.65,-.12,.49,.38,.024);
  divider.rotation.x=-.1;
  blob(body,cloth,0,.738,-.306,.244,.084,.178);
  blob(body,fleece,.012,.766,-.350,.205,.044,.132);
  blob(body,cloth,0,.881,-.467,.163,.077,.073);
  for (const side of [-1,1]) {
    const x=.109*side;
    rod(body,fleece,at(x-.055,.72,-.143),at(x+.055,.72,-.143),.022);
    rod(body,fleece,at(x-.055,.79,-.147),at(x+.055,.79,-.147),.021);
    rod(body,belt,at(.126*side,.943,-.52),at(.015*side,.772,-.247),.013);
  }
  box(body,rust,0,.777,-.237,.057,.024,.028);
  const windbreak=box(body,jug,.203,.815,-.249,.035,.18,.26);
  windbreak.rotation.z=.11;
  rod(body,belt,at(.165,1.01,-.60),at(.220,.884,-.57),.005);
  const ring=new T.Mesh(new T.TorusGeometry(.035,.009,6,14),material('#a77e50',.56));
  ring.position.set(.22,.865,-.565);
  body.add(ring);
  box(body,jug,.114,.51,.182,.19,.32,.203).rotation.z=.26;
  rod(body,rust,at(-.15,.48,.02),at(.08,.52,.34),.027);

  const pattern=fabricPattern();
  const vertices=[], uv=[], indices=[];
  for (let row=0;row<5;row++) for (let i=0;i<13;i++) {
    const t=i/12, angle=t*Math.PI;
    const x=-.323*Math.cos(angle), y=.86+.305*Math.sin(angle);
    const z=-.57+row*.085+(row===4?.027*Math.sin(i*2.7):0);
    if (row===0 && i) rod(body,rust,at(-.323*Math.cos((i-1)*Math.PI/12),.86+.30*Math.sin((i-1)*Math.PI/12),z),at(x,y,z),.009);
    vertices.push(x,y-.016*Math.sin(row*2+i),z);
    uv.push(t,row/4);
    if (row && i && !(row===4 && i>8)) {
      const n=row*13+i;
      indices.push(n-14,n-13,n,n-14,n,n-1);
    }
  }
  const canopy=new T.BufferGeometry();
  canopy.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  canopy.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  canopy.setIndex(indices);
  canopy.computeVertexNormals();
  body.add(new T.Mesh(canopy,pattern));
  batch(body);
  const bounds=new T.Box3().setFromObject(tipped);
  body.position.y=-bounds.min.y+.025;
  return tipped;
}

export function albumModel() {
  const group=new T.Group();
  box(group,belt,0,.036,0,.30,.069,.236);
  box(group,paper,0,.044,.008,.291,.042,.230);
  box(group,cloth,0,.068,0,.3,.011,.24);
  box(group,canvas,-.143,.04,0,.025,.083,.24);
  for(const x of [-.081,.086]) box(group,belt,x,.076,0,.017,.009,.254);
  batch(group);
  return group;
}

export function rollModel() {
  const group=new T.Group();
  for(let i=0;i<3;i++) blob(group,canvas,0,.078+i*.058,(i-1)*.044,.185,.044,.067);
  for (const x of [-.105,.105]) box(group,belt,x,.122,0,.016,.118,.165);
  rod(group,steel,at(-.23,.11,.04),at(.20,.11,.04),.018);
  batch(group);
  return group;
}

export function shelterObjects() {
  const bed=new T.Group(), bench=new T.Group(), pipe=new T.Group();
  for(const x of [-.31,.31]) for(const z of [-.73,.73]) rod(bed,rust,at(x,0,z),at(x,.23,z),.026);
  box(bed,plywood,0,.22,0,.71,.054,1.7);
  box(bed,cloth,0,.263,0,.67,.064,1.65);
  blob(bed,fleece,0,.31,-.63,.27,.056,.164);
  box(bed,canvas,0,.303,.234,.665,.036,1.126);
  for(const x of [-.59,.59]) for(const z of [-.29,.29]) box(bench,plywood,x,.40,z,.080,.8,.082);
  box(bench,plywood,0,.81,0,1.34,.083,.69);
  box(bench,rust,-.43,.916,-.106,.22,.15,.21);
  rod(bench,steel,at(-.07,.864,-.12),at(.37,.864,.11),.019);
  box(bench,canvas,.43,.9,-.09,.27,.10,.19);
  rod(pipe,rust,at(0,0,0),at(0,.85,0),.055);
  rod(pipe,steel,at(0,.85,0),at(0,.85,.26),.04);
  rod(pipe,steel,at(0,.85,.26),at(0,.70,.26),.032);
  rod(pipe,steel,at(-.12,.94,.03),at(.12,.94,.03),.014);
  blob(pipe,rust,0,.88,.03,.056,.075,.057);
  for(const group of [bed,bench,pipe]) batch(group);
  return {bed,bench,pipe};
}

export function underpassDebris(ground,x,z,rubble=null) {
  const group=new T.Group();
  const grit=[material('#494538'),material('#726957'),material('#927f64')];
  if (rubble) for (const mat of grit) {mat.map=rubble;mat.color.set('#c3b59c');}
  const waste=[material('#a89a81'),material('#666a57'),material('#503e32')];
  for(let i=0;i<78;i++) {
    const place=random()*Math.PI*2, range=.8+random()*3.4;
    const px=x+Math.cos(place)*range,pz=z+Math.sin(place)*range;
    const y=ground(px,pz);
    if (y<-3.04) continue;
    const fragment=box(group,grit[i%3],px,y+.019,pz,.027+random()*.16,.016+random()*.042,.035+random()*.17);
    fragment.rotation.set(random()*.35,random()*6.28,random()*.38);
  }
  for(let i=0;i<13;i++) {
    const px=x-2.4+random()*3.7,pz=z-3.5+random()*1.1;
    const fragment=box(group,waste[i%3],px,ground(px,pz)+.026,pz,.08+random()*.17,.021+random()*.036,.062+random()*.18);
    fragment.rotation.set(random()*.38,random()*6.28,random()*.31);
  }
  const tyre=new T.Mesh(new T.TorusGeometry(.30,.084,8,24),rubber);
  tyre.rotation.set(1.34,.12,.5);
  tyre.position.set(x-1.36,ground(x-1.36,z+2.28)+.105,z+2.28);
  group.add(tyre);
  batch(group);
  return group;
}

let shadowFinish;
export function groundShadow(width,depth) {
  if (!shadowFinish) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d'),shade=ctx.createRadialGradient(32,32,5,32,32,32);
    shade.addColorStop(0,'#211b11a1');
    shade.addColorStop(.44,'#211b116e');
    shade.addColorStop(1,'#211b1100');
    ctx.fillStyle=shade;
    ctx.fillRect(0,0,64,64);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    shadowFinish=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false});
  }
  const shadow=new T.Mesh(new T.PlaneGeometry(width,depth),shadowFinish);
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}

export function springFlowers() {
  const group=new T.Group();
  const leaf=material('#485436'), flower=material('#7d6389',.84), bloom=material('#a585a5');
  for(let i=0;i<21;i++) {
    const x=(random()-.5)*1.6,z=(random()-.5)*.84,h=.14+random()*.19;
    const lean=(random()-.5)*.08;
    rod(group,leaf,at(x,0,z),at(x+lean,h,z),.009);
    blob(group,leaf,x-.034,h*.43,z,.071,.019,.019).rotation.z=.65;
    for(let j=0;j<3;j++) {
      const theta=Math.PI*2*j/3+i, dx=Math.cos(theta)*.021,dz=Math.sin(theta)*.021;
      blob(group,j%2?bloom:flower,x+lean+dx,h-j*.031,z+dz,.029,.025,.029);
    }
  }
  batch(group);
  return group;
}
