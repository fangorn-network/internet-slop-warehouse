import { facadeUV } from './facade-textures.js';
import * as T from 'three';
import { homeStyle } from './home-style.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { rng } from '../../parts/worldgen.js';
import { material } from './buildings.js';

import { circuits, envelope, furniture, kitchen, lamps, pickups, rooms } from './home-plan.js';

const { floor, ceiling, front, back } = envelope;
const radius = .25;

const floorMaterials = new Map();
function floorFinish(name,tint,pattern) {
  const key=`${name}/${tint}/${pattern}`;
  if(floorMaterials.has(key))return floorMaterials.get(key);
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const ctx=c.getContext('2d'), r=rng(97+name.length+pattern);
  if (name==='oak') {
    for(let row=0;row<12;row++){
      const y=row*512/12;
      for(let j=-1;j<4;j++){
        const x=j*168+(row%3)*55, hue=91+Math.round(r()*26);
        ctx.fillStyle=`rgb(${hue+43},${hue+13},${hue-13})`;
        ctx.fillRect(x,y,168,44);
        ctx.fillStyle='#43362376';
        ctx.fillRect(x,y,168,1.3);ctx.fillRect(x,y,1.5,44);
        for(let i=0;i<20;i++){
          ctx.fillStyle=i%2?'#633b212b':'#dbae7428';
          ctx.fillRect(x+r()*166,y+3+r()*35,17+r()*43,.6+r()*1.4);
        }
      }
    }
  } else if(name==='carpet') {
    ctx.fillStyle='#8b8273';ctx.fillRect(0,0,512,512);
    for(let i=0;i<23000;i++){
      ctx.fillStyle=i%2?'#dfc6a34a':'#392b234a';
      ctx.fillRect(r()*512,r()*512,1+r()*2,2+r()*2);
    }
  } else {
    const tile=name==='tile', step=tile?128:256;
    ctx.fillStyle=tile?'#544c43':'#8f8976';
    ctx.fillRect(0,0,512,512);
    for(let y=0;y<512;y+=step)for(let x=0;x<512;x+=step){
      ctx.fillStyle=tile?(['#c9c7b5','#bebcab','#c9c0aa','#d0cbb6'][((x+y)/step)%4]):'#aaa48d';
      ctx.fillRect(x+2,y+2,step-4,step-4);
      for(let i=0;i<180;i++){
        ctx.fillStyle=i%2?'#eee2b72b':'#5a533d31';
        ctx.fillRect(x+3+r()*(step-8),y+3+r()*(step-8),.8+r()*2.5,1+r()*2);
      }
    }
  }
  const map=new T.CanvasTexture(c);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=material(tint,name==='tile'?.66:.88,{map});
  floorMaterials.set(key,mat);
  return mat;
}

export function buildModelHome(lot, palette, furnish) {
  const style=homeStyle(lot.seed);
  const twoStory=lot.architecture==='colonial';
  const ranch=lot.architecture==='ranch';
  const upper=floor+2.77, upperCeiling=upper+2.54;
  const stair={ minX:-1.27,maxX:-.32, start:-.22,end:4.88,count:17 };
  const upstairs=[];
  const root=new T.Group();
  root.name=lot.name;
  const {trim,dark,wood,concrete,hardware,doorGlass}=palette;
  const siding=palette.siding[style.chair%palette.siding.length].clone();
  siding.color.lerp(new T.Color(style.siding),.28);
  const roof=palette.roofing.clone();
  roof.color.lerp(new T.Color(style.roof),.24);
  const wallPaint=palette.plaster.clone(), bathPaint=palette.plaster.clone(), ceilingMat=material('#d4cdbb');
  wallPaint.color.set(style.paint);
  bathPaint.color.set('#b9bbae');
  const baseMat=material('#d0c4aa'), counterMat=material('#696457'), ceramic=material('#c4c7bb',.49);
  const cabinetPaint=material(style.cabinets), enamel=material('#c6c4b5',.54), ovenGlass=material('#343833',.25);
  const utilityMetal=material('#807d70',.56,{metalness:.24});
  const switches=material('#d8d3bf',.7), colliders=[], steps=[], doors=[], items=[], tableLights=[], switchesAt=[], fixedProps=[];
  const unit=new T.BoxGeometry(1,1,1);
  function box(x,y,z,w,h,d,mat,parent=root) {
    const geometry=mat.userData.facadeScan?facadeUV(new T.BoxGeometry(w,h,d),mat,x,y,z).scale(1/w,1/h,1/d):unit;
    const m=new T.Mesh(geometry,mat);
    m.position.set(x,y,z);
    m.scale.set(w,h,d);
    m.userData.birchBox=true;
    parent.add(m);
    return m;
  }
  function block(x,z,w,d) { colliders.push([x-w/2,z-d/2,x+w/2,z+d/2]); }
  function solid(x,y,z,w,h,d,mat) { block(x,z,w,d);return box(x,y,z,w,h,d,mat); }
  function patch(bounds,finish) {
    const [x0,z0,x1,z1]=bounds,w=x1-x0,d=z1-z0;
    const geo=new T.PlaneGeometry(w,d);
    geo.rotateX(-Math.PI/2);
    const uv=geo.attributes.uv;
    const tile=finish==='oak'?2.3:finish==='carpet'?1.4:finish==='tile'?1.16:1.06;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(x0+uv.getX(i)*w)/tile,(z0+uv.getY(i)*d)/tile);
    const mesh=new T.Mesh(geo,finishes[finish]);
    mesh.position.set((x0+x1)/2,floor,(z0+z1)/2);
    root.add(mesh);
  }
  const finishes=Object.fromEntries(['oak','carpet','tile','vinyl'].map(name=>[name,floorFinish(name,style.floors[name],name==='oak'?style.woodPattern%5:0)]));
  box(0,floor-.153,0,11.8,.30,11.2,concrete);
  steps.push([-5.9,front,5.9,back,floor]);
  for(const room of rooms)patch(room.bounds,room.finish);
  box(0,floor/2,front-.46,1.89,floor,.9,concrete);
  box(0,.067,front-1.09,1.89,.134,.36,concrete);
  steps.push([-.945,front-.91,.945,front,floor],[-.945,front-1.27,.945,front-.91,.134]);
  box(0,.008,front-1.94,1.72,.013,1.31,concrete);
  if(!twoStory)box(0,ceiling+.052,0,11.65,.10,11.05,ceilingMat);
  else {
    const slab=(x0,z0,x1,z1)=>box((x0+x1)/2,upper-.06,(z0+z1)/2,x1-x0,.12,z1-z0,ceilingMat);
    slab(-5.82,-5.52,stair.minX,5.52);
    slab(stair.maxX,-5.52,5.82,5.52);
    slab(stair.minX,-5.52,stair.maxX,stair.start);
    slab(stair.minX,stair.end,stair.maxX,5.52);
    for(let i=0;i<stair.count;i++){
      const run=(stair.end-stair.start)/stair.count;
      const y=floor+(upper-floor)*(i+1)/stair.count;
      box((stair.minX+stair.maxX)/2,y-.067,stair.start+(i+.5)*run,stair.maxX-stair.minX,.133,run,wood);
      if(i%4===0)box(stair.maxX-.013,y+.40,stair.start+(i+.5)*run,.038,.80,.043,baseMat);
    }
    const rail=box(stair.maxX-.013,(floor+upper)/2+.83,(stair.start+stair.end)/2,.065,.066,Math.hypot(stair.end-stair.start,upper-floor),wood);
    rail.rotation.x=-Math.atan2(upper-floor,stair.end-stair.start);
  }

  // Sills, lintels, siding, and collision all use the same opening dimensions.
  function wall(axis,at,a0,a1,{ exterior=false, openings=[], paint=wallPaint }={}) {
    const thick=exterior?.23:.127;
    function piece(lo,hi,low,high,blocking,mat=exterior?siding:paint) {
      if(hi-lo<.002||high-low<.002)return;
      const mid=(lo+hi)/2,y=(low+high)/2;
      const [x,z,w,d]=axis==='x'?[mid,at,hi-lo,thick]:[at,mid,thick,hi-lo];
      box(x,y,z,w,high-low,d,mat);
      if(blocking)block(x,z,w,d);
      if(exterior) {
        const side=at<0?1:-1;
        if(axis==='x')box(x,y,z+side*(thick/2+.007),w,high-low,.014,paint);
        else box(x+side*(thick/2+.007),y,z,.014,high-low,d,paint);
      }
    }
    function base(lo,hi) {
      if(hi-lo<.01)return;
      for(const dir of [-1,1]){
        if(exterior&&dir===Math.sign(at))continue;
        if(axis==='x')box((lo+hi)/2,floor+.048,at+dir*(thick/2+.01),hi-lo,.096,.022,baseMat);
        else box(at+dir*(thick/2+.01),floor+.048,(lo+hi)/2,.022,.096,hi-lo,baseMat);
      }
    }
    let cursor=a0;
    for(const o of [...openings].sort((a,b)=>a.at-b.at)){
      const lo=o.at-o.width/2,hi=o.at+o.width/2;
      piece(cursor,lo,floor,ceiling,true);
      base(cursor,lo-(o.door?.043:0));
      piece(lo,hi,o.top,ceiling,false);
      if(!o.door){
        piece(lo,hi,floor,o.sill,true);
        base(lo,hi);
        const height=o.top-o.sill, mid=o.sill+height/2;
        if(axis==='x'){
          box(o.at,mid,at,o.width-.04,height-.04,.027,doorGlass);
          for(const x of [lo+.033,o.at,hi-.033])box(x,mid,at,.06,height,.10,trim);
          for(const y of [o.sill+.027,mid,o.top-.027])box(o.at,y,at,o.width,.054,.121,trim);
          box(o.at,o.sill-.014,at,o.width+.17,.049,.36,baseMat);
        } else {
          box(at,mid,o.at,.027,height-.04,o.width-.04,doorGlass);
          for(const z of [lo+.033,o.at,hi-.033])box(at,mid,z,.10,height,.06,trim);
          for(const y of [o.sill+.027,mid,o.top-.027])box(at,y,o.at,.121,.054,o.width,trim);
          box(at,o.sill-.014,o.at,.36,.049,o.width+.17,baseMat);
        }
      }
      cursor=hi;
    }
    piece(cursor,a1,floor,ceiling,true);
    base(cursor,a1);
  }
  const window=(at,width,sill=1.04,top=2.50)=>({ at,width,sill,top });
  const doorSpec=(id,at,width=1.03)=>({ id,at,width,top:floor+2.05,door:true });
  const entry=doorSpec('Front door',0,1.18);
  const bedroom=doorSpec('Bedroom door',-2.99);
  const bathroom=doorSpec('Bathroom door',.86);
  const utility=doorSpec('Utility door',3.67);
  wall('x',front,-5.9,5.9,{exterior:true,openings:[window(-3.47,2.28),entry,window(3.20,2.13)]});
  wall('x',back,-5.9,5.9,{exterior:true,openings:[window(-3.94,1.57,1.42,2.52),window(3.86,1.11,1.48,2.48)]});
  wall('z',-5.9,-5.47,5.47,{exterior:true,openings:[window(-2.60,1.72),window(.63,1.31,1.13)]});
  wall('z',5.9,-5.47,5.47,{exterior:true,openings:[window(-3.24,1.31),window(1.12,1.12,1.82,2.49)]});
  wall('z',1.06,-5.47,5.47,{openings:[bedroom,bathroom,utility]});
  wall('x',-.45,1.06,5.79,{paint:bathPaint});
  wall('x',2.45,1.06,5.79,{paint:bathPaint});
  // A short kitchen return keeps the range out of the hall while the dining side stays open.
  wall('z',-1.31,3.58,5.48);

  for(const side of [-1,1]){
    const run=5.91,rise=ranch?.88:twoStory?1.30:1.98, eave=twoStory?upperCeiling:ceiling;
    const pitch=box(0,eave+rise/2,side*run/2,12.44,.16,Math.hypot(run,rise),roof);
    pitch.rotation.x=side*Math.atan2(rise,run);
    const g=new T.BufferGeometry().setFromPoints([new T.Vector3(side*5.9,eave,-5.58),new T.Vector3(side*5.9,eave,5.58),new T.Vector3(side*5.9,eave+rise,0)]);
    g.computeVertexNormals();
    const mat=siding.clone();mat.side=T.DoubleSide;root.add(new T.Mesh(g,mat));
    box(0,eave-.064,side*5.77,12.25,.143,.139,baseMat);
  }
  if(ranch){
    box(-3.31,2.69,front-.69,4.8,.13,1.38,roof);
    for(const x of [-5.53,-1.14])box(x,1.48,front-1.27,.113,2.4,.112,trim);
    box(-3.31,.117,front-.68,4.8,.21,1.38,concrete);
  } else if(!twoStory) {
    const cap=box(0,2.72,front-.67,2.25,.105,1.33,roof);
    cap.rotation.x=.12;
    for(const x of [-.98,.98])box(x,1.54,front-1.20,.095,2.53,.095,trim);
  }
  if(twoStory){
    const h=upperCeiling-upper, wy=upper+.61, wh=1.37;
    function exterior(at){
      let left=-5.90;
      for(const x of [-3.31,0,3.31]){
        const low=x-.52, high=x+.52;
        box((left+low)/2,upper+h/2,at,low-left,h,.23,siding);
        box(x,(upper+wy)/2,at,1.04,wy-upper,.23,siding);
        box(x,(upperCeiling+wy+wh)/2,at,1.04,upperCeiling-wy-wh,.23,siding);
        box(x,wy+wh/2,at,1.02,wh,.033,doorGlass);
        for(const dx of [-.513,0,.513])box(x+dx,wy+wh/2,at,.053,wh,.21,trim);
        for(const y of [wy,wy+wh/2,wy+wh])box(x,y,at,1.09,.052,.21,trim);
        for(const side of [-1,1]){
          const z=at+Math.sign(at)*.135;
          box(x+side*.725,wy+wh/2,z,.31,wh,.046,roof);
          for(let i=0;i<11;i++)box(x+side*.725,wy+.10+i*.116,z+Math.sign(at)*.029,.255,.023,.017,trim);
        }
        left=high;
      }
      box((left+5.90)/2,upper+h/2,at,5.90-left,h,.23,siding);
    }
    exterior(front);exterior(back);
    for(const x of [-5.89,5.89])box(x,upper+h/2,0,.23,h,11.12,siding);
    box(0,upperCeiling+.06,0,11.78,.115,11.16,ceilingMat);
    box(0,upper-.032,front-.141,11.9,.206,.102,trim);
    for(const [x0,z0,x1,z1] of [
      [-5.80,-5.49,stair.minX,5.49],[stair.maxX,-5.49,5.8,5.49],
      [stair.minX,-5.49,stair.maxX,stair.start],[stair.minX,stair.end,stair.maxX,5.49],
    ]){
      const mesh=new T.Mesh(new T.PlaneGeometry(x1-x0,z1-z0),finishes.oak);
      mesh.position.set((x0+x1)/2,upper+.002,(z0+z1)/2);mesh.rotation.x=-Math.PI/2;root.add(mesh);
    }
    for(const x of [stair.minX,stair.maxX]){
      box(x,upper+.50,(stair.start+stair.end)/2,.057,1.0,stair.end-stair.start,wood);
      upstairs.push([x-.034,stair.start,x+.034,stair.end]);
    }
  }

  for(let y=.49;y<2.85;y+=.18){
    for(const [lo,hi] of [[-5.91,-4.66],[-2.28,-.65],[.65,2.09],[4.32,5.91]]){
      box((lo+hi)/2,y,front-.119,hi-lo,.015,.026,siding);
    }
  }
  box(-.92,2.09,front-.144,.26,.35,.034,wood);
  const marker=document.createElement('canvas');marker.width=160;marker.height=192;
  const ctx=marker.getContext('2d');ctx.fillStyle='#333c33';ctx.fillRect(0,0,160,192);ctx.fillStyle='#e7ddbf';
  ctx.font='bold 88px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lot.address.split(' ')[0],80,99,143);
  const address=new T.CanvasTexture(marker);address.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(new T.PlaneGeometry(.247,.337),material('#ffffff',.78,{map:address}));
  plate.rotation.y=Math.PI;plate.position.set(-.92,2.09,front-.165);root.add(plate);

  function fitDoor(spec, x,z,yaw, exterior=false) {
    const {id,width,top}=spec,height=top-floor;
    const casing=new T.Group();casing.userData.birchAssembly=true;casing.position.set(x,floor,z);casing.rotation.y=yaw;root.add(casing);
    const pivot=new T.Group(), half=width/2-.025, len=half*2,h=height-.047;
    pivot.name=id;
    casing.add(pivot);pivot.position.set(-half,.021,.013);
    const skin=exterior?palette.doorWood:material('#a39b83');
    for(const side of [-1,1]){
      box(side*(width/2+.009),height/2,0,.039,height,.24,skin,casing);
      for(const face of [-1,1]){
        box(side*(width/2+.044),height/2,face*.087,.061,height,.046,baseMat,casing);
      }
    }
    box(0,height+.012,0,width+.088,.035,.22,baseMat,casing);
    box(0,.006,0,width,.012,.21,hardware,casing);
    box(len/2,h/2,0,len,h,.066,skin,pivot);
    for(const side of [-1,1]){
      for(const [low,high] of [[.19,.89],[1.07,1.81]]){
        box(len/2,(low+high)/2,side*.033,len-.22,high-low,.019,exterior?wood:baseMat,pivot);
        for(const v of [low,high])box(len/2,v,side*.044,len-.204,.025,.021,skin,pivot);
        for(const u of [.11,len-.11])box(u,(low+high)/2,side*.044,.024,high-low,.021,skin,pivot);
      }
      box(len-.102,.986,side*.049,.062,.134,.029,hardware,pivot);
      box(len-.164,1.02,side*.077,.146,.026,.052,hardware,pivot);
    }
    const pin=new T.CylinderGeometry(.013,.10,8);
    for(const y of [.22,1.06,1.81]){
      const m=new T.Mesh(pin,hardware);m.position.set(.012,y,.039);pivot.add(m);
    }
    doors.push({id,x,z,yaw,pivot,half,len,height:h,angle:0,target:exterior?-Math.PI/2:Math.PI/2});
  }
  fitDoor(entry,0,front,0,true);
  for(const opening of [bedroom,bathroom,utility])fitDoor(opening,1.06,opening.at,-Math.PI/2);

  function put(id,x,z,w,d,{y=floor,yaw=0,collision=y===floor}={}) {
    const result=furnish(id,root,x,y,z,w,d,yaw,true);
    if(collision){block(x,z,w,d);fixedProps.push(result.root);}
    return result;
  }
  function place(slot) {
    const { model,at,fit,yaw,y,collision }=furniture[slot];
    let [x,z]=at;
    if(slot==='armchair')z+=style.chair*.19;
    if(slot==='dresser')x-=style.dresser*.18;
    return put(model,x,z,...fit,{yaw,y,collision});
  }
  function collectible(surface,y) {
    const {id,model,name,at,fit,mass}=pickups[surface], [x,z]=at;
    const px=surface==='dining'?x+style.diningShift:x;
    const placement=put(model,px,z,...fit,{y,collision:false});
    items.push({id,name,mass,root:placement.root,point:new T.Vector3(px,y+placement.height/2,z),offset:placement.height/2});
  }
  function placeLamp(spec) {
    const stand=place(spec.support), y=floor+stand.height;
    const [x,z]=spec.at,[outletX,outletZ]=spec.outlet, xWall=spec.wall==='west';
    const item=put('tableLamp',x,z,...spec.fit,{y});
    tableLights.push(new T.Vector3(x+.035,y+item.height*.86,z+.042));
    const support=furniture[spec.support];
    const backX=xWall?support.at[0]-support.fit[0]/2-.014:x;
    const backZ=xWall?z:support.at[1]-support.fit[1]/2-.014;
    const cable=new T.CatmullRomCurve3([
      new T.Vector3(x,y+.035,z-.04), new T.Vector3(backX,y,backZ),
      new T.Vector3(backX,floor+.046,backZ),
      new T.Vector3(outletX+(xWall?.047:0),floor+.029,outletZ+(xWall?0:.047)),
      new T.Vector3(outletX,floor+.32,outletZ),
    ]);
    root.add(new T.Mesh(new T.TubeGeometry(cable,22,.006,5,false),dark));
    outlet(outletX,outletZ,xWall?Math.PI/2:0);
    box(outletX+.008,floor+.32,outletZ+.008,.029,.034,.032,dark);
  }
  function outlet(x,z,yaw) {
    const sideways=Math.abs(Math.sin(yaw))>.5;
    const piece=put('outlet',x,z,sideways?.029:.077,sideways?.077:.029,{y:floor+.264,yaw,collision:false});
    piece.root.name='Duplex receptacle';
  }
  function grille(x,y,z,w=.29,d=.13) {
    const group=new T.Group();
    group.name='Louvered floor register';root.add(group);
    box(x,y,z,w,.016,d,utilityMetal,group);
    box(x,y+.009,z,w-.035,.007,d-.027,dark,group);
    for(let i=0;i<7;i++){
      const slat=box(x,y+.016,z+(i-3)*(d-.036)/7,w-.042,.008,.013,utilityMetal,group);
      slat.rotation.x=.28;
    }
    for(const side of [-1,1])box(x+side*(w/2-.012),y+.011,z,.009,.007,.009,hardware,group);
  }
  // Seating frames the rug, leaving the route from front door to hall and dining room clear.
  place('rug');
  place('sofa');
  place('armchair');
  const coffee=place('coffee');
  collectible('coffee',floor+coffee.height+.003);
  placeLamp(lamps[0]);
  place('entry');

  const diningX=-3.87+style.diningShift, diningZ=.38, top=.754, tableW=1.28, tableD=.77;
  solid(diningX,floor+top-.027,diningZ,tableW,.054,tableD,wood);
  for(const side of [-1,1]){
    box(diningX,floor+.665,diningZ+side*.332,1.15,.111,.058,wood);
    box(diningX+side*.55,floor+.665,diningZ,.057,.111,.63,wood);
    for(const edge of [-1,1])box(diningX+side*.552,floor+.357,diningZ+edge*.309,.073,.712,.075,wood);
  }
  for(const [x,z,yaw] of [[-4.79,.38,Math.PI/2],[-2.95,.38,-Math.PI/2],[-3.87,1.07,Math.PI]]){
    const chair=new T.Group();chair.userData.birchAssembly=true;
    chair.position.set(x+style.diningShift,floor,z);chair.rotation.y=yaw;root.add(chair);
    const frame=(x,y,z,w,h,d)=>box(x,y,z,w,h,d,wood,chair);
    frame(0,.453,0,.458,.059,.442);
    for(const side of [-1,1]){
      frame(side*.179,.218,.158,.047,.435,.049);
      frame(side*.179,.464,-.181,.051,.926,.055);
    }
    for(const y of [.665,.855])frame(0,y,-.182,.392,.046,.053);
    for(const x of [-.101,0,.101])frame(x,.744,-.18,.034,.171,.039);
    block(x+style.diningShift,z,.46,.46);
  }
  collectible('dining',floor+top+.003);

  // Kitchen counters follow the back wall. The sink sits under its window and the range has clear space in front.
  function cabinet(x,z,w=.65,d=.65) {
    solid(x,floor+.435,z,w,.86,d,cabinetPaint);
    box(x,floor+.884,z,w+.036,.047,d+.06,counterMat);
    box(x,floor+.694,z-d/2-.024,w*.40,.024,.052,hardware);
  }
  for(const x of kitchen.backRun.bases)cabinet(x,kitchen.backRun.z);
  const [sinkX,sinkZ]=kitchen.backRun.sink;
  const sinkY=floor+kitchen.counterHeight-.027;
  solid(sinkX,floor+.353,sinkZ,.65,.70,.65,cabinetPaint);
  for(const x of [-.287,.287])box(sinkX+x,sinkY,sinkZ,.10,.047,.71,counterMat);
  for(const z of [-.272,.272])box(sinkX,sinkY,sinkZ+z,.475,.047,.166,counterMat);
  box(sinkX,floor+.767,sinkZ-.334,.65,.165,.035,cabinetPaint);
  box(sinkX+0.10,floor+.655,sinkZ-.348,.19,.028,.048,hardware);
  const bowl=material('#8e9c96',.29,{metalness:.52});
  box(sinkX,sinkY-.133,sinkZ,.456,.027,.396,bowl);
  for(const x of [-.230,.230])box(sinkX+x,sinkY-.059,sinkZ,.026,.139,.412,bowl);
  for(const z of [-.196,.196])box(sinkX,sinkY-.059,sinkZ+z,.472,.139,.026,bowl);
  const drain=new T.Mesh(new T.CylinderGeometry(.041,.041,.009,16),dark);
  drain.name='Kitchen sink basin';
  drain.position.set(sinkX,sinkY-.115,sinkZ+.064);root.add(drain);
  // Porcelain backsplash between the counter and sill; offset every other grout joint.
  box(-3.95,1.282,5.465,3.36,.23,.018,bathPaint);
  for(let row=0;row<2;row++)for(let col=0;col<12;col++){
    const left=Math.max(-5.63,-5.74+col*.30+(row%2)*.15), right=Math.min(-2.27,-5.45+col*.30+(row%2)*.15);
    if(right>left)box((left+right)/2,1.227+row*.112,5.446,right-left,.106,.021,ceramic);
  }
  box(-3.94,floor+1.008,5.31,.041,.235,.045,hardware);
  box(-3.94,floor+1.117,5.227,.041,.046,.20,hardware);
  for(const [x,width] of [[-5.22,.88],[-2.57,1.02]]){
    box(x,2.30,5.20,width,.68,.38,cabinetPaint);
    for(const side of [-1,1]){
      box(x+side*width/4,2.30,4.995,width/2-.012,.652,.028,cabinetPaint);
      box(x+side*.057,2.14,4.970,.031,.126,.043,hardware);
    }
  }
  collectible('kitchen',floor+kitchen.counterHeight+.004);
  const [fridgeX]=kitchen.backRun.fridge;
  solid(fridgeX,floor+.90,4.94,.71,1.79,.74,enamel);
  box(fridgeX,floor+1.55,4.554,.708,.463,.045,enamel);
  box(fridgeX,floor+.66,4.554,.708,1.282,.045,enamel);
  for(const y of [.99,1.50])box(fridgeX-.238,floor+y,4.50,.042,.22,.062,hardware);
  // The range and pantry share the west wall. Their fronts face east into the aisle.
  const { x:west,rangeZ,pantryZ,landingZ }=kitchen.westRun;
  const pantry=solid(west,floor+1.06,pantryZ,.70,2.12,.66,cabinetPaint);
  pantry.name='Tall kitchen pantry';
  for(const y of [.60,1.54]){
    box(west+.360,floor+y,pantryZ,.038,.89,.587,cabinetPaint);
    box(west+.398,floor+y+.24,pantryZ+.21,.058,.19,.027,hardware);
  }
  solid(west,floor+.435,landingZ,.66,.86,.78,cabinetPaint);
  box(west,floor+.884,landingZ,.72,.047,.81,counterMat);
  box(west+.354,floor+.694,landingZ,.052,.024,.29,hardware);
  const range=new T.Group();range.userData.birchAssembly=true;
  range.name='Range facing work aisle';
  range.position.set(west,floor,rangeZ);
  range.rotation.y=-Math.PI/2;
  root.add(range);
  block(west,rangeZ,.68,.72);
  const appliance=(x,y,z,w,h,d,mat)=>box(x,y,z,w,h,d,mat,range);
  appliance(0,.433,.022,.72,.849,.635,enamel);
  appliance(0,.094,-.320,.698,.14,.041,enamel);
  appliance(0,.479,-.327,.696,.611,.055,utilityMetal);
  appliance(0,.471,-.358,.642,.555,.020,enamel);
  appliance(0,.47,-.370,.504,.325,.015,ovenGlass);
  appliance(0,.727,-.397,.508,.026,.040,hardware);
  for(const x of [-.239,.239])appliance(x,.727,-.377,.028,.044,.069,hardware);
  appliance(0,.867,-.004,.726,.032,.675,enamel);
  for(const x of [-.174,.174])for(const z of [-.161,.144]){
    const drip=new T.Mesh(new T.CylinderGeometry(.100,.088,.012,24),hardware);
    drip.position.set(x,.889,z);range.add(drip);
    for(const radius of [.033,.055,.079]){
      const loop=new T.Mesh(new T.TorusGeometry(radius,.004,5,26),dark);
      loop.rotation.x=Math.PI/2;loop.position.set(x,.9,z);range.add(loop);
    }
  }
  appliance(0,1.01,.307,.72,.21,.082,enamel);
  appliance(0,1.028,.257,.21,.082,.019,ovenGlass);
  for(const x of [-.268,-.184,.184,.268]){
    const knob=new T.Mesh(new T.CylinderGeometry(.027,.025,.03,16),dark);
    knob.rotation.x=Math.PI/2;knob.position.set(x,1.023,.249);range.add(knob);
    appliance(x,1.039,.231,.007,.019,.006,trim);
  }

  // Bedroom: a bed against a solid wall, bedside tables reachable from both sides, and a low dresser.
  place('bed');
  box(3.65,floor+.495,-5.417,1.78,.99,.086,wood);
  box(3.65,floor+.971,-5.414,1.85,.071,.11,baseMat);
  for(const spec of lamps.filter(lamp=>lamp.room==='Bedroom'))placeLamp(spec);
  place('dresser');
  box(5.62,floor+1.37,-2.04,.024,1.43,.48,wood);
  box(5.59,floor+1.37,-2.04,.022,1.33,.39,hardware);

  // Bathroom: reachable vanity, clearance at the toilet and a tub along the back wall.
  const vanity=place('vanity');
  const counter=vanity.root.getObjectByName('counter');
  root.updateMatrixWorld(true);
  const counterBox=new T.Box3().setFromObject(counter);
  // This hotel vanity is authored to float above the floor. Use the counter
  // height, since its lowest mesh is the basin and not the model origin.
  const vanityHeight=floor+.903;
  vanity.root.position.y+=vanityHeight-counterBox.max.y;
  root.updateMatrixWorld(true);
  counterBox.setFromObject(counter);
  const embeddedMirror=vanity.root.getObjectByName('mirror');
  const mirrorBounds=new T.Box3().setFromObject(embeddedMirror);
  const mirrorSize=mirrorBounds.getSize(new T.Vector3());
  const mirrorCenter=mirrorBounds.getCenter(new T.Vector3());
  embeddedMirror.visible=false;
  const mirrorGlow=vanity.root.getObjectByName('mirror_glow');
  mirrorGlow.material=mirrorGlow.material.clone();
  mirrorGlow.material.emissiveIntensity=.60;
  const mirror=new Reflector(new T.PlaneGeometry(mirrorSize.x,mirrorSize.y),{
    textureWidth:768,textureHeight:Math.round(768*mirrorSize.y/mirrorSize.x),color:0xc0c5bb,clipBias:.003,
  });
  mirror.name='Bathroom mirror';
  mirror.position.set(mirrorCenter.x,mirrorCenter.y,mirrorBounds.min.z-.004);
  mirror.rotation.y=Math.PI;
  mirror.visible=false;
  root.add(mirror);
  const plinth=counterBox.min.y-floor;
  box(2.54,floor+plinth/2,2.132,.97,plinth,.46,cabinetPaint);
  box(2.54,floor+.57,1.883,.28,.029,.046,hardware);
  place('toilet');
  const roll=put('toiletPaper',4.52,2.317,.26,.155,{y:floor+.58,yaw:Math.PI,collision:false});
  roll.root.name='Toilet roll and wall bracket';
  place('tub').root.name='Bath and shower assembly';
  box(4.18,1.57,-.348,.62,.028,.06,hardware);
  box(4.18,1.39,-.318,.51,.31,.038,bathPaint);
  const toiletries=place('cupStand');
  collectible('cupStand',floor+toiletries.height+.004);

  // Shelf uprights and back are visible from the door. The open face is toward the work aisle.
  const shelfX=4.81,shelfZ=5.12,shelfWidth=1.34;
  block(shelfX,shelfZ,shelfWidth,.52);
  for(const x of [shelfX-.64,shelfX+.64])box(x,floor+.90,shelfZ,.052,1.80,.49,palette.serviceDoor);
  box(shelfX,floor+.91,shelfZ+.237,shelfWidth,1.76,.028,palette.serviceDoor);
  for(const y of [.16,.53,.96,1.39,1.76]){
    box(shelfX,floor+y,shelfZ,shelfWidth,.047,.51,palette.aluminum);
    box(shelfX,floor+y-.037,shelfZ-.259,shelfWidth,.064,.019,palette.serviceDoor);
  }
  put('crate',shelfX-.32,shelfZ,.43,.32,{y:floor+.189,collision:false});
  put('crate',shelfX+.34,shelfZ,.36,.34,{y:floor+.557,collision:false});
  put('crate',4.84,3.42,.51,.59);
  place('utilityCabinet');

  if(twoStory){
    put('bed',3.48,-4.16,1.57,2.31,{y:upper+.004,collision:false});
    upstairs.push([2.69,-5.30,4.27,-3.02]);
    box(3.48,upper+.48,-5.42,1.69,.96,.083,wood);
    put('cabinet',4.73,1.10,1.24,.58,{y:upper+.004,collision:false});
    upstairs.push([4.11,.81,5.35,1.39]);
    put('armchair',-4.29,-2.67,.82,.85,{y:upper+.004,yaw:Math.PI/2,collision:false});
    upstairs.push([-4.71,-3.11,-3.87,-2.23]);
    put('sideTable',-4.29,-1.76,.58,.53,{y:upper+.004,collision:false});
    upstairs.push([-4.58,-2.03,-4.00,-1.49]);
    box(2.34,upperCeiling-.052,-.34,.35,.098,.35,trim);
    box(2.34,upperCeiling-.112,-.34,.285,.064,.285,palette.warm);
  }
  const lightPositions=[];
  const shades=new Map();
  const shadeHousing=new T.CylinderGeometry(.184,.174,.037,32);
  const prism=new T.SphereGeometry(.167,24,12,0,2*Math.PI,Math.PI/2,Math.PI/2);
  prism.scale(1,.28,1);
  for(const [name,circuit] of Object.entries(circuits)){
    const p=new T.Vector3(...circuit.light);
    lightPositions.push(p);
    const shade=palette.warm.clone();
    shades.set(name,shade);
    const mount=new T.Mesh(shadeHousing,utilityMetal);
    mount.name='Ceiling flush mount';
    mount.position.set(p.x,ceiling-.019,p.z);root.add(mount);
    const lens=new T.Mesh(prism,shade);
    lens.position.set(p.x,ceiling-.037,p.z);root.add(lens);
    for(const dx of [-.148,.148])box(p.x+dx,ceiling-.045,p.z,.022,.023,.033,hardware);
  }
  lightPositions.push(...tableLights);
  const lightsOn = new Map();
  for(const [name,circuit] of Object.entries(circuits)){
    const [x,y,z]=circuit.switch,[nx,nz]=circuit.face;
    const plate=box(x,y,z,nx?.014:.073,.112,nz?.014:.073,switches);
    plate.geometry=new RoundedBoxGeometry(1,1,1,2,.09);
    box(x+nx*.009,y,z+nz*.009,nx?.014:.025,.049,nz?.014:.025,utilityMetal);
    const lever=box(x+nx*.018,y,z+nz*.018,.019,.036,.019,baseMat);
    for(const dy of [-.041,.041])box(x+nx*.009,y+dy,z+nz*.009,.009,.007,.009,hardware);
    const position=new T.Vector3(x,y,z);
    plate.name=`${name} switch`;
    lightsOn.set(name,true);
    switchesAt.push({ name,position,plate,lever });
  }
  outlet(-5.76,-1.38,Math.PI/2);
  outlet(-5.76,4.55,Math.PI/2);
  outlet(5.76,-3.59,-Math.PI/2);
  for(const [x,z] of [[-5.4,-.91],[4.94,-.79],[-5.39,1.83],[3.84,4.88]])grille(x,floor+.012,z);

  // The physics build reads the individual boxes first. Once their colliders
  // exist, draw the static shell in batches without merging interactive meshes.
  function batchShell() {
    const controls=new Set(switchesAt.flatMap(control=>[control.plate,control.lever]));
    const groups=new Map();
    for(const mesh of [...root.children]){
      if(!mesh.userData.birchBox||mesh.name||controls.has(mesh))continue;
      mesh.updateMatrix();
      const batch=groups.get(mesh.material)??[];
      batch.push(mesh.geometry.clone().applyMatrix4(mesh.matrix));
      groups.set(mesh.material,batch);
      mesh.removeFromParent();
    }
    for(const [mat,parts] of groups){
      root.add(new T.Mesh(mergeGeometries(parts),mat));
      for(const geometry of parts)geometry.dispose();
    }
  }

  function distance(p,door,angle) {
    const dx=p.x-door.x,dz=p.z-door.z,c=Math.cos(door.yaw),s=Math.sin(door.yaw);
    const x=c*dx-s*dz+door.half,z=s*dx+c*dz-.013;
    const ax=Math.cos(angle),az=-Math.sin(angle);
    const t=Math.max(0,Math.min(door.len,x*ax+z*az));
    return Math.hypot(x-t*ax,z-t*az);
  }
  function nearbyDoor(p) {
    let nearest,best=1.27;
    for(const door of doors){
      const d=distance(p,door,0);
      if(d<best){best=d;nearest=door;}
    }
    return nearest;
  }
  return {
    root,style,items,lightPositions,mirror,batchShell,twoStory,upperFloor:twoStory?upper:null,switchesAt,lightsOn,doors,fixedProps,
    audit: { vanityCounterHeight:counterBox.max.y-floor, mirrorBottom:mirrorBounds.min.y-floor },
    toggleSwitch(control) {
      const value=!lightsOn.get(control.name);
      lightsOn.set(control.name,value);
      control.lever.rotation.z=value?0:.31;
      shades.get(control.name).emissiveIntensity=value?.48:0;
      if(control.name==='Bathroom')mirrorGlow.material.emissiveIntensity=value?.60:0;
      return value;
    },
    roomAt:(x,z,y=floor)=>twoStory&&y>upper-.1?'Upstairs':rooms.find(({bounds:[x0,z0,x1,z1]})=>x>=x0&&x<=x1&&z>=z0&&z<=z1)?.name,
    heightAt(x,z,y=0) {
      if(twoStory&&Math.abs(x)<5.79&&Math.abs(z)<5.48){
        if(x>stair.minX&&x<stair.maxX&&z>=stair.start&&z<stair.end){
          const index=Math.floor((z-stair.start)/(stair.end-stair.start)*stair.count)+1;
          const tread=floor+(upper-floor)*index/stair.count;
          if(y>floor+.10||z<stair.start+.32)return tread;
        }
        if(y>upper-.20)return upper;
      }
      return steps.reduce((h,[x0,z0,x1,z1,level])=>x>=x0&&x<=x1&&z>=z0&&z<=z1?Math.max(h,level):h,0);
    },
    blocked(x,z,y=floor) {
      if(twoStory&&y>upper-.16){
        if(Math.abs(x)>5.64||Math.abs(z)>5.34)return true;
        return upstairs.some(([x0,z0,x1,z1])=>Math.hypot(Math.max(x0-x,0,x-x1),Math.max(z0-z,0,z-z1))<radius);
      }
      if(twoStory&&y<upper-.17&&y>floor+.19&&z>=stair.start&&z<stair.end
        &&(x<=stair.minX+.14||x>=stair.maxX-.14))return true;
      // The bottom landing is open toward the entry; taller treads can't be entered from the hall.
      if(twoStory&&y<floor+.10&&x>stair.minX&&x<stair.maxX&&z>stair.start+.33&&z<stair.end)return true;
      return colliders.some(([x0,z0,x1,z1])=>Math.hypot(Math.max(x0-x,0,x-x1),Math.max(z0-z,0,z-z1))<radius)
        || doors.some(door=>distance({x,z},door,door.angle)<radius+.036);
    },
    nearbyDoor,
    interact(p) {
      const door=nearbyDoor(p);
      if(!door)return false;
      const angle=door.angle?0:door.target;
      for(let i=0;i<=16;i++){
        if(distance(p,door,T.MathUtils.lerp(door.angle,angle,i/16))<radius+.031)return false;
      }
      door.angle=angle;
      door.pivot.rotation.y=angle;
      return true;
    },
  };
}
