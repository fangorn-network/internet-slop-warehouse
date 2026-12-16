import * as T from 'three';
import { metricUV } from '../mercy-moving/materials.js';
import { rng } from '../../parts/worldgen.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ageInteriorFinish, dressDecay } from './reference-decay.js';
import { makeDamagedCarpet } from '../../parts/damaged-carpet.js';
import { loadDuplexSiding } from './duplex-siding.js';

const damagedFabrics=new WeakMap();
let rackSteel;
function stockroomSteel() {
  if (rackSteel) return rackSteel;
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=128;
  const ctx=canvas.getContext('2d'), random=rng(2818);
  ctx.fillStyle='#747979';
  ctx.fillRect(0,0,256,128);
  for (let i=0;i<1450;i++) {
    ctx.fillStyle=i%3===0?'#312d2347':i%3===1?'#92998e62':'#948c6233';
    ctx.fillRect(random()*256,random()*128,1+random()*4,1+random()*2);
  }
  for (let i=0;i<38;i++) {
    ctx.fillStyle='#5947397a';
    ctx.fillRect(random()*256,random()*128,4+random()*8,1+random()*3);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  rackSteel=new T.MeshStandardMaterial({map,roughness:.81,metalness:.23});
  rackSteel.userData.shared=map.userData.shared=true;
  return rackSteel;
}
export function ageUpholstery(root,worn) {
  root.traverse(mesh=>{
    if (!mesh.isMesh) return;
    const finish=material=>{
      const variants=damagedFabrics.get(material) ?? new Map();
      if (!variants.has(worn)) {
        const aged=material.clone();
        aged.roughness=.98;
        aged.color?.multiplyScalar(worn?.65:.82);
        variants.set(worn,ageInteriorFinish(aged,'cloth'));
        damagedFabrics.set(material,variants);
      }
      return variants.get(worn);
    };
    mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material);
  });
}

export function agedInteriorPalette(palette) {
  const aged=(material,kind)=>ageInteriorFinish(material.clone(),kind);
  return {
    ...palette,
    siding:palette.siding.map(material=>aged(material,'paint')),
    plaster:aged(palette.plaster,'paint'),
    trim:aged(palette.trim,'paint'),
    wood:aged(palette.wood,'paint'),
    green:aged(palette.green,'paint'),
    steel:aged(palette.steel,'metal'),
    aluminum:aged(palette.aluminum,'metal'),
    hardware:aged(palette.hardware,'metal'),
    red:aged(palette.red,'paint'),
  };
}

export async function loadReferenceFinishes() {
  const loader = new T.TextureLoader();
  async function floor(file,color,tileSize) {
    const [map,normalMap,roughnessMap] = await Promise.all(['color','normal','roughness'].map(channel =>
      loader.loadAsync(new URL(`../../parts/haven/${file}-${channel}.jpg`,import.meta.url).href)));
    map.colorSpace = T.SRGBColorSpace;
    for (const texture of [map,normalMap,roughnessMap]) {
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = 4;
      texture.userData.shared = true;
    }
    const material = new T.MeshStandardMaterial({color,map,normalMap,roughnessMap,roughness:.91});
    material.userData = {tileSize,shared:true};
    return ageInteriorFinish(material,'floor');
  }
  const [oak,tile,siding] = await Promise.all([
    floor('ph-hotel-oak',0xb6aa98,[2.3,2.3]),floor('ph-store-floor',0xc5beab,[1.7,1.7]),loadDuplexSiding(),
  ]);
  const curtains = [0x766e5c,0x8e8472].map(color => new T.MeshStandardMaterial({
    color,roughness:.98,side:T.DoubleSide,
  }));
  for (const material of curtains) ageInteriorFinish(material,'cloth');
  const mattress=ageInteriorFinish(new T.MeshStandardMaterial({color:0x787361,roughness:.99}),'cloth');
  const blanket=ageInteriorFinish(new T.MeshStandardMaterial({color:0x514939,side:T.DoubleSide,roughness:.97}),'cloth');
  return {oak,tile,siding,curtains,mattress,blanket};
}

export function dressHomeWindow(kit,palette,material,x,y,z,span,sideWall=false) {
  kit.box(palette.hardware,x,y+2.55,z,sideWall?.038:span+.30,.034,sideWall?span+.30:.038);
  for (const side of [-1,1]) {
    const width=span*(side===1?.24:.34);
    const fabric=new T.PlaneGeometry(width,1.66,20,7);
    const vertices=fabric.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      const u=vertices.getX(i)/width, v=vertices.getY(i);
      const fold=Math.cos(u*30+v*.9);
      const tear=side===1?.24*Math.exp(-Math.pow((u+.10)*6,2)) : .15*Math.exp(-Math.pow((u-.31)*8,2));
      vertices.setXYZ(i,vertices.getX(i)*(1.06-v*.12),v+(fold*.027+tear)*(.83-v),fold*.044);
    }
    fabric.computeVertexNormals();
    const drape=new T.Mesh(fabric,material);
    const offset=side*(span/2-width/2+.035);
    drape.position.set(x,y+1.706, z);
    if (sideWall) {
      drape.rotation.y=-Math.PI/2;
      drape.position.z+=offset;
    } else drape.position.x+=offset;
    kit.root.add(drape);
  }
}

export function dressReferenceInterior(plan,{box,prop,root,y=0,palette,finishes,seed,board,outlet}) {
  const {wood,trim,dark,steel,red,green,rubber,hardware,aluminum,glass,plaster} = palette;
  const random = rng(seed+61+y*17);
  const paint = plan.worn ? green : trim;
  const packages = [red,trim,green,wood,steel];
  const canGeometry = new T.CylinderGeometry(.038,.038,.114,10);
  const lidGeometry = new T.CylinderGeometry(.040,.040,.006,10);
  let cans=0;
  function can(x,at,z,finish) {
    const body = new T.Mesh(canGeometry,finish), lid = new T.Mesh(lidGeometry,hardware);
    body.position.set(x,y+at+.057,z);
    lid.position.set(x,y+at+.115,z);
    root.add(body,lid);
    cans++;
  }
  for (const {id,bounds,fixtures,finish:surface,carpet,side,sockets} of plan.rooms) {
    const [left,front,right,back] = bounds;
    if (finishes) {
      const finish = surface==='concrete' ? palette.concrete :
        surface==='tile' || ['sales','kitchen'].includes(id) ? finishes.tile : finishes.oak;
      const inset=carpet?.width ? .12 : .26;
      const floor = new T.Mesh(metricUV(new T.BoxGeometry(right-left-inset,.009,back-front-.035),finish),finish);
      floor.position.set((left+right)/2,y+.021,(front+back)/2);
      floor.receiveShadow = true;
      root.add(floor);
      if (carpet) {
        const covering=makeDamagedCarpet(carpet);
        covering.position.set((left+right)/2,y+.028,(front+back)/2);
        root.add(covering);
        if (plan.ordinary && id==='sitting') {
          const sink=fixtures.find(item=>item.kind==='sink');
          const lane=new T.Mesh(metricUV(new T.BoxGeometry(1.48,.008,2.69),finishes.tile),finishes.tile);
          lane.position.set(sink.x-Math.sign(sink.x)*.40,y+.033,back-1.48);
          lane.receiveShadow=true;
          root.add(lane);
        }
      }
    }
    if (plan.ordinary) {
      const baseboard=(wall,alignment)=>{
        let edge=left+.17;
        const doors=sockets.filter(socket=>Math.abs(socket.z-wall)<.01).sort((a,b)=>a.x-b.x);
        for (const {x,width} of [...doors,{x:right-.17,width:0}]) {
          const end=x-width/2-.035;
          if (end>edge+.02) box((end+edge)/2,y+.066,wall+alignment*.147,end-edge,.117,.028,trim);
          edge=x+width/2+.04;
        }
      };
      baseboard(front,1);
      baseboard(back,-1);
      for (const x of [left+.157,right-.157]) box(x,y+.066,(front+back)/2,.027,.117,back-front-.35,trim);
      const mount=fixtures.find(item=>item.kind==='side-table');
      if (mount) outlet?.(id,mount.x,y+.26,front+.158,0);
      else outlet?.(id,right-.67,y+.27,back-.158,Math.PI);
      if (['tile','concrete'].includes(surface)) {
        const vx=right-.72,vz=back-.158;
        box(vx,y+2.14,vz,.29,.127,.03,hardware);
        for (const dy of [-.028,-.009,.01,.029]) box(vx,y+2.14+dy,vz-.02,.229,.009,.014,dark);
      }
    }
    if (!side && ['kitchen','bedroom'].includes(id)) {
      box((left+right)/2,y+.069,back-.118,right-left-.22,.123,.041,trim);
    }
    if (['living','kitchen','bedroom'].includes(id)) {
      const ceilingDepth=back-front-.035;
      box((left+right)/2,y+2.885,(front+back)/2,right-left-.21,.035,ceilingDepth,plaster);
    }
    if (id==='stock') {
      board?.('DELIVERIES',left+.114,y+2.18,back-2.23,Math.PI/2,1.12,.24);
    }
    for (const {kind,x,z,width:w,depth:d,yaw,slot=kind} of fixtures) {
      const rotated = Math.abs(Math.sin(yaw))>.5;
      const reverse = yaw===Math.PI || yaw<0 ? -1 : 1;
      const at = (u,v) => rotated ? [x+v*reverse,z-u*reverse] : [x+u*reverse,z+v*reverse];
      const piece = (mat,u,h,v,sx,sy,sz,solid=false) => {
        const [px,pz] = at(u,v);
        box(px,y+h,pz,rotated?sz:sx,sy,rotated?sx:sz,mat,solid);
      };
      const smallProp = (kind,u,h,v,w,d,angle=0,support) => {
        let [px,pz] = at(u,v);
        let bottom=y+h;
        if (support) {
          const ray=new T.Raycaster();
          root.updateMatrixWorld(true);
          for (const scale of [1,.8,.6,.4,0]) {
            [px,pz]=at(u*scale,v*scale);
            ray.set(new T.Vector3(px,y+h+.12,pz),new T.Vector3(0,-1,0));
            const hit=ray.intersectObject(support,true)[0];
            if (hit) {bottom=hit.point.y;break;}
          }
        }
        return prop(kind,px,bottom,pz,w,d,yaw+angle,false,`${id}/${slot}/${kind}`);
      };
      const span=rotated?d:w, depth=rotated?w:d;
      const base=(mat,h)=>piece(mat,0,h/2,0,span,h,depth,true);
      if (kind==='exam-bed') {
        piece(steel,0,.36,0,span*.79,.72,depth*.86,true);
        piece(aluminum,0,.724,0,span,.071,depth);
        piece(green,0,.784,0,span-.05,.081,depth-.08);
        piece(trim,0,.842,-depth*.29,span*.67,.048,.35);
      } else if (kind==='workbench') {
        piece(steel,0,.427,0,span,.854,depth,true);
        piece(wood,0,.88,0,span+.04,.063,depth+.05);
        piece(dark,-span*.15,.67,depth/2+.014,span*.55,.19,.036);
        piece(hardware,-span*.15,.68,depth/2+.041,span*.31,.022,.025);
        for (const u of [-span*.46,span*.46]) piece(hardware,u,.44,depth/2+.012,.037,.81,.032);
      } else if (['wallShelf','stockRack','gondola'].includes(kind)) {
        const aisle=kind==='gondola', stock=kind==='stockRack';
        const run=aisle?d:span, shelfDepth=aisle?w:depth;
        const shelf = (mat,u,h,v,sx,sy,sz) => aisle ?
          piece(mat,v,h,u,sz,sy,sx) : piece(mat,u,h,v,sx,sy,sz);
        const levels=aisle?[.17,.60,1.05]:[.19,.59,.99,1.39,1.80];
        const rack=stock?stockroomSteel():wood;
        if (!stock) piece(rubber,0,.075,0,span,.15,depth,true);
        else piece(rack,0,.15,0,span,.039,depth,true);
        const height=levels.at(-1)+.25;
        if (stock) {
          for (const u of [-run/2+.04,run/2-.04]) for (const v of [-shelfDepth/2+.025,shelfDepth/2-.025]) {
            shelf(rack,u,height/2,v,.060,height,.059);
          }
          for (const h of [.23,1.52]) shelf(rack,0,h,-shelfDepth/2+.04,run,.052,.035);
        } else {
          shelf(paint,0,height/2,aisle?0:-shelfDepth/2+.025,run,height,.047);
          for (const u of [-run/2+.023,run/2-.023]) shelf(paint,u,height/2,0,.045,height,shelfDepth);
        }
        for (const h of levels) {
          shelf(rack,0,h,0,run,.038,shelfDepth);
          shelf(stock?steel:trim,0,h-.003,shelfDepth/2+.005,run,.04,.016);
          if (id==='stock' && stock && (h===.59 || h===.99)) continue;
          for (const side of aisle?[-1,1]:[1]) {
            for (let i=0;i<Math.floor(run/.24);i++) {
              if (random()<(id==='stock'||id==='sales'?.86:plan.worn?.62:.37)) continue;
              const u=-run/2+.11+i*.24;
              const v=side*shelfDepth*.27;
              const finish=packages[Math.floor(random()*packages.length)];
              if (random()<.49) {
                const [cx,cz]=aisle?at(v,u):at(u,v);
                can(cx,h+.021,cz,finish);
              } else {
                shelf(finish,u,h+.10,v,.112,.161,.132);
                shelf(trim,u,h+.113,v+side*.067,.082,.064,.006);
              }
            }
          }
        }
      } else if (kind==='checkout') {
        piece(dark,0,.090,0,span-.09,.18,depth-.075,true);
        piece(paint,0,.56,0,span,.76,depth);
        piece(rubber,0,1.012,0,span+.066,.064,depth+.055);
        piece(aluminum,0,1.007,-depth/2-.033,span+.049,.048,.017);
        for (const u of [-span*.28,0,span*.28]) {
          piece(steel,u,.57,depth/2+.008,span*.267,.69,.027);
          piece(hardware,u,.80,depth/2+.029,.12,.022,.022);
        }
        smallProp('cashRegister',span*.27,1.046,.025,Math.min(.45,span*.42),Math.min(.45,depth*.77));
        piece(trim,-.52,1.051,.10,.27,.013,.19);
        board?.(id==='reception'?'RECEPTION':id==='dining'?'ORDER HERE':'CHECKOUT',x,2.48,z,-Math.PI/2,1.20,.29);
      } else if (kind==='cooler') {
        // The cabinet has shelves and a glass front, so it reads as empty during an outage.
        piece(dark,0,.105,0,span,.21,depth,true);
        piece(dark,0,1.11,-depth/2+.028,span,1.83,.056);
        for (const u of [-span/2+.033,0,span/2-.033]) {
          piece(aluminum,u,1.08,depth/2-.02,.065,1.80,.061);
        }
        for (const u of [-span/2+.044,span/2-.044]) piece(dark,u,1.08,0,.085,1.84,depth);
        piece(dark,0,2.02,0,span,.18,depth);
        piece(trim,0,2.017,depth/2+.001,span-.145,.094,.012);
        for (const h of [.42,.79,1.17,1.54]) {
          piece(steel,0,h,0,span-.16,.024,depth-.09);
          piece(aluminum,0,h,depth/2-.044,span-.16,.029,.024);
        }
        piece(glass,0,1.08,depth/2-.016,span-.09,1.78,.014);
        for (const u of [-.094,.094]) piece(hardware,u,1.03,depth/2+.047,.024,.35,.073);
        smallProp('crate',-.53,.433,-.025,.37,.34);
      } else if (kind==='produce') {
        piece(wood,0,.35,0,span,.70,depth,true);
        piece(paint,0,.737,0,span+.04,.076,depth+.04);
        for (const u of [-span/2,0,span/2]) piece(wood,u,.83,0,.047,.14,depth);
        for (const v of [-depth/2,depth/2]) piece(wood,0,.83,v,span,.14,.049);
        const [cx,cz]=at(.29,.04);
        prop('crate',cx,y+.78,cz,.44,.44,0,false);
      } else if (kind==='sink' || kind==='range' || kind==='fridge' || kind==='dresser') {
        const range=kind==='range', fridge=kind==='fridge', dresser=kind==='dresser';
        const h=fridge?1.67:dresser?.88:.89;
        const finish=dresser?wood:trim;
        base(finish,h);
        const face=(dresser?1:-1)*(depth/2+.012);
        const panels=fridge?[.62,1.42]:dresser?[.22,.47,.70]:range?[.47]:[.48,.765];
        for (const py of panels) {
          piece(range?dark:fridge?finish:paint,0,py,face,span-.055,fridge?(py<1?1.14:.38):range?.32:.178,.022);
          piece(hardware,range||dresser?0:span*.29,py+.050,face+(dresser?.025:-.025),fridge?.043:.20,fridge?.19:.028,.045);
        }
        if (!fridge) piece(range?dark:dresser?wood:steel,0,h+.018,0,span+.035,.042,depth+.045,dresser);
        if (range) {
          for (const u of [-.16,.16]) for (const v of [-.15,.14]) piece(hardware,u,h+.046,v,.16,.018,.16);
          smallProp('kettle',.12,h+.055,.13,.23,.23);
        } else if (kind==='sink') {
          piece(dark,.10,.934,0,.52,.014,.38);
          piece(aluminum,.10,.938,.17,.54,.011,.048);
          piece(hardware,.10,1.00,.23,.033,.135,.039);
          piece(hardware,.10,1.062,.168,.035,.029,.125);
          for (let row=0;row<3;row++) for (let column=0;column<8;column++) {
            piece((row+column)%5===0?paint:trim,(column-3.5)*.174,1.01+row*.167,.292,.167,.16,.016);
          }
          for (const u of [-.34,.34]) {
            piece(finish,u,1.90,.13,.65,.57,.39);
            piece(paint,u,1.90,-.077,.60,.51,.025);
            piece(hardware,u+.18,1.77,-.102,.022,.12,.03);
          }
          smallProp('mug',-.50,.926,-.11,.112,.113);
        } else if (dresser) {
          smallProp('book',-.33,.921,.06,.20,.15);
          smallProp('crt',.14,.924,0,.51,.47);
        }
      } else if (kind==='bed') {
        piece(wood,0,.20,0,w,.26,d,true);
        piece(wood,0,.39,-d/2+.06,w,.67,.10);
        const mattress = new T.Mesh(new RoundedBoxGeometry(w-.06,.23,d-.10,3,.067),finishes.mattress);
        mattress.position.set(x,y+.437,z);
        root.add(mattress);
        const cloth = new T.PlaneGeometry(w-.25,d*.76,22,28);
        cloth.rotateX(-Math.PI/2);
        const points=cloth.attributes.position;
        for (let i=0;i<points.count;i++) {
          const u=points.getX(i), v=points.getZ(i);
          const curl=Math.max(0,Math.abs(u)-w*.32);
          points.setXYZ(i,u+.10*Math.cos(v*3.8),
            .02*Math.sin(u*32+v*7)+.035*Math.sin(v*13)-curl*.61,
            v+.14*Math.sin(u*5));
        }
        cloth.computeVertexNormals();
        const blanket=new T.Mesh(cloth,finishes.blanket);
        blanket.position.set(x+.13,y+.625,z+.24);
        root.add(blanket);
        for (const u of [-.38,.26]) {
          const pillow=new T.Mesh(new RoundedBoxGeometry(.59,.13,.37,3,.057),finishes.mattress);
          pillow.position.set(x+u,y+.60,z-d*.32);
          pillow.rotation.y=.10+u*.46;
          root.add(pillow);
        }
      } else if (kind==='rug') {
        const mat=plan.worn?finishes.blanket:finishes.mattress;
        piece(mat,0,.031,0,w,.012,d);
        piece(rubber,0,.038,-d*.40,w,.005,.037);
        piece(rubber,0,.038,d*.40,w,.005,.037);
      } else {
        const model = ({'coffee-table':'coffeeTable','side-table':'sideTable',dining:'table'})[kind] ?? kind;
        const placement=prop(model,x,y,z,w,d,yaw,true,`${id}/${slot}`);
        const height=placement?.height??placement;
        if (kind==='dining') {
          smallProp('mug',-.30,height,.12,.105,.105,0,placement?.root);
          piece(trim,.14,height+.009,-.05,.24,.018,.23);
        }
        if (kind==='coffee-table') {
          smallProp('book',.20,height,-.055,.23,.17,0,placement?.root);
        }
        if (kind==='side-table') smallProp('tableLamp',0,height,0,.32,.31,0,placement?.root);
      }
    }
  }
  if (!cans) {
    canGeometry.dispose();
    lidGeometry.dispose();
  }
  if (!plan.ordinary || plan.localizedDecay) dressDecay(plan,{root,y,seed,box,palette});
}
