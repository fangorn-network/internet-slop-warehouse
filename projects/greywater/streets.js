import * as T from 'three';
import { noise2, rng } from '../../parts/worldgen.js';
import { metricUV } from '../mercy-moving/materials.js';
import { banks, parking, streetNames, strokes } from './plan.js';
import { material, sign } from './buildings.js';

function noisemap(base, tones, seed) {
  const c=document.createElement('canvas');
  c.width=c.height=256;
  const ctx=c.getContext('2d'), r=rng(seed);
  ctx.fillStyle=base;
  ctx.fillRect(0,0,256,256);
  for(let i=0;i<9000;i++){
    ctx.fillStyle=tones[i%tones.length];
    ctx.fillRect(r()*256,r()*256,.5+r()*4,1+r()*2);
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}

export function makeStreets(scene, roadData, atlas, lots, seed, vegetation, paving) {
  const r=rng(seed ^ 91), environment=new T.Group();
  scene.add(environment);
  const streetObstacles = [], contactSurfaces = [];
  const add=(geometry,mat,x,y,z,parent=environment)=>{
    const m=new T.Mesh(geometry,mat);
    m.position.set(x,y,z);
    m.receiveShadow=true;
    parent.add(m);
    return m;
  };
  const box=(mat,x,y,z,w,h,d)=>add(metricUV(new T.BoxGeometry(w,h,d),mat),mat,x,y,z);
  const { lawn, lawnNormal, spruce, birch } = vegetation;
  lawn.colorSpace = T.SRGBColorSpace;
  for (const map of [lawn,lawnNormal]) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
  }
  const ground = material('#d7c69a', .96, {
    map:lawn, normalMap:lawnNormal, normalScale:new T.Vector2(.44,.44), vertexColors:true,
  });
  const concrete=material('#c4c1b9',.98,paving.sidewalk);
  concrete.userData.tileSize=[2.5,2.5];
  const wet=material('#c1bcaf',.98,paving.road);
  const gravel=material('#868379',.94,{map:noisemap('#75746a',['#34363662','#b5ad9054','#d2cabb28'],1)});
  const asphalt=material('#aeab9f',.94,paving.wornRoad);
  const water=material('#879ba2',.38,{metalness:.19,map:noisemap('#505d61',['#bfd1d254','#374d5662','#85939950'],8)});
  function plane(mat,x,y,z,w,d,tile) {
    const g=new T.PlaneGeometry(w,d,mat===ground?Math.ceil(w/3):1,mat===ground?Math.ceil(d/3):1);
    g.rotateX(-Math.PI/2);
    if(mat.map) {
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/tile,uv.getY(i)*d/tile);
    }
    if (mat === ground) {
      const p = g.attributes.position, colors = [];
      const green = new T.Color('#c1c6a3'), dry = new T.Color('#d9bc98');
      for (let i=0;i<p.count;i++) {
        const wx=p.getX(i)+x, wz=p.getZ(i)+z;
        const sample = noise2(wx/8,wz/8,seed)*.68 + noise2(wx/2.5,wz/2.5,seed+8)*.32;
        colors.push(...green.clone().lerp(dry,Math.min(1,sample*1.35)).toArray());
      }
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    }
    return add(g,mat,x,y,z);
  }
  plane(ground,-200,-.045,0,458,430,2.65);
  plane(ground,201,-.045,0,296,430,2.65);
  plane(water,41,-.92,0,24,430,3);
  for (const x of banks) {
    const embankment=box(atlas.stone,x,-.56,0,.9,1.13,410);
    embankment.receiveShadow=true;
  }
  const asphaltMats={road:wet,shoulder:atlas.stone,sidewalk:concrete,marking:material('#b5ae8a',.9)};
  const f32=str=>new Float32Array(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer);
  const u32=str=>new Uint32Array(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer);
  for(const [name,b] of Object.entries(roadData)) {
    const positions=f32(b.p), normals=f32(b.n), uvs=new Float32Array(positions.length/3*2);
    const uvScale=name==='road'?.31:name==='sidewalk'?.4:1/3.3;
    for(let i=0;i<positions.length;i+=3) {
      uvs[i/3*2]=positions[i]*uvScale;
      uvs[i/3*2+1]=positions[i+1]*uvScale;
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.BufferAttribute(positions,3));
    geom.setAttribute('normal',new T.BufferAttribute(normals,3));
    geom.setAttribute('uv',new T.BufferAttribute(uvs,2));
    geom.setIndex(new T.BufferAttribute(u32(b.i),1));
    geom.rotateX(-Math.PI/2);
    const mesh=add(geom,asphaltMats[name]??wet,0,name==='marking'?.039:.006,0);
    if(name!=='marking')contactSurfaces.push(mesh);
  }
  box(concrete,41,-.38,0,27,.72,15.4);
  const galvanized=material('#777d76',.76), pole=material('#535550');
  for(const z of [-7.5,7.5]){
    contactSurfaces.push(box(galvanized,41,.96,z,26,.14,.14));
    contactSurfaces.push(box(galvanized,41,.58,z,26,.105,.095));
    for(let x=28;x<=54;x+=2.15)box(galvanized,x,.48,z,.15,.96,.15);
  }
  for(const x of [34,47])box(concrete,x,-1.26,0,1.4,2.2,10.8);

  for(const lot of lots) {
    const front=lot.z-lot.side*lot.depth/2;
    const home=['cedar','cottage','duplex'].includes(lot.kind);
    const connector=lot.kind==='post' ? -.19*lot.width*lot.side : 0;
    plane(home?concrete:gravel,lot.x+connector,-.012,front-lot.side*1.85,home?1.65:lot.width-.7,4.8,2.65);
    if (!home) {
      plane(gravel,lot.x,-.018,lot.z+lot.side*2,lot.width+.65,lot.depth+3.5,2.8);
      if (['garage','mill','utility'].includes(lot.kind)) {
        plane(asphalt,lot.x,-.01,lot.z+lot.side*(lot.depth/2+3.2),lot.width+.9,6.4,1/.31);
        for (let i=-2;i<=2;i++) box(asphaltMats.marking,lot.x+i*2.47,-.002,lot.z+lot.side*(lot.depth/2+3.2),.055,.006,4.4);
      }
    }
  }

  // Concrete sidewalk joints and occasional darker asphalt repairs follow the street axes.
  const joint=material('#69675e'), patch=material('#87847a',.95,paving.wornRoad);
  for(let x=-85;x<94;x+=3){
    if(x>27&&x<55||Math.abs(x+48)<9||Math.abs(x-76)<9)continue;
    for(const z of [-6.38,6.38]) box(joint,x,.024,z,.021,.008,1.5);
    if(r()<.57){
      const z=(r()-.5)*6.1;
      plane(patch,x+r()*.8,.023,z,.35+r()*1.2,.28+r()*.63,2.5).rotation.y=r()*.36;
    }
  }
  const dark=material('#343a37'), bark=material('#4b443a'), amber=material('#d3c5a1',.58,{emissive:'#e0b77d',emissiveIntensity:.32});
  const understory=material('#4d5946');
  const treeTemplates = { spruce, birch };
  const treeBounds = Object.fromEntries(Object.entries(treeTemplates).map(([id,tree])=>[id,new T.Box3().setFromObject(tree)]));
  const cylinder = (mat,x,y,z,r0,r1,h,s=7) => add(new T.CylinderGeometry(r0,r1,h,s),mat,x,y,z);
  function limb(a,b,width,mat=bark){
    const start=new T.Vector3(...a), end=new T.Vector3(...b), mid=start.clone().lerp(end,.5);
    const m=cylinder(mat,mid.x,mid.y,mid.z,width*.5,width,start.distanceTo(end),6);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
  }
  function tree(x,z,h,species) {
    streetObstacles.push({ x, z, radius: .19 });
    if (species in treeTemplates) {
      const model=treeTemplates[species].clone(true);
      const bounds=treeBounds[species];
      const scale=h/(bounds.max.y-bounds.min.y);
      model.scale.setScalar(scale);
      model.rotation.y=r()*Math.PI*2;
      model.position.set(x,-bounds.min.y*scale,z);
      environment.add(model);
      return;
    }
    cylinder(bark,x,h*.46,z,.046,.18,h*.94);
    for(let i=0;i<12;i++){
      const a=r()*Math.PI*2, base=h*(.35+r()*.44), reach=h*(.11+r()*.17);
      const sx=Math.cos(a)*reach, sz=Math.sin(a)*reach;
      const end=[x+sx,base+h*.21,z+sz];
      limb([x,base,z],end,.065);
      for(const side of [-1,1]) {
        const tip=[end[0]+sx*.4+sz*.23*side,end[1]+h*.083,end[2]+sz*.4-sx*.23*side];
        limb(end,tip,.029);
        limb(tip,[tip[0]+sx*.18,tip[1]+h*.083,tip[2]+sz*.18],.015);
      }
    }
  }
  for (const x of [-81,-66,-29,-10,22,58,86]) {
    cylinder(pole,x,3.3,-6.9,.053,.075,6.6);
    streetObstacles.push({ x, z: -6.9, radius: .08 });
    limb([x,6.21,-6.9],[x,6.5,-5.4],.038,pole);
    box(amber,x,6.48,-5.31,.25,.09,.55);
    box(dark,x,6.56,-5.31,.29,.098,.61);
  }
  const utilityPoles=[-81,-66,-39,-9,19];
  for (const x of utilityPoles) {
    cylinder(bark,x,4.05,7.1,.081,.13,8.1);
    box(bark,x,7.64,7.1,.19,.12,1.12);
    streetObstacles.push({ x, z:7.1, radius:.13 });
  }
  for (let i=1;i<utilityPoles.length;i++) {
    const a=utilityPoles[i-1], b=utilityPoles[i];
    for (const z of [6.72,7.48]) {
      const curve=new T.CatmullRomCurve3([new T.Vector3(a,7.77,z),new T.Vector3((a+b)/2,7.13,z),new T.Vector3(b,7.77,z)]);
      add(new T.TubeGeometry(curve,10,.016,4),dark,0,0,0);
    }
  }
  for (const x of [-75,-53,-29,-12,8,20,60,88]) {
    const z=5.10;
    box(dark,x,.019,z,.48,.022,.26);
    for(let k=-3;k<=3;k++)box(galvanized,x+k*.061,.03,z,.027,.009,.24);
  }
  const positions=[[-81,27],[-71,-26],[-58,21],[-52,-25],[-40,-23],[-32,25],[-12,24],[7,-28],[23,26],[25,-40],[59,-29],[60,29],[67,30],[87,28],[91,-29],[-86,-46],[26,48]];
  for (const [i,[x,z]] of positions.entries()) tree(x,z,4.8+r()*4.0,i%4===0?'spruce':i%3===0?'birch':'bare');
  for(let k=0;k<43;k++){
    const side=k%2?1:-1, x=side>0?56+r()*14:24-r()*3, z=(r()-.5)*135;
    if(Math.abs(z)<9||lots.some(lot=>Math.abs(lot.x-x)<lot.width/2+.6&&Math.abs(lot.z-z)<lot.depth/2+3))continue;
    if(k%3===0)tree(x,z,3.5+r()*4,k%2===0?'spruce':k%5===0?'birch':'bare');
    else add(new T.IcosahedronGeometry(.35+r()*.39,0),understory,x,.25,z).scale.set(1,.72,1.45);
  }
  const stem = material('#777a72');
  const enamel = { ink:'#e8ead9', font:'bold 111px Arial' };
  function streetBlade(x,y,z,name,angle) {
    // Back each enamel plate separately so the reverse face remains readable.
    const group=new T.Group();
    group.position.set(x,y,z);
    group.rotation.y=angle;
    for (const side of [-1,1]) {
      const plate=sign(name,1.27,.24,'#285444',enamel);
      plate.position.z=side*.021;
      plate.rotation.y=side>0?0:Math.PI;
      group.add(plate);
    }
    environment.add(group);
  }
  function trafficSign(label,x,z,angle) {
    cylinder(stem,x,1.12,z,.034,.045,2.24);
    const shape = new T.Shape();
    const stop = label === 'STOP', sides = stop ? 8 : 4;
    for (let i=0;i<sides;i++) {
      const a=Math.PI/4*(stop?.5:1)+i*2*Math.PI/sides;
      const dx=Math.cos(a)*(stop?.395:.42), dy=Math.sin(a)*(stop?.395:.52);
      if(i===0)shape.moveTo(dx,dy);else shape.lineTo(dx,dy);
    }
    shape.closePath();
    const panel = add(new T.ShapeGeometry(shape), material(stop?'#832e29':'#c8c5b6',.76,{side:T.DoubleSide}),x,2.04,z);
    panel.rotation.y=angle;
    const face=sign(label,stop?.50:.52,stop?.26:.47,stop?'#832e29':'#c8c5b6',{
      ink:stop?'#f3eddb':'#262f2a',frame:false,font:stop?'bold 244px Arial':'bold 300px Arial',eyebrow:stop?undefined:'SPEED LIMIT',
    });
    face.position.set(x+Math.sin(angle)*.012,2.04,z+Math.cos(angle)*.012);
    face.rotation.y=angle;
    environment.add(face);
    streetObstacles.push({x,z,radius:.05});
  }
  const crossStreets = strokes.filter(stroke => Math.abs(stroke.heading-Math.PI/2)<.01);
  const avenues = strokes.filter(stroke=>Math.abs(stroke.heading)<.01);
  for(const cross of crossStreets) for(const avenue of avenues) {
    if(cross.x<avenue.x||cross.x>avenue.x+avenue.length||avenue.y<cross.y||avenue.y>cross.y+cross.length)continue;
    const x=cross.x+5.34, z=-avenue.y+7.72;
    trafficSign('STOP',x,z,0);
    streetBlade(x,2.63,z,streetNames[avenue.id],0);
    streetBlade(x,2.89,z,streetNames[cross.id],Math.PI/2);
    trafficSign('STOP',cross.x-5.32,-avenue.y-7.68,Math.PI);
  }
  trafficSign('25',-56,-7.83,-Math.PI/2);
  trafficSign('25',57,7.83,Math.PI/2);
  for(const {x,z} of parking) {
    for(const dx of [-2.9,2.9]) box(asphaltMats.marking,x+dx,.026,z,.075,.008,1.75);
  }
  for(const lot of lots) {
    if(lot.kind==='diner') {
      const z=lot.z-lot.side*(lot.depth/2+1.6), x=lot.x+lot.side*3.5;
      for(const dx of [-.65,.65]) box(bark,x+dx,.68,z,.102,1.36,.10);
      box(concrete,x,1.21,z,1.49,.74,.125);
      const board=sign('FRIDAY FISH FRY',1.36,.62,'#d3c9ab',{
        ink:'#3c3430',font:'bold 70px Arial',subtitle:'SERVING 4–8  •  CASH ONLY',
      });
      board.position.set(x,1.21,z-lot.side*.068);
      board.rotation.y=lot.side>0?Math.PI:0;
      environment.add(board);
      streetObstacles.push({x,z,radius:.49});
    }
  }
  // Tapered leaf ribbons with curved tips and separate seed heads, clustered on the landward bank.
  const stems = material('#fff0cf', .97, { side:T.DoubleSide, vertexColors:true });
  const form = rng(2419);
  const tuftGeometry = variant => {
    const positions=[], colors=[];
    const green=new T.Color('#706c43'), straw=new T.Color('#a99c6a'), seed=new T.Color('#887350');
    function quad(a,b,c,d,base,top) {
      positions.push(...a,...b,...c,...b,...d,...c);
      colors.push(...base.toArray(),...base.toArray(),...top.toArray(),...base.toArray(),...top.toArray(),...top.toArray());
    }
    for(let i=0;i<14;i++){
      const angle=form()*2*Math.PI, sx=Math.cos(angle), sz=Math.sin(angle);
      const height=.18+form()*.53, lean=.11+form()*.29, spread=.02+form()*.14;
      const width=.008+form()*.016;
      const base=green.clone().lerp(straw,form()*.74+variant*.08);
      const tip=straw.clone().lerp(seed,form()*.42);
      const points=[];
      for(let step=0;step<=4;step++){
        const t=step/4, bend=spread+lean*t*t, y=height*t*(1-.16*t);
        const half=width*(1-t*.985);
        points.push([[sx*bend-sz*half,y,sz*bend+sx*half],[sx*bend+sz*half,y,sz*bend-sx*half]]);
      }
      for(let step=1;step<=4;step++)quad(...points[step-1],...points[step],base,tip);
      if(i%4===0){
        const [lx,y,lz]=points.at(-1)[0];
        const half=.016+form()*.008;
        quad([lx-sz*half,y-.073,lz+sx*half],[lx+sz*half,y-.073,lz-sx*half],
          [lx+sx*.016,y+.013,lz+sz*.016],[lx+sx*.016,y+.013,lz+sz*.016],seed,tip);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    return g;
  };
  const plant=new T.Object3D();
  for(let variant=0;variant<3;variant++){
    const reeds=new T.InstancedMesh(tuftGeometry(variant),stems,68);
    for(let i=0;i<reeds.count;i++){
      const east=i%2===0, sign=i%4<2?-1:1;
      const along=9.4+Math.floor(i/8)*8.2+r()*3.9;
      plant.position.set(east?53.85+r()*2.7:28.15-r()*2.7,-.038,sign*along);
      const scale=.58+r()*.65;
      plant.rotation.set(0,r()*2*Math.PI,0);
      plant.scale.setScalar(scale);
      plant.updateMatrix();
      reeds.setMatrixAt(i,plant.matrix);
    }
    environment.add(reeds);
  }
  return { streetObstacles, contactSurfaces };
}
