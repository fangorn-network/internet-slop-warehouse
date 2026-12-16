import * as T from 'three';
import { rng, hash } from '../../parts/worldgen.js';
import { material, sign } from './buildings.js';
import { metricUV } from '../mercy-moving/materials.js';
import { provisionModel } from './outskirts-provisions.js';
import { campClearing, fuelStop, floodSurveyPoint } from './survival-loop.js';
import { dogYard } from './outskirts-dogs.js';

const timber=material('#5d5145'), metal=material('#6a5b4d'), ash=material('#4d4940');
const galvanized=material('#6b706b',.69,{metalness:.35});
const footing=material('#7a786d',.95);
const cylinder=new T.CylinderGeometry(1,1,1,12);
const cube=new T.BoxGeometry();
for (const resource of [timber,metal,ash,galvanized,footing,cube,cylinder]) resource.userData.shared=true;

function box(root,mat,x,y,z,w,h,d,angle=0) {
  const textured=mat.userData.tileSize;
  const mesh=new T.Mesh(textured?metricUV(new T.BoxGeometry(w,h,d),mat):cube,mat);
  mesh.position.set(x,y,z);
  if (!textured) mesh.scale.set(w,h,d);
  mesh.rotation.y=angle;
  root.add(mesh);
  return mesh;
}

function sawnBeam(root,mat,a,b,width,depth,offset) {
  const axis=b.clone().sub(a), length=axis.length();
  const geometry=new T.BoxGeometry(width,length,depth);
  const {position,normal,uv}=geometry.attributes;
  for (let i=0;i<position.count;i++) {
    const edge=Math.abs(normal.getX(i))>.5;
    const end=Math.abs(normal.getY(i))>.5;
    const cross=edge?position.getZ(i):position.getX(i);
    uv.setXY(i,offset+cross*.32,(end?position.getZ(i):position.getY(i))*.56+offset*2.8);
  }
  const mesh=new T.Mesh(geometry,mat);
  mesh.position.copy(a).lerp(b,.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
  root.add(mesh);
}

export function wastelandSite(data,land,grid,root,claimed,wreck,obstacles,buildings,shelterWood,sawnTimber) {
  const sites=[];
  const access=[];
  let pump;
  if (land.flat || data.terrain.inn) return {sites,access};
  const {cx,cz,ox,oz}=data;
  const outbreak=cz===0 && data.terrain.washout && Math.abs(ox-data.terrain.washout.x)<32;
  function put(location,id,stock,positions,title,note) {
    const group={...location,title,note,sites:[]};
    access.push(group);
    for (const [i,kind] of stock.entries()) {
      const {x,y,z}=positions[i];
      const site={id:`${id}:${i}`,x,y:location.y,z,kind,location:group};
      sites.push(site);
      group.sites.push(site);
      if (claimed.has(site.id)) continue;
      const item=provisionModel(kind);
      item.position.set(x,y,z);
      item.rotation.y=(i-1)*.28;
      root.add(item);
      site.item=item;
    }
  }

  const market=buildings.find(({lot,building})=>lot.kind==='market' && building.interiorPlan?.rooms.some(room=>room.id==='stock'));
  const rack=market?.building.interiorPlan.rooms.find(room=>room.id==='stock')?.fixtures.find(fixture=>fixture.kind==='stockRack');
  if (market && rack) {
    const {lot,base}=market;
    const point=(x,y,z)=>({x:lot.x+x*lot.side,y:base+y,z:lot.z+z*lot.side});
    const location=point(rack.x,.03,rack.z-.80);
    const stock=cx===0 && cz===0?['beans','wood','water','badTin','dogFood','plank']:['beans','water','badTin'];
    const positions=stock.map((kind,i)=>point(rack.x+((i%4)-1.5)*.49,
      ['wood','dogFood','plank'].includes(kind)?.609:1.009,rack.z-.13));
    if (stock.includes('plank')) positions[5]=point(rack.x+.46,.209,rack.z-.13);
    put(location,`${cx},${cz}:provision`,stock,positions,'Stockroom shelving',
      'Water reached the bottom shelf. The stock higher up has stayed dry.');
    const memo=sign('MAIN CLOSED',.39,.26,'#b6ae95',{
      ink:'#504a3d',subtitle:'USE SEALED WATER',frame:false,double:true,font:'bold 72px Arial',
    });
    const paper=point(rack.x+.90,1.65,rack.z-.325);
    memo.position.set(paper.x,paper.y,paper.z);
    memo.rotation.y=lot.side===1?Math.PI:0;
    root.add(memo);
  }
  if (cx===0 && cz===0) {
    const {x,z}=campClearing, y=grid.at(x,z);
    const shelter=new T.Group();
    shelter.name='County road rest shelter';
    root.add(shelter);
    const veneer=[.12,.225,.45,.655,.78,.89];
    let member=0;
    function wood(a,b,w,d) {
      const point=([dx,h,dz])=>new T.Vector3(x+dx,y+h,z+dz);
      sawnBeam(shelter,sawnTimber,point(a),point(b),w,d,veneer[member++%veneer.length]);
    }
    for (const dx of [-1.25,1.25]) {
      for (const dz of [1.12,2.48]) {
        const base=grid.at(x+dx,z+dz);
        const top=dz>2?1.94:2.23;
        box(shelter,footing,x+dx,base+.011,z+dz,.24,.19,.26);
        box(shelter,galvanized,x+dx,base+.13,z+dz,.157,.059,.16);
        wood([dx,base-y+.15,dz],[dx,top,dz],.139,.142);
        wood([dx,top-.56,dz],[dx,top-.045,dz+(dz>2?-.53:.53)],.075,.085);
        obstacles.push({x:x+dx,y:base,z:z+dz,radius:.12});
      }
    }
    for (const [dz,h] of [[1.12,2.23],[2.48,1.94]]) {
      wood([-1.35,h,dz],[1.35,h,dz],.148,.137);
      for (const side of [-1,1]) wood([side*1.25,h-.55,dz],[side*.72,h-.05,dz],.082,.085);
    }
    for (const dx of [-1.25,-.62,0,.62,1.25]) wood([dx,2.36,.88],[dx,1.97,2.72],.074,.114);
    for (const [i,dx] of [-.93,0,.93].entries()) {
      box(shelter,galvanized,x+dx,y+2.211+i*.004,z+1.80,.967,.026,1.88).rotation.x=.21;
      for (const seam of [-.347,-.116,.116,.347]) {
        box(shelter,galvanized,x+dx+seam,y+2.229+i*.004,z+1.80,.028,.022,1.89).rotation.x=.21;
      }
    }
    for (const [i,h] of [.36,.61,.86,1.11,1.36,1.61,1.82].entries()) {
      wood([-1.31,h,2.529],[1.31,h+i%3*.009,2.529],i===6?.166:.238,.031);
      for (const u of [-1.25,1.25]) for (const v of [-.071,.071]) {
        box(shelter,metal,x+u,y+h+v,z+2.512,.014,.014,.008);
      }
    }
    for (const dz of [2.11,2.24,2.37]) wood([-1.14,.49,dz],[1.14,.49,dz],.046,.114);
    for (const dx of [-.93,.93]) {
      const seatGround=grid.at(x+dx,z+2.15)-y;
      wood([dx,seatGround,2.15],[dx,.49,2.15],.09,.088);
      wood([dx,.426,2.06],[dx,.426,2.48],.10,.069);
    }
    obstacles.push({x,y,z:z+2.51,w:2.61,d:.14},{x,y,z:z+2.22,w:2.28,d:.40});
  }
  if (cx===0 && cz===1) {
    const kennel=buildings.find(entry=>entry.lot.civic==='kennel');
    if (kennel) {
      const {lot,base}=kennel;
      const gear=[{x:lot.x-2.8,y:base+1.08,z:lot.z+1.22},{x:lot.x-2.39,y:base+1.08,z:lot.z+1.23}];
      put({x:lot.x-1.60,y:base,z:lot.z+1.25},'kennel:counter',['bat','dogFood'],gear,
        'Intake counter','A bat and a sealed tin within reach of the cage.');
    }
    const x=dogYard.x-1.60,z=dogYard.z+.93,y=grid.at(x,z);
    const pedestal=box(root,ash,x,y+.075,z,1.1,.15,.64);
    pedestal.name='Annex reserve pump foundation';
    const motor=new T.Mesh(cylinder,galvanized);
    motor.scale.set(.24,.54,.24);
    motor.rotation.z=Math.PI/2;
    motor.position.set(x-.17,y+.43,z);
    root.add(motor);
    const housing=new T.Mesh(cylinder,galvanized);
    housing.scale.set(.18,.15,.18);
    housing.rotation.z=Math.PI/2;
    housing.position.set(x+.20,y+.39,z);
    root.add(housing);
    const coupling=new T.Mesh(cylinder,metal);
    coupling.scale.set(.075,.18,.075);
    coupling.rotation.z=Math.PI/2;
    coupling.position.set(x+.32,y+.39,z);
    root.add(coupling);
    const riser=new T.Mesh(cylinder,metal);
    riser.position.set(x+.42,y+.58,z);
    riser.scale.set(.044,.64,.044);
    root.add(riser);
    const face=new T.Mesh(cylinder,ash);
    face.rotation.x=Math.PI/2;
    face.scale.set(.072,.025,.072);
    face.position.set(x+.40,y+.73,z-.069);
    root.add(face);
    const needle=new T.Group();
    needle.position.set(x+.40,y+.73,z-.085);
    box(needle,galvanized,0,.024,0,.006,.048,.004);
    root.add(needle);
    const lamp=material('#85826b',.52,{emissive:'#adc999',emissiveIntensity:0});
    box(root,lamp,x+.38,y+.51,z-.185,.048,.045,.022);
    const plate=sign('RESERVE PUMP',.66,.20,'#4c5246',{font:'bold 62px Arial',double:true});
    plate.position.set(x,y+.74,z-.141);
    root.add(plate);
    obstacles.push({x,y,z,w:1.1,d:.66});
    pump={x,y,z,lamp,needle};
    const benchX=x+.55, benchZ=z+1.93, benchY=grid.at(benchX,benchZ);
    box(root,shelterWood,benchX,benchY+.86,benchZ,1.49,.075,.58);
    for (const dx of [-.61,.61]) for (const dz of [-.22,.22]) {
      box(root,shelterWood,benchX+dx,benchY+.42,benchZ+dz,.072,.84,.072);
    }
    obstacles.push({x:benchX,y:benchY,z:benchZ,w:1.50,d:.58});
    put({x:benchX,y:benchY,z:benchZ-.63},'annex-yard:bench',['rod','water','wood'],
      [-.49,-.05,.43].map(dx=>({x:benchX+dx,y:benchY+.900,z:benchZ})),
      'Crew workbench','A pry bar, bottled water and dry offcuts beside the old pump.');
    const bowl=new T.Mesh(cylinder,galvanized);
    bowl.scale.set(.125,.038,.125);
    bowl.position.set(dogYard.x+.35,grid.at(dogYard.x+.35,dogYard.z)+.025,dogYard.z);
    root.add(bowl);
  }
  if (cx===0 && cz===-2) {
    const {x,z}=fuelStop, y=grid.at(x,z);
    const truck=wreck.clone(true);
    truck.position.set(x+1.75,grid.at(x+1.75,z-2.15),z-2.15);
    const pitch=Math.atan2(grid.at(x+1.75,z-1.15)-grid.at(x+1.75,z-3.15),2);
    truck.rotation.set(pitch*.72,-.12,.04);
    root.add(truck);
    const bounds=new T.Box3().setFromObject(truck);
    const center=bounds.getCenter(new T.Vector3()), size=bounds.getSize(new T.Vector3());
    obstacles.push({x:center.x,y:bounds.min.y,z:center.z,w:size.x+.10,d:size.z+.10});
    const notice=sign('LODGING',1.63,.39,'#4f4b40',{subtitle:'NORTHBOUND',double:true});
    notice.position.set(x-.28,y+1.39,z+2.05);
    root.add(notice);
    box(root,timber,x-.28,y+.59,z+2.05,.09,1.2,.09);
    put({x,y,z},'0,-2:provision',['fuel'],[{x,y:y+.014,z}], 'Roadside service call',
      'The can is capped. A recent grease-pencil mark reads HEARTLAND MAINTENANCE.');
  }
  if (outbreak) {
    const x=ox+16.65, z=oz+10.9, y=grid.at(x,z);
    const signboard=sign('KEEP CLEAR',1.29,.46,'#5f5443',{subtitle:'CONTAMINATED DRAINAGE',double:true});
    signboard.position.set(x,y+.99,z);
    signboard.rotation.y=.14;
    root.add(signboard);
    box(root,metal,x,y+.39,z,.06,.79,.06);
    const random=rng(hash(data.code,1881));
    for (let i=0;i<12;i++) {
      const px=x+(random()-.5)*6, pz=z+random()*3.7, py=grid.at(px,pz);
      box(root,i%4?timber:ash,px,py+.048,pz,.16+random()*.65,.068,.14+random()*.5,random()*6.28);
    }
  }
  if (data.terrain.urban) {
    for (const lot of data.lots) {
      if (lot.civic || lot.colonia || lot.landmark || lot.fireScar || lot.floors>1 || lot.infill || lot.seed%4>1) continue;
      const front=lot.z-lot.side*lot.depth/2;
      for (const side of [-1,1]) {
        const x=lot.x+side*lot.width*.255, z=front-lot.side*.158, y=data.terrain.base;
        if ((side===1 && lot.seed%3===0) || Math.abs(x-lot.x)<1.25) continue;
        for (let j=0;j<3;j++) {
          box(root,j===1?ash:timber,x,y+1.08+j*.45,z,1.34,.14,.078,(j-1)*.04);
        }
      }
    }
  }
  const survey=floodSurveyPoint(land.washout);
  if (survey && Math.abs(survey.x-ox)<32 && Math.abs(survey.z-oz)<32) {
    const {x,z}=survey,y=grid.at(x,z);
    const board=sign('WASHOUT',1.27,.42,'#51483a',{subtitle:'FOLLOW THE RAIL',double:true});
    board.position.set(x,y+1.08,z);
    root.add(board);
    for (const dx of [-.45,.45]) box(root,timber,x+dx,y+.49,z,.07,.98,.07);
    return {sites,access,survey:{x,y,z}};
  }
  return {sites,access,pump};
}

export function overcastSky(scene,seed) {
  const random=rng(9151);
  const grain=Uint8Array.from({length:128*128},()=>Math.floor(random()*256));
  const noise=new T.DataTexture(grain,128,128,T.RedFormat);
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.magFilter=noise.minFilter=T.LinearFilter;
  noise.needsUpdate=true;
  const bearings=rng(seed^15571);
  function direction(bearing,elevation) {
    return new T.Vector3(Math.sin(bearing)*Math.cos(elevation),Math.sin(elevation),-Math.cos(bearing)*Math.cos(elevation));
  }
  const north=.34+(bearings()-.5)*.27, southwest=3.98+(bearings()-.5)*.50;
  const uniforms={dusk:{value:0},shift:{value:0},seconds:{value:0},nightLights:{value:0},
    horizon:{value:new T.Color('#666c6a')},noise:{value:noise},
    sun:{value:0},sunDirection:{value:new T.Vector3(0,1,0)},
    amber:{value:direction(north,.118)},pale:{value:direction(north+.051,.104)},red:{value:direction(southwest,.087)}};
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,fog:false,
    vertexShader:`
      varying vec3 direction;
      void main(){direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float dusk;
      uniform float shift;
      uniform float seconds;
      uniform float nightLights;
      uniform vec3 horizon;
      uniform float sun;
      uniform vec3 sunDirection;
      uniform vec3 amber;
      uniform vec3 pale;
      uniform vec3 red;
      uniform sampler2D noise;
      varying vec3 direction;
      float field(vec2 q){return texture2D(noise,(q+.5)/128.).r;}
      float buriedLight(vec3 dir,vec3 aim,float band,float visibility) {
        float separation=distance(dir,aim);
        float core=1.-smoothstep(.00135,.0048,separation);
        float halo=1.-smoothstep(.003,.039,separation);
        float veil=1.-smoothstep(.0,.115,separation);
        return (core*.62*visibility+halo*halo*.18+veil*veil*.042)*mix(.36,1.,band);
      }
      void main(){
        vec3 dir=normalize(direction);
        vec2 p=dir.xz/(.30+max(.0,dir.y))*5.+vec2(shift,0);
        float grain=.55*field(p)+.3*field(p*2.03)+.15*field(p*4.17);
        float up=smoothstep(.01,.65,max(.0,dir.y));
        float band=smoothstep(.31,.77,grain);
        // Canonical fog-walk sky: inside the fog bank the sky is the fog, a touch brighter overhead with
        // only faint cloud structure. It follows the fog colour, so night takes it to black.
        vec3 clouds=horizon*mix(.9,1.1,band)*mix(1.,1.16,up);
        float amberPulse=.72+.23*sin(seconds*.39)+.05*sin(seconds*2.13);
        float palePulse=.30+.62*smoothstep(-.75,.65,sin(seconds*.22+.8));
        float redPulse=.52+.24*sin(seconds*.31+2.1);
        vec3 anomaly=vec3(.94,.58,.27)*buriedLight(dir,amber,band,amberPulse)
          + vec3(.43,.73,.68)*buriedLight(dir,pale,band,palePulse)
          + vec3(.79,.33,.21)*buriedLight(dir,red,band,redPulse);
        float angle=distance(dir,sunDirection);
        float disc=1.-smoothstep(.006,.011,angle);
        float halo=1.-smoothstep(.006,.15,angle);
        float veil=mix(.6,1.,band);
        vec3 scattered=vec3(.83,.72,.55)*sun*veil*(disc*.62+halo*halo*.24);
        gl_FragColor=vec4(mix(horizon,clouds,up)+anomaly*nightLights+scattered,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh=new T.Mesh(new T.SphereGeometry(226,32,16),material);
  mesh.renderOrder=100;
  mesh.frustumCulled=false;
  scene.add(mesh);
  return (camera,color,time,seconds,conditions)=>{
    mesh.position.copy(camera.position);
    uniforms.horizon.value.copy(color);
    uniforms.shift.value=conditions.drift+seconds*.00039;
    uniforms.sun.value=conditions.sun;
    uniforms.sunDirection.value.fromArray(conditions.direction);
    uniforms.dusk.value=time<6 || time>=20 ? 1 : 0;
    uniforms.seconds.value=seconds;
    uniforms.nightLights.value=time<8 ? 1-.72*T.MathUtils.smoothstep(time,5,8) :
      .28+.72*T.MathUtils.smoothstep(time,16,20.5);
  };
}
