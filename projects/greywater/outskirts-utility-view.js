import * as T from 'three';
import { material, sign } from './buildings.js';
import { BLOCK } from './infinite-plan.js';
import { failedRoad, hasDetour, onRoad } from './outskirts-roads.js';
import { switchboard } from './outskirts-switchboard.js';

const body = material('#505c53',.83);
const steel = material('#737873',.69,{metalness:.25});
const rust = material('#775942',.86);
const paint = material('#8b7550',.79);
const black = material('#343b37',.88);
const wire = material('#3f4747',.79);
const cube = new T.BoxGeometry();
const pipe = new T.CylinderGeometry(1,1,1,10);
const openPipe = new T.CylinderGeometry(1,1,1,16,1,true);
const wheel = new T.TorusGeometry(.19,.028,7,18);
const timberPole = new T.CylinderGeometry(.66,1,1,9);
const ceramic = material('#616c63',.53);
const insulator=new T.LatheGeometry([[0,0],[.043,0],[.045,.043],[.072,.052],[.044,.073],
  [.068,.088],[.041,.109],[.059,.126],[.028,.15],[0,.15]].map(([x,y])=>new T.Vector2(x,y)),10);
for (const asset of [body,steel,rust,paint,black,wire,cube,pipe,openPipe,wheel,timberPole,ceramic,insulator]) asset.userData.shared = true;

function piece(root,geometry,mat,x,y,z,w,h,d) {
  const mesh = new T.Mesh(geometry,mat);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  root.add(mesh);
  return mesh;
}

function tube(root,mat,points,radius,sides=6) {
  const path = new T.CatmullRomCurve3(points);
  const geometry = new T.TubeGeometry(path,Math.max(5,points.length*2),radius,sides,false);
  root.add(new T.Mesh(geometry,mat));
}

function splash(root,fixture,y,ground,network,pools) {
  const {id,x,z,kind}=fixture;
  const tap=kind==='tap', river=id==='river';
  const direction=tap || river ? 1 : Math.sign(z)||1;
  const mouthY=y+(tap?.410:.365);
  const mouthZ=z+(tap?.323:0);
  const water=new T.Group();
  water.name=`${tap?'Tap stream':'Water spray'} · ${id}`;
  water.position.set(x,mouthY,mouthZ);
  root.add(water);

  const uniforms={clock:{value:0},pressure:{value:0},down:{value:direction},tap:{value:tap?1:0}};
  const sharedVertex=`
    uniform float clock;
    uniform float pressure;
    uniform float down;
    uniform float tap;
    vec3 flight(float t,float drift) {
      float speed=mix(.64,2.7,sqrt(pressure));
      float launch=mix(.6+1.05*pressure,-.42,tap);
      return vec3(drift,t*launch-4.9*t*t,down*t*speed*mix(1.,.48,tap));
    }
  `;
  const streamMaterial=new T.ShaderMaterial({
    uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:sharedVertex+`
      varying vec2 waterAt;
      void main(){
        float t=position.x*mix(.50,.27,tap);
        float angle=position.y*6.2831853;
        float wobble=sin(21.*position.x-clock*18.);
        float radius=mix(.041,.013,tap)*(1.-.60*position.x)*(.58+pressure*.42);
        vec3 tangent=normalize(flight(t+.01,0.)-flight(t,0.));
        vec3 round=vec3(0.,-tangent.z,tangent.y);
        vec3 p=flight(t,0.)+(vec3(cos(angle),0.,0.)+round*sin(angle))*radius;
        p.x+=wobble*.028*position.x*(1.-tap);
        waterAt=vec2(position.x,position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      uniform float clock;
      varying vec2 waterAt;
      void main(){
        float highlight=pow(.5+.5*sin(waterAt.y*6.2831853+.85*sin(18.*waterAt.x-clock*14.)),4.);
        float glint=.35+.65*pow(.5+.5*cos(54.*waterAt.x-clock*27.),3.);
        vec3 tint=mix(vec3(.29,.42,.43),vec3(.78,.88,.89),highlight*glint);
        gl_FragColor=vec4(tint,(.23+highlight*.36)*(1.-smoothstep(.52,1.,waterAt.x)));
        #include <colorspace_fragment>
      }
    `,
  });
  const triangles=[];
  for (let i=0;i<22;i++) for (let side=0;side<9;side++) {
    const a=i/22,b=(i+1)/22,u=side/9,v=(side+1)/9;
    triangles.push(a,u,0,b,u,0,b,v,0,a,u,0,b,v,0,a,v,0);
  }
  const streamGeo=new T.BufferGeometry();
  streamGeo.setAttribute('position',new T.Float32BufferAttribute(triangles,3));
  const stream=new T.Mesh(streamGeo,streamMaterial);
  stream.frustumCulled=false;
  water.add(stream);

  const drops=[];
  for (let i=0;i<(tap?19:69);i++) {
    const phase=(i*.6180339887)%1, drift=Math.sin(i*2.39996), speed=Math.cos(i*2.39996);
    drops.push(phase,drift,speed,phase,drift,speed+.42);
  }
  const streakGeo=new T.BufferGeometry();
  streakGeo.setAttribute('position',new T.Float32BufferAttribute(drops,3));
  const splatter=new T.LineSegments(streakGeo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:sharedVertex+`
      varying float opacity;
      void main(){
        float life=fract(clock*(tap>0. ? 1.7 : 1.35)+position.x);
        float t=max(0.,life*mix(.73,.36,tap)+position.z*.021);
        vec3 p=flight(t,position.y*t*t*mix(1.5,.34,tap));
        p.z+=position.z*t*t*.36;
        opacity=smoothstep(.02,.30,life)*(1.-smoothstep(.82,1.,life));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying float opacity;
      void main(){gl_FragColor=vec4(.72,.81,.80,opacity*.63);}
    `,
  }));
  splatter.frustumCulled=false;
  water.add(splatter);

  let puddle, last=0, accumulated=0;
  if (!river) {
    const radius=tap?.44:1.11, centerX=x, centerZ=z+direction*(tap?.62:1.28);
    pools.push({id,tap,x:centerX,z:centerZ,y:ground(centerX,centerZ),radius});
    const vertices=[], uv=[];
    function point(r,a) {
      const dx=Math.cos(a)*r*(1+.075*Math.sin(a*7)+.10*Math.cos(a*3));
      const dz=Math.sin(a)*r*(1+.09*Math.sin(a*5));
      const px=centerX+dx*radius*.64,pz=centerZ+dz*radius;
      vertices.push(px,ground(px,pz)+.021,pz);
      uv.push(dx,dz);
    }
    for (let j=0;j<3;j++) for (let i=0;i<28;i++) {
      const a=i*Math.PI/14,b=(i+1)*Math.PI/14,inner=j/3,outer=(j+1)/3;
      point(inner,a);point(outer,b);point(outer,a);
      point(inner,a);point(inner,b);point(outer,b);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const mat=new T.ShaderMaterial({
      uniforms:{clock:uniforms.clock,wet:{value:0}},
      transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,
      vertexShader:`varying vec2 at; void main(){at=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        uniform float clock,wet;
        varying vec2 at;
        void main(){
          float r=length(at);
          float ring=pow(.5+.5*cos(r*62.-clock*17.),6.)*max(0.,.71-r)*.55;
          float edge=1.-smoothstep(.56+.10*sin(at.y*23.)+.08*cos(at.x*16.),1.,r);
          gl_FragColor=vec4(vec3(.13,.19,.19)+ring*.22,wet*edge*.65);
        }
      `,
    });
    puddle=new T.Mesh(g,mat);
    puddle.name=`${tap?'Tap runoff':'Runoff'} · ${id}`;
    root.add(puddle);
  }
  return {
    clock:uniforms.clock,
    audibleAt(px,pz) {
      return water.visible?Math.max(0,1-Math.hypot(px-x,pz-z)/7)*uniforms.pressure.value*(tap?.42:1):0;
    },
    apply(seconds) {
      const flow=tap?network.tapFlow(fixture):network.flow(id);
      water.visible=(tap || network.isBroken(id)) && flow>(tap?.002:.012);
      uniforms.pressure.value=Math.min(1,flow/(tap?.21:1));
      if (puddle) {
        const dt=Math.max(0,Math.min(.25,seconds-last));
        last=seconds;
        accumulated=Math.min(1,Math.max(0,accumulated+dt*(water.visible?(tap?flow*3:.4):-.018)));
        const wet=Math.max(accumulated,tap?0:network.wet(id));
        puddle.material.opacity=wet*.65;
        puddle.material.uniforms.wet.value=wet;
        puddle.visible=wet>.018;
      }
    },
  };
}

export function utilityView(data,land,grid,root,network,obstacles,hydrant,paved,lumber) {
  if (!network) return null;
  const {ox,oz,cx,cz,terrain} = data;
  const left=ox-BLOCK/2, right=ox+BLOCK/2;
  const hardware=[], effects=[], flows=[], pools=[];
  for (const mesh of paved) mesh.updateMatrixWorld(true);
  const cast=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,25);
  const ground=(x,z)=>{
    if (hasDetour(terrain.washout,x,z)) return land.throughGrade(x)+.025;
    if (onRoad(terrain.mask,x-ox,z-oz) && !failedRoad(terrain.washout,x,z)) return land.grade(terrain,x,z)+.13;
    return grid.at(x,z);
  };
  function socketHeight(x,z) {
    let surface=grid.at(x,z);
    for (const [dx,dz] of [[0,0],[.14,0],[-.14,0],[0,.14],[0,-.14]]) {
      cast.ray.origin.set(x+dx,terrain.base+12,z+dz);
      const hit=cast.intersectObjects(paved,false)[0];
      if (hit) surface=Math.max(surface,hit.point.y);
    }
    return surface;
  }
  function powerPole(x,z,base,top,branch=false) {
    const pole=piece(root,timberPole,lumber,x,(top+base+.16)/2,z,.146,top-base+.16,.146);
    pole.name='Tapered timber utility pole';
    const height=top-.20;
    piece(root,cube,lumber,x,height,z-(branch?0:.13),branch?.79:.15,.12,branch?.13:1.42);
    for (const span of branch?[-.15,.16]:[-.64,.34]) {
      piece(root,insulator,ceramic,x+(branch?span:0),top-.15,z+(branch?0:span),1,1,1);
      if (!branch) {
        tube(root,steel,[new T.Vector3(x,top-.78,z),new T.Vector3(x,top-.24,z+span*.87)],.018,5);
      }
    }
    for (const offset of [0,.11]) piece(root,pipe,black,x,base+.18+offset,z,.154,.014,.154);
    obstacles.push({x,z,y:base,radius:.20});
  }
  const annexLine=network.plan.lines.find(span=>span.id==='annex');
  if (annexLine && cx===0 && (cz===0||cz===1)) {
    const x=annexLine.x1,z0=Math.max(oz-BLOCK/2,annexLine.z1),z1=Math.min(oz+BLOCK/2,annexLine.z2);
    for (const offset of [-.14,.16]) {
      const points=Array.from({length:Math.ceil((z1-z0)/2)+1},(_,i)=>{
        const z=Math.min(z0+i*2,z1);
        return new T.Vector3(x+offset,grid.at(x,z)+5.8-.39*Math.abs(Math.sin((z+6.66)*Math.PI/16)),z);
      });
      tube(root,wire,points,.020);
    }
    for (const z of [-6.66,10,26,42,58.62].filter(z=>z>=z0&&z<=z1)) {
      const y=grid.at(x,z);
      powerPole(x,z,y,y+5.8-.39*Math.abs(Math.sin((z+6.66)*Math.PI/16)),true);
    }
  }
  if (cx===0 && cz===1) {
    const seed=network.plan.byBlock.get('0,1')?.find(fixture=>fixture.id==='annex');
    if (seed) {
      const {x,z}=seed, y=ground(x,z);
      const fixture={...seed,y};
      hardware.push(fixture);
      const cabinet=switchboard(fixture,network);
      root.add(cabinet.root);
      effects.push(cabinet.update);
      obstacles.push({x,z,y,w:.84,d:.65});
    }
  }

  if (cz===0) {
    const poles=new Set();
    const fixturesHere = network.plan.byBlock.get(`${cx},${cz}`) ?? [];
    for (const span of network.plan.lines) {
      const a=Math.max(left,span.x1),b=Math.min(right,span.x2);
      if (a>=b) continue;
      if (span.kind==='power') {
        for (const z of [span.z1-.64,span.z1+.34]) {
          const points=Array.from({length:7},(_,i)=>{
            const x=a+(b-a)*i/6, t=(x-span.x1)/(span.x2-span.x1);
            return new T.Vector3(x,land.throughGrade(x)+7.35-1.05*Math.sin(t*Math.PI),z);
          });
          tube(root,wire,points,.024);
        }
        for (const x of [span.x1,span.x2]) if (x>=left && x<right) poles.add(x);
      } else if (span.id==='river') {
        const z=span.z1+1.14;
        const samples = Math.max(3,Math.ceil((b-a)/3)+1);
        const points=Array.from({length:samples},(_,i)=>{
          const x=a+(b-a)*i/(samples-1);
          return new T.Vector3(x,land.throughGrade(x)-.36,z);
        });
        tube(root,steel,points,.13,9);
        for (let x=Math.ceil(a/4)*4;x<b;x+=4) {
          piece(root,cube,rust,x,land.throughGrade(x)-.25,z-.22,.13,.53,.56);
        }
      }
    }
    for (const x of poles) {
      const z=-6.66, base=grid.at(x,z), top=land.throughGrade(x)+7.35;
      if (top-base<=.5) continue;
      powerPole(x,z,base,top);
    }
    for (const seed of fixturesHere) {
      const {x,z,kind}=seed;
      const y=seed.deck?land.throughGrade(x)+.02:kind==='tap'?socketHeight(x,z):ground(x,z);
      const fixture={...seed,y};
      hardware.push(fixture);
      if (kind==='breaker') {
        const cabinet=switchboard(fixture,network);
        root.add(cabinet.root);
        effects.push(cabinet.update);
        obstacles.push({x,z,y,w:.84,d:.65});
      } else if (kind==='valve' || kind==='crossover') {
        piece(root,cube,black,x,y+.025,z,.49,.064,.33);
        piece(root,pipe,rust,x,y+.123,z,.077,.56,.077).rotation.z=Math.PI/2;
        for (const dx of [-.19,.19]) {
          piece(root,pipe,steel,x+dx,y+.123,z,.117,.039,.117).rotation.z=Math.PI/2;
          for (const dz of [-.084,.084]) piece(root,pipe,body,x+dx,y+.123,z+dz,.016,.060,.016).rotation.z=Math.PI/2;
        }
        piece(root,pipe,body,x,y+.216,z,.097,.27,.097);
        piece(root,pipe,steel,x,y+.354,z,.117,.041,.117);
        piece(root,pipe,rust,x,y+.458,z,.022,.20,.022);
        const hand=new T.Group();
        hand.position.set(x,y+.565,z);
        root.add(hand);
        piece(hand,wheel,paint,0,0,0,1,1,1).rotation.x=-Math.PI/2;
        for (const angle of [0,Math.PI/3,Math.PI*2/3]) piece(hand,cube,paint,0,0,0,.36,.028,.024).rotation.y=angle;
        piece(hand,pipe,steel,0,0,0,.048,.046,.048);
        effects.push(()=>{hand.rotation.y=network.isOn(fixture)?0:Math.PI/2;});
      } else if (kind==='break') {
        piece(root,pipe,rust,x,y+.075,z,.137,.15,.137);
        piece(root,openPipe,steel,x,y+.23,z,.095,.27,.095);
        piece(root,pipe,black,x,y+.329,z,.086,.004,.086);
        const cover=piece(root,pipe,paint,x,y+.357,z,.105,.03,.105);
        effects.push(()=>{
          cover.rotation.z=network.isBroken(fixture.id)?-.87:0;
          cover.position.x=x+(network.isBroken(fixture.id)?.138:0);
        });
        flows.push(splash(root,fixture,y,ground,network,pools));
      } else if (kind==='tap') {
        const model=hydrant.clone(true);
        model.name='Hydrant on concrete collar';
        model.position.set(x,y+.055,z);
        root.add(model);
        piece(root,pipe,steel,x,y+.013,z,.225,.086,.225);
        const port=y+.055;
        piece(root,pipe,rust,x,port+.435,z+.245,.042,.149,.042).rotation.x=Math.PI/2;
        piece(root,pipe,steel,x,port+.417,z+.323,.038,.045,.038);
        piece(root,pipe,black,x,port+.395,z+.323,.027,.008,.027);
        flows.push(splash(root,fixture,port,ground,network,pools));
      }
      const radius = kind==='breaker'?.29:.20;
      obstacles.push({x,z,y,radius});
    }
  }

  const towns=network.plan.towns;
  const serviceTown=terrain.urban && towns.find(town=>Math.abs(town.cx-cx)<=1 && Math.abs(town.cz-cz)<=1);
  function apply(timestamp) {
    for (const effect of effects) effect(timestamp);
    for (const flow of flows) flow.apply(timestamp);
  }
  apply(0);
  function wetAt(x,y,z) {
    return pools.some(pool=>!pool.tap && Math.abs(y-pool.y)<.36 && network.wet(pool.id)>.48 &&
      ((x-pool.x)/(pool.radius*.64))**2+((z-pool.z)/pool.radius)**2<1);
  }
  return {hardware,serviceTown,apply,wetAt,
    animate(seconds){for (const flow of flows) flow.clock.value=seconds;},
    audibleAt(x,z){return flows.reduce((level,flow)=>Math.max(level,flow.audibleAt(x,z)),0);},
  };
}
