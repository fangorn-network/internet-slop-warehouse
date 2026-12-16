import * as T from 'three';
import { createPerson } from '../roadside-inn/people.js';

const catalog={
  player:{height:1.71,coat:'#3a4541',hem:.88,waist:.168,backpack:true},
  ada:{height:1.70,coat:'#3a434e',hem:.73,waist:.172,scarf:'#766857',satchel:true},
  neighbor:{height:1.66,coat:'#594a3a',hem:.88,waist:.173,scarf:'#788074'},
  eliot:{height:1.77,coat:'#33312c',hem:.60,waist:.167,scarf:'#4a4540',redCuff:true},
};
const paint=(color,roughness=.95)=>new T.MeshStandardMaterial({color,roughness,side:T.DoubleSide});
const seam=paint('#28271f'), zipper=paint('#737364',.62);
const buckle=new T.BoxGeometry();

function weather(material,color) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 burialCloth;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n burialCloth=position;');
    shader.fragmentShader='varying vec3 burialCloth;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 fiber=burialCloth*180.0;
      float grain=fract(sin(dot(floor(fiber),vec3(12.9898,78.233,43.12)))*43758.5453);
      float rub=sin(burialCloth.x*37.0+sin(burialCloth.y*54.0))*sin(burialCloth.y*24.0+burialCloth.z*47.0);
      float faded=smoothstep(.35,.93,rub)*.15;
      diffuseColor.rgb*=.82+.15*grain+faded;
      diffuseColor.rgb+=vec3(.067,.054,.036)*faded;
    `);
  };
  material.customProgramCacheKey=()=> 'burial-coat-'+color;
  return material;
}

function garment(sections,material,open=.045) {
  const vertices=[], uv=[], faces=[], count=27;
  for(const [row,[y,w,d,front]] of sections.entries()) {
    for(let i=0;i<count;i++) {
      const u=i/(count-1),a=open+u*(Math.PI*2-2*open);
      const folds=1+.037*Math.sin(a*7+row*.62)+.026*Math.sin(a*11-row*.18);
      vertices.push(w*Math.sin(a)*folds,y+.012*Math.sin(a*3+row*.7),d*Math.cos(a)*folds+front);
      uv.push(u,y);
      if(i && row){
        const n=row*count+i;
        faces.push(n-count-1,n-1,n,n-count-1,n,n-count);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return new T.Mesh(geometry,material);
}

function box(finish,x,y,z,w,h,d) {
  const mesh=new T.Mesh(buckle,finish);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  return mesh;
}

function strip(finish,points,thickness) {
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return new T.Mesh(new T.TubeGeometry(curve,12,thickness,5,false),finish);
}

function sleeve(from,to,radii,finish) {
  const direction=to.clone().sub(from);
  const geometry=new T.LatheGeometry(radii.map(([width,along])=>new T.Vector2(width,along*direction.length())),13);
  const mesh=new T.Mesh(geometry,finish);
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());
  return mesh;
}

export function dressResident(source,key,wool=null) {
  const design=catalog[key];
  const actor=createPerson(source,{height:design.height,tint:design.coat});
  const group=new T.Group();
  group.add(actor.root);
  actor.root.updateMatrixWorld(true);
  const meters=design.height/1.70;
  const z=(value)=>value*meters;
  const coat=weather(paint(design.coat),design.coat);
  if (wool) coat.map=wool;
  const collar=weather(paint(design.scarf??'#585349'),design.scarf??'#585349');
  const chest=new T.Group();
  const waist=design.waist;
  chest.add(garment([
    [z(design.hem),waist+.054,.148,0],
    [z(.97),waist+.027,.139,0],
    [z(1.09),waist,.132,0],
    [z(1.21),waist+.024,.150,0],
    [z(1.32),waist+.037,.133,-.008],
    [z(1.42),waist+.005,.108,-.01],
    [z(1.47),.104,.094,-.01],
  ],coat));
  chest.add(garment([[z(1.405),.126,.121,-.007],[z(1.457),.133,.113,-.004],
    [z(1.502),.119,.108,-.007]],collar,.66));
  const front=design.hem<.8?.17:.154, pocketY=z(design.hem<.8?1.03:1.01);
  chest.add(box(coat,-.105,pocketY,front,.084,.093,.025));
  chest.add(box(collar,-.105,pocketY+.031,front+.018,.089,.021,.018));
  chest.add(strip(seam,[[.005,z(design.hem+.014),.150],[.006,z(1.05),.139],[.004,z(1.19),.161],[.008,z(1.38),.125]],.006));
  chest.add(box(zipper,.008,z(1.355),.136,.018,.029,.015));
  if (design.satchel) {
    chest.add(box(collar,-.164,z(.96),.075,.149,.19,.116));
    chest.add(strip(seam,[[.14,z(1.425),.051],[.078,z(1.276),.148],[-.085,z(1.098),.155],[-.157,z(1.04),.100]],.012));
    chest.add(box(zipper,-.157,z(.991),.14,.025,.027,.012));
  }
  if (design.backpack) {
    chest.add(box(collar,0,z(1.172),-.170,.286,.366,.127));
    chest.add(box(seam,0,z(1.027),-.172,.267,.019,.140));
  }
  group.add(chest);
  group.updateMatrixWorld(true);
  actor.bones.spine.attach(chest);
  const cuff=design.redCuff?weather(paint('#7b362f'),'red cuff'):seam;
  for(let i=0;i<2;i++) {
    const arm=actor.bones.arms[i], forearm=actor.bones.forearms[i], hand=actor.bones.hands[i];
    if (!arm || !forearm || !hand) continue;
    const shoulder=arm.getWorldPosition(new T.Vector3());
    const elbow=forearm.getWorldPosition(new T.Vector3());
    const wrist=hand.getWorldPosition(new T.Vector3());
    const upper=sleeve(shoulder,elbow,[[.095,-.12],[.098,.19],[.071,.76],[.069,1.11]],coat);
    const lower=sleeve(elbow,wrist,[[.069,-.08],[.070,.21],[.050,.75],[.044,.99]],coat);
    const band=sleeve(elbow,wrist,[[.048,.74],[.047,.76],[.046,.91],[.045,.93]],i===0?cuff:seam);
    group.add(upper,lower,band);
    group.updateMatrixWorld(true);
    arm.attach(upper);
    forearm.attach(lower);
    forearm.attach(band);
  }
  if (design.redCuff) {
    // Eliot's silhouette is entirely fabric and leather. Keep the donor rig
    // and its walk cycle, but remove the casual clothing and exposed skin.
    actor.root.traverse(node=>{if (node.isSkinnedMesh) node.visible=false;});
    const lining=weather(paint('#302d27'),'charcoal wool');
    lining.map=wool;
    chest.add(garment([[z(.58),.177,.127,0],[z(.84),.173,.135,0],[z(1.07),.174,.130,0],
      [z(1.31),.178,.132,0],[z(1.45),.097,.088,-.005]],lining,.005));
    for (let i=0;i<2;i++) {
      const thigh=actor.bones.thighs[i], knee=actor.bones.knees[i], foot=actor.bones.feet[i];
      const hand=actor.bones.hands[i];
      if (hand) {
        const p=hand.getWorldPosition(new T.Vector3());
        const glove=new T.Mesh(new T.SphereGeometry(.058,9,6),seam);
        glove.scale.set(.59,1.28,.60);
        glove.position.copy(p).y-=.033;
        group.add(glove);group.updateMatrixWorld(true);hand.attach(glove);
      }
      if (!thigh || !knee || !foot) continue;
      const hip=thigh.getWorldPosition(new T.Vector3()), middle=knee.getWorldPosition(new T.Vector3());
      const ankle=foot.getWorldPosition(new T.Vector3());
      const upper=sleeve(hip,middle,[[.110,-.04],[.100,.30],[.080,1.10]],lining);
      const lower=sleeve(middle,ankle,[[.076,-.12],[.071,.27],[.055,.77],[.061,1.03]],lining);
      const boot=new T.Mesh(new T.CapsuleGeometry(.057,.135,4,9),seam);
      boot.rotation.x=Math.PI/2;
      boot.position.set(ankle.x,.065,ankle.z+.049);
      boot.scale.z=.82;
      group.add(upper,lower,boot);
      group.updateMatrixWorld(true);
      thigh.attach(upper);knee.attach(lower);foot.attach(boot);
    }
    const head=actor.bones.head, center=head.getWorldPosition(new T.Vector3());
    const hood=new T.Group(), outer=weather(paint('#292826'),'wet black wool');
    outer.map=wool;
    const veil=paint('#211f1c');
    hood.name='Deep wool cowl';
    hood.position.set(center.x,center.y,center.z);
    hood.add(garment([[-.13,.173,.141,-.014],[-.06,.155,.148,-.018],
      [.065,.154,.151,-.013],[.171,.137,.139,-.025],[.230,.095,.112,-.054],
      [.267,.047,.075,-.088],[.277,.012,.022,-.107]],outer,.68));
    hood.add(garment([[-.11,.086,.116,.018],[-.02,.105,.125,.022],
      [.09,.111,.132,.014],[.171,.097,.124,.003],[.214,.065,.101,-.018]],veil,.01));
    hood.add(garment([[-.155,.18,.167,-.008],[-.115,.166,.168,-.008],[-.078,.154,.149,-.009]],outer,.09));
    group.add(hood);
    group.updateMatrixWorld(true);
    head.attach(hood);
  }
  group.name={player:'The traveler',ada:'Ada Bell',neighbor:'Woman at the shelter',eliot:'Eliot'}[key];
  return {...actor,group};
}
