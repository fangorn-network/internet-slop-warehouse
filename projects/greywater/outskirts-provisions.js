import * as T from 'three';
import { rng } from '../../parts/worldgen.js';
import { material } from './buildings.js';

function shared(resource) {
  resource.userData.shared=true;
  return resource;
}
const tin=shared(material('#a5a49a',.55,{metalness:.5}));
const rust=shared(material('#775447',.87));
const wood=shared(material('#75614a'));
const bark=shared(material('#554936'));
const cord=shared(material('#a18f6e'));
const clear=shared(material('#a6b9b7',.41,{transparent:true,opacity:.79,depthWrite:false}));
const plastic=shared(material('#354f56',.57));
const fuelPaint=shared(material('#8f5142',.69,{metalness:.29}));
const dark=shared(material('#343832'));
const box=shared(new T.BoxGeometry(1,1,1));
const tube=shared(new T.CylinderGeometry(1,1,1,18));
const round=shared(new T.SphereGeometry(1,14,8));
const neck=shared(new T.CylinderGeometry(.53,1,1,18));
const template=new Map();

function piece(root,geo,mat,w,h,d,x,y,z) {
  const mesh=new T.Mesh(geo,mat);
  mesh.scale.set(w,h,d);
  mesh.position.set(x,y,z);
  root.add(mesh);
  return mesh;
}
function texture(w,h,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=shared(new T.CanvasTexture(canvas));
  map.colorSpace=T.SRGBColorSpace;
  return map;
}
function label(color,name,line) {
  const map=texture(512,128,(ctx,w,h)=>{
    const r=rng(388+name.length);
    ctx.fillStyle='#d1c4a3';
    ctx.fillRect(0,0,w,h);
    for (let panel=0;panel<4;panel++) {
      const x=panel*128;
      ctx.fillStyle=color;
      ctx.fillRect(x,10,128,93);
      ctx.fillStyle='#ede2bb';
      ctx.fillRect(x,19,128,3);
      ctx.fillRect(x,92,128,3);
      ctx.textAlign='center';
      ctx.fillStyle='#f4e9cf';
      ctx.font='bold 23px Georgia';
      ctx.fillText(name,x+64,59,118);
      ctx.font='bold 11px monospace';
      ctx.fillText(line,x+64,80,118);
    }
    for (let i=0;i<340;i++) {
      ctx.fillStyle=i%2?'#392b272b':'#dbc69b46';
      ctx.fillRect(r()*w,r()*h,1+r()*14,1+r()*4);
    }
  });
  return shared(material('#ffffff',.85,{map}));
}

function steelBar(root) {
  const shaft = [
    // Local z, offset from the centerline, and the two section radii.
    [-.288,0,.014,.013],[-.280,0,.019,.017],
    [.171,0,.018,.016],[.238,.002,.017,.014],
    [.276,.007,.020,.009],[.306,.015,.023,.006],
    [.338,.023,.022,.003],[.343,.024,.019,.002],
  ];
  const positions=[], uv=[], indices=[];
  const sides=8, stride=sides+1;
  for (const [z,y,w,h] of shaft) {
    for (let i=0;i<=sides;i++) {
      const angle=(i+.5)/sides*Math.PI*2;
      positions.push(Math.cos(angle)*w,.031+y+Math.sin(angle)*h,z);
      uv.push(i/sides,(z-shaft[0][0])/(shaft.at(-1)[0]-shaft[0][0]));
    }
  }
  for (let row=0;row<shaft.length-1;row++) {
    for (let i=0;i<sides;i++) {
      const a=row*stride+i, b=a+stride;
      indices.push(a,a+1,b,a+1,b+1,b);
    }
  }
  const faceStart=indices.length;
  for (let i=1;i<sides-1;i++) {
    const end=(shaft.length-1)*stride;
    indices.push(0,i+1,i,end,end+i,end+i+1);
  }
  const geometry=shared(new T.BufferGeometry());
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Weld the smooth longitudinal seam without losing its texture coordinates.
  const normal=geometry.attributes.normal;
  const n=new T.Vector3(), other=new T.Vector3();
  for (let row=0;row<shaft.length;row++) {
    const a=row*stride, b=a+sides;
    n.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,n.x,n.y,n.z);
    normal.setXYZ(b,n.x,n.y,n.z);
  }
  geometry.addGroup(0,faceStart,0);
  geometry.addGroup(faceStart,indices.length-faceStart,1);

  const steelMap=texture(128,512,(ctx,w,h)=>{
    const random=rng(1847);
    ctx.fillStyle='#676963';
    ctx.fillRect(0,0,w,h);
    for (let x=0;x<w;x+=16) {
      const facet=ctx.createLinearGradient(x,0,x+16,0);
      facet.addColorStop(0,'#b7b5a54d');
      facet.addColorStop(.25,'#88887e00');
      facet.addColorStop(1,'#26272455');
      ctx.fillStyle=facet;
      ctx.fillRect(x,0,16,h);
    }
    for (let i=0;i<240;i++) {
      ctx.fillStyle=['#2e29265f','#83504065','#a2725261','#31352f5e'][i%4];
      ctx.fillRect(random()*w,random()*h,1+random()*7,1+random()*13);
    }
    for (let i=0;i<92;i++) {
      ctx.fillStyle=i%2?'#c1c0ab6c':'#30322d87';
      ctx.fillRect(random()*w,random()*h,.45+random(),2+random()*15);
    }
  });
  const steel=shared(material('#ffffff',.66,{map:steelMap,metalness:.62}));
  const tip=shared(material('#89887c',.51,{metalness:.67}));
  const bar=new T.Mesh(geometry,[steel,tip]);
  bar.name='Scored steel shank';
  root.add(bar);

  const wrapMap=texture(128,128,(ctx,w,h)=>{
    const random=rng(9302);
    ctx.fillStyle='#45423a';
    ctx.fillRect(0,0,w,h);
    for (let y=-18;y<h;y+=18) {
      ctx.strokeStyle='#262821';
      ctx.lineWidth=2.4;
      ctx.beginPath();
      ctx.moveTo(0,y);
      ctx.lineTo(w,y+18);
      ctx.stroke();
      ctx.strokeStyle='#7b6e57';
      ctx.lineWidth=.9;
      ctx.beginPath();
      ctx.moveTo(0,y+2);
      ctx.lineTo(w,y+20);
      ctx.stroke();
    }
    for (let i=0;i<360;i++) {
      ctx.fillStyle=i%2?'#8b7d5b50':'#211e1860';
      ctx.fillRect(random()*w,random()*h,.7+random()*4,.5+random());
    }
  });
  const grip=shared(material('#ffffff',.96,{map:wrapMap}));
  piece(root,tube,grip,.023,.15,.023,0,.031,-.164).rotation.x=Math.PI/2;
}

export function provisionModel(kind) {
  if (template.has(kind)) return template.get(kind).clone(true);
  const root=new T.Group();
  root.name=kind;
  if (kind==='wood') {
    for (const [x,y,yaw,length] of [[-.098,.047,-.14,.41],[.022,.045,.04,.47],[.108,.046,.16,.44],[-.045,.099,.12,.43],[.049,.101,-.10,.40]]) {
      const plank=piece(root,box,wood,.048,.035,length,x,y,0);
      plank.rotation.set(.04,yaw,.13);
      piece(root,box,bark,.042,.031,.004,x+length/2*Math.sin(yaw),y,length/2).rotation.y=yaw;
    }
    for (const z of [-.12,.10]) {
      const loop=piece(root,shared(new T.TorusGeometry(.1,.009,5,18)),cord,1.46,.58,1,0,.064,z);
      loop.rotation.z=.04;
    }
    piece(root,round,cord,.027,.015,.023,.04,.125,.095);
  } else if (kind==='fuel') {
    piece(root,box,fuelPaint,.265,.297,.124,0,.165,0);
    const top=piece(root,box,fuelPaint,.250,.075,.112,0,.319,0);
    top.rotation.z=-.12;
    for (const x of [-.071,.071]) piece(root,box,fuelPaint,.027,.063,.045,x,.362,0);
    piece(root,box,dark,.163,.023,.047,0,.397,0);
    piece(root,tube,tin,.033,.026,.033,.106,.356,0).rotation.z=-.22;
    for (const z of [-.064,.064]) {
      piece(root,box,rust,.244,.015,.012,0,.047,z);
      for (const angle of [-.68,.68]) piece(root,box,rust,.019,.200,.012,0,.177,z).rotation.z=angle;
    }
  } else if (kind==='plank') {
    piece(root,box,wood,.11,.038,.74,0,.031,0);
    for (const z of [-.28,-.24,.27]) piece(root,tube,rust,.006,.007,.006,-.034,.053,z);
  } else if (kind==='rod') {
    steelBar(root);
  } else if (kind==='bat') {
    const barrel=shared(new T.CylinderGeometry(.035,.017,.63,14));
    piece(root,barrel,wood,1,1,1,0,.039,.025).rotation.x=Math.PI/2;
    piece(root,tube,dark,.018,.20,.018,0,.039,-.208).rotation.x=Math.PI/2;
    piece(root,tube,wood,.024,.019,.024,0,.039,-.322).rotation.x=Math.PI/2;
  } else if (kind==='water'||kind==='ditchWater'||kind==='tapWater') {
    const clean=kind==='water', fill=clean?clear:plastic;
    piece(root,tube,fill,.051,.176,.051,0,.096,0);
    piece(root,neck,fill,.050,.044,.050,0,.202,0);
    piece(root,tube,fill,.027,.038,.027,0,.235,0);
    piece(root,tube,clean?plastic:rust,.030,.022,.030,0,.256,0);
    const paper=label(clean?'#466572':'#625844',clean?'WATER':kind==='tapWater'?'TAP SAMPLE':'RUNOFF',clean?'500 mL':'UNTREATED');
    piece(root,tube,paper,.052,.067,.052,0,.109,0);
    for (const y of [.026,.046,.157,.178]) piece(root,tube,fill,.052,.009,.052,0,y,0);
  } else {
    const flavor={
      beans:['BEANS','#824936','IN TOMATO SAUCE'],
      peaches:['PEACHES','#9a642c','SLICED IN SYRUP'],
      badTin:['PORK','#635e42','IN NATURAL JUICES'],
      dogFood:['DOG FOOD','#715248','MIXED DINNER'],
    }[kind];
    const bad=kind==='badTin';
    piece(root,tube,label(flavor[1],flavor[0],flavor[2]),.071,.137,.071,0,.076,0);
    for (const y of [.009,.147]) piece(root,tube,bad?rust:tin,.074,.012,.074,0,y,0);
    for (const y of [.017,.137]) piece(root,tube,tin,.072,.006,.072,0,y,0);
    if (bad) piece(root,round,rust,.066,.022,.065,0,.149,0);
    const pull=shared(new T.TorusGeometry(.014,.005,5,14));
    piece(root,pull,tin,.68,1.25,.65,.008,bad?.168:.157,-.016).rotation.x=Math.PI/2;
  }
  template.set(kind,root);
  return root.clone(true);
}

export function campModel(scene,rocks) {
  const root=new T.Group(), fire=new T.Group();
  root.name='Campfire';
  root.add(fire);
  const scatter=rng(291);
  for (let i=0;i<10;i++) {
    const angle=(i+scatter()*.33)*Math.PI/5;
    const distance=.29+scatter()*.068;
    const {geometry,mat}=rocks[i%rocks.length];
    const stone=new T.Mesh(geometry,mat);
    stone.position.set(Math.cos(angle)*distance,-.015,Math.sin(angle)*distance);
    const width=.128+scatter()*.119;
    stone.scale.set(width,width*.72,width*.87);
    stone.rotation.y=angle+scatter()*2;
    root.add(stone);
  }
  for (const [i,yaw] of [.21,1.29,2.26,2.88].entries()) {
    const stick=piece(root,box,i%2?dark:bark,.055+i*.006,.043,.35+i*.024,
      (i-1.5)*.034,.05+i*.019,(i-1.2)*.039);
    stick.rotation.set(i%2?.29:-.22,yaw,.14);
  }
  const flameTime={value:0};
  const flameMaterial=new T.ShaderMaterial({
    uniforms:{clock:flameTime},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`
      varying vec2 at;
      void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 at;
      uniform float clock;
      void main(){
        float h=at.y;
        float tongue=sin(h*10.+clock*9.)*.09*h+sin(h*18.-clock*5.)*.045*h;
        float width=.46*pow(1.-h,.74)*(.83+.15*sin(clock*13.+h*9.));
        float edge=width-abs(at.x-.5-tongue);
        float fade=smoothstep(0.,.11,edge)*smoothstep(.02,.21,h)*(1.-smoothstep(.68,.98,h));
        vec3 heat=mix(vec3(1.,.70,.30),vec3(.97,.29,.035),smoothstep(.09,.79,h));
        gl_FragColor=vec4(heat,fade*.82);
      }
    `,
  });
  const flames=[];
  for (let i=0;i<4;i++) {
    const tongue=new T.Mesh(new T.PlaneGeometry(.31,.49),flameMaterial);
    tongue.position.set(Math.sin(i*2.4)*.085,.25,Math.cos(i*2.4)*.08);
    tongue.rotation.y=i*Math.PI/4;
    fire.add(tongue);
    flames.push(tongue);
  }
  const embers=new T.Mesh(new T.CircleGeometry(.22,16).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:'#d3662d',transparent:true,opacity:.38,depthWrite:false,blending:T.AdditiveBlending}));
  embers.position.y=.046;
  fire.add(embers);
  const light=new T.PointLight('#f0a353',0,7,2);
  light.position.y=.39;
  root.add(light);
  root.visible=false;
  scene.add(root);
  return (camp,lit,t,lightNear)=>{
    root.visible=Boolean(camp);
    if (!camp) return;
    root.position.set(camp.x,camp.y+.012,camp.z);
    fire.visible=lit;
    light.visible=lit&&lightNear;
    light.intensity=lit?2.7+.5*Math.sin(t*13)+.27*Math.cos(t*21):0;
    flameTime.value=t;
    embers.material.opacity=.34+Math.sin(t*9)*.095;
    flames.forEach((flame,i)=>{
      flame.scale.y=.65+.39*Math.sin(t*8+i*4)**2;
      flame.rotation.z=Math.sin(t*5+i)*.25;
    });
  };
}
