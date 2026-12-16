import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../parts/worldgen.js';
import { loadAnimal } from './procedural-wildlife.js';
import { characterBlocks,playerBodyRadius } from './character-contact.js';

const matte=color=>new T.MeshStandardMaterial({color,roughness:.93});
const dark=matte('#242521'), wood=matte('#4d4332'), limestone=matte('#8b8171');
const box=new T.BoxGeometry(), sphere=new T.SphereGeometry(1,10,7);
const cloak=new T.CylinderGeometry(.31,.39,1,9);
function piece(root,geometry,material,x,y,z,w,h,d) {
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  root.add(mesh);
  return mesh;
}

export function weatheredFabric(source,wool) {
  const cloth=source.clone();
  cloth.color.set('#b8a18d');
  if (wool) cloth.map=wool;
  cloth.side=T.DoubleSide;
  cloth.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 garment;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ngarment=position;');
    shader.fragmentShader='varying vec3 garment;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float weave = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      vec3 dyed = mix(vec3(.018,.014,.011), vec3(.100,.085,.071), clamp(weave*3.2,0.,1.));
      float streak = .52+.48*sin(garment.x*33.+sin(garment.y*7.6+garment.z*8.)*2.)*sin(garment.y*9.6);
      float salt = smoothstep(.49,.87,streak)*(1.-smoothstep(.46,1.16,garment.y));
      float wet = smoothstep(.40,.84, sin(garment.y*8.9+garment.z*10.)*.33+.52)*.35;
      diffuseColor.rgb = mix(dyed,diffuseColor.rgb,.14)*(1.-wet)+vec3(.087,.069,.050)*salt*.56;
    `);
  };
  cloth.customProgramCacheKey=()=>'choir-weathered-canvas';
  return cloth;
}

export function bridgeProcession(scene,crossing,marks,save,wardrobe,footstep,software,recognition=false) {
  const group=new T.Group();
  group.name='The Silent Brotherhood';
  group.visible=false;
  scene.add(group);
  const random=rng(49017);
  const rows=[[],[],[]];
  function person(along,across,variant,height=1) {
    const walker={along,across,height,phase:random(),tint:.77+random()*.23,
      radius:.28*height,offset:0,turn:0,carrier:variant===2,x:0,y:0,z:0};
    rows[variant].push(walker);
    return walker;
  }
  person(7.45,-.11,0,1.035);
  const familiar=person(5.07,.58,1,1.01);
  const closeResident=recognition?.resident;
  if (closeResident) group.add(closeResident.group);
  const cuff=recognition&&!closeResident?new T.Group():null;
  if (cuff) {
    cuff.name='Eliot’s red armband';
    piece(cuff,box,matte('#774637'),-.294,1.10,0,.125,.052,.14);
    group.add(cuff);
  }
  for(const along of [1.57,-1.58]) for(const across of [-.49,.49]) person(along,across,2,.98);
  for(let row=0;row<14;row++) for(let column=0;column<3;column++) {
    person(-4.4-row*1.95-(random()-.5)*1.30,1.21*(column-1)+(random()-.5)*.48,(row+column)%2,.91+random()*.13);
  }
  wardrobe.scene.updateMatrixWorld(true);
  const source=[/sanded/i,/river.silt/i,/bearers/i].map(pattern=>
    wardrobe.scene.children.find(node=>pattern.test(node.name)));
  const walkers=source.map((root,variant)=>{
    const flock=rows[variant], parts=[];
    root.traverse(node=>{
      if (!node.isMesh) return;
      const material=node.material.name.includes('canvas')?weatheredFabric(node.material,recognition?.wool):node.material;
      const mesh=new T.InstancedMesh(node.geometry,material,flock.length);
      mesh.boundingSphere=new T.Sphere(new T.Vector3(),39);
      mesh.name=`Choir · ${material.name}`;
      const influences=node.morphTargetInfluences;
      const pose={morphTargetInfluences:new Array(influences?.length??0).fill(0)};
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      for(const [i,walker] of flock.entries()) {
        mesh.setColorAt(i,new T.Color().setScalar(walker.tint));
        if (influences) mesh.setMorphAt(i,pose);
      }
      if (mesh.morphTexture) mesh.morphTexture.needsUpdate=true;
      group.add(mesh);
      parts.push({mesh,pose,local:node.matrixWorld.clone()});
    });
    return {flock,parts};
  });
  const silhouettes=rows.flat();
  const silhouetteShape=mergeGeometries([
    new T.CylinderGeometry(.245,.37,1.25,8).translate(0,.91,0),
    new T.CylinderGeometry(.16,.245,.41,8).translate(0,1.70,0),
    new T.ConeGeometry(.179,.59,9).rotateX(-.16).translate(0,1.99,-.039),
    ...[-1,1].flatMap(side=>[
      new T.CylinderGeometry(.074,.086,.58,6).rotateZ(side*.10).translate(side*.28,1.28,.014),
      new T.BoxGeometry(.13,.28,.25).translate(side*.125,.17,.035),
    ]),
  ]);
  const farWalkers=new T.InstancedMesh(silhouetteShape,matte('#2b2621'),silhouettes.length);
  farWalkers.name='Brotherhood · distant silhouettes';
  farWalkers.boundingSphere=new T.Sphere(new T.Vector3(),39);
  farWalkers.instanceMatrix.setUsage(T.DynamicDrawUsage);
  for (const [i,walker] of silhouettes.entries()) farWalkers.setColorAt(i,new T.Color().setScalar(walker.tint));
  group.add(farWalkers);
  const transform=new T.Object3D(), combined=new T.Matrix4();
  const litter=new T.Group();
  litter.name='The Listener · procession idol';
  group.add(litter);
  for (const side of [-1,1]) {
    piece(litter,box,wood,side*.48,0,0,.076,.085,4.14);
    piece(litter,box,wood,0,.032,side*.52,1.03,.10,.12);
  }
  piece(litter,box,dark,0,.10,0,.78,.14,1.21);
  piece(litter,cloak,limestone,0,.62,0,1.47,1.03,1.10);
  piece(litter,sphere,limestone,0,1.20,0,.34,.34,.28);
  piece(litter,sphere,dark,0,1.17,.232,.192,.111,.078);
  for(const side of [-1,1]) {
    const arm=piece(litter,box,limestone,side*.32,.75,.29,.26,.65,.23);
    arm.rotation.z=side*.36;
  }
  const saved=marks.siltbankProcessionX;
  const hasSaved=Number.isFinite(saved);
  const direction=hasSaved&&!marks.siltbankProcessionWest?1:-1;
  const origin=direction<0?384:318;
  let x=hasSaved?T.MathUtils.clamp(saved,181,857):origin;
  let started=hasSaved&&!marks.siltbankProcession, gait=Math.abs(x-origin)*5.6/.95;
  let poseClock=Infinity;
  let wasDistant;
  const footSections=[{along:5,phase:0,weight:1},{along:-5,phase:.39,weight:.84},
    {along:-15,phase:.71,weight:.76},{along:-25,phase:.18,weight:.68}];
  const footPosition={x:0,y:0,z:0};
  let showingFamiliar=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // The column follows a fixed route. Sample the surveyed deck once per
  // half metre and interpolate so every body can update without probing it each frame.
  const heights=new Map();
  function routeHeight(index) {
    if (!heights.has(index)) {
      const px=index*.5;
      const bend=T.MathUtils.smoothstep(px,811,852);
      const z=3.3+12*bend;
      const ground=crossing.ground(px,z);
      heights.set(index,T.MathUtils.lerp(crossing.drive(px,Math.min(z,5.3))??ground,ground,bend));
    }
    return heights.get(index);
  }
  function route(px) {
    const bend=T.MathUtils.smoothstep(px,811,852), sample=Math.floor(px*2);
    return {z:3.3+12*bend,y:T.MathUtils.lerp(routeHeight(sample),routeHeight(sample+1),px*2-sample),
      yaw:direction<0?-Math.PI/2:Math.PI/2-bend*.31};
  }
  function placeWalkers(player,dt) {
    for (const walker of silhouettes) {
      walker.x=x+direction*walker.along;
      const row=route(walker.x);
      walker.y=row.y;
      const lane=row.z+walker.across;
      const ahead=direction*(player.x-walker.x);
      const near=Math.abs(player.y-row.y)<.85 && ahead>-.62 && ahead<1.28 &&
        Math.abs(player.z-lane)<.73;
      if (near && !walker.carrier && !walker.turn) {
        walker.turn=Math.sign(lane-player.z)||(walker.across<0?-1:1);
      }
      const desired=near&&!walker.carrier?walker.turn*.69:0;
      walker.offset=T.MathUtils.damp(walker.offset,desired,near?8:3,dt);
      if (!near && Math.abs(walker.offset)<.02) walker.turn=0;
      if (near && !walker.carrier) {
        const radius=walker.radius+playerBodyRadius;
        if (Math.abs(ahead)<radius) {
          const clearance=Math.sqrt(radius*radius-ahead*ahead)+.015;
          const edge=player.z+walker.turn*clearance-lane;
          walker.offset=walker.turn>0?Math.max(walker.offset,edge):Math.min(walker.offset,edge);
        }
      }
      walker.z=lane+walker.offset;
      walker.yaw=row.yaw;
    }
  }

  function carrierStops(nextX,player) {
    return rows[2].some(walker=>{
      const px=nextX+direction*walker.along;
      if (Math.abs(px-player.x)>.56) return false;
      const row=route(px);
      const z=row.z+walker.across;
      if (Math.abs(z-player.z)>.56 || Math.abs(row.y-player.y)>.85) return false;
      const radius=walker.radius+playerBodyRadius;
      const d=(px-player.x)**2+(z-player.z)**2;
      return d<radius*radius && Math.abs(px-player.x)<Math.abs(px-direction*(nextX-x)-player.x);
    });
  }

  return {
    group,
    get positionX(){return x;},
    count:silhouettes.length,
    knownWalker(player) {
      return recognition && group.visible && Math.abs(familiar.y-player.y)<1.05 &&
        Math.hypot(familiar.x-player.x,familiar.z-player.z)<17?familiar:null;
    },
    walkerNear(player,reach=1.9) {
      if (!group.visible) return null;
      return silhouettes.find(walker=>Math.abs(walker.y-player.y)<.85 &&
        Math.hypot(walker.x-player.x,walker.z-player.z)<reach)??null;
    },
    blocks(x,y,z,from) {
      if (!group.visible || Math.abs(z-group.position.z)>3 || Math.abs(x-group.position.x)>34) return false;
      return silhouettes.some(walker=>characterBlocks(walker,walker.radius,x,y,z,from));
    },
    update(player,dt,yaw) {
      if (!started && !marks.siltbankProcession && player.z<92 && player.z>-55 && player.x>299 && player.x<400) {
        started=true;
        if (direction<0) marks.siltbankProcessionWest=true;
      }
      if (!started) return;
      const lastGait=gait, previousX=x;
      const nextX=x+direction*dt*.95;
      if (!carrierStops(nextX,player)) {
        x=nextX;
        gait+=dt*5.6;
      }
      if (x>857 || x<181) {
        group.visible=false;
        started=false;
        marks.siltbankProcession=true;
        delete marks.siltbankProcessionX;
        save();
        return;
      }
      marks.siltbankProcessionX=Math.floor(x);
      const range=Math.hypot(x-player.x,3.3-player.z);
      group.visible=range<146;
      if (!group.visible) return;
      placeWalkers(player,dt);
      for (const section of footSections) {
        const beat=Math.floor(gait/Math.PI+section.phase);
        if (beat===Math.floor(lastGait/Math.PI+section.phase)) continue;
        const px=x+direction*section.along;
        if (Math.hypot(px-player.x,3.3-player.z)>58) continue;
        const at=route(px);
        Object.assign(footPosition,{x:px,y:at.y,z:at.z+(beat%2?.48:-.48)});
        footstep(footPosition,player,yaw,section.weight);
      }
      poseClock+=dt;
      const at=route(x);
      group.position.set(x,at.y,at.z);
      if (cuff) {
        cuff.visible=range<27;
        cuff.position.set(familiar.x-x,familiar.y-at.y,familiar.z-at.z);
        cuff.rotation.y=familiar.yaw;
      }
      if (closeResident) {
        const isClose=Math.hypot(familiar.x-player.x,familiar.z-player.z)<27;
        if (isClose!==showingFamiliar) poseClock=Infinity;
        showingFamiliar=isClose;
        closeResident.group.visible=isClose;
        if (isClose) {
          closeResident.group.position.set(familiar.x-x,familiar.y-at.y,familiar.z-at.z);
          closeResident.group.rotation.y=familiar.yaw;
          closeResident.pace(.95);
          closeResident.play('Walk');
          if (x!==previousX) closeResident.update(dt);
        }
      }
      const sway=reduced.matches?.55:1;
      litter.position.set(0,1.08+Math.sin(gait)*.018*sway,0);
      litter.rotation.set(0,at.yaw,Math.sin(gait*.5)*.021*sway);
      const threshold=software?31:59;
      const distant=range>threshold+(wasDistant?-3:3);
      if (distant!==wasDistant) {
        farWalkers.visible=distant;
        for (const {parts} of walkers) for (const {mesh} of parts) mesh.visible=!distant;
        wasDistant=distant;
        poseClock=Infinity;
      }
      // Translation stays smooth. Distant robe poses need fewer morph uploads.
      if (poseClock<(distant?.14:.054)) return;
      poseClock=0;
      if (distant) {
        for (const [i,walker] of silhouettes.entries()) {
          const step=Math.sin(gait+walker.phase*Math.PI*2);
          transform.position.set(walker.x-x,walker.y-at.y+.016*Math.abs(step),walker.z-at.z);
          transform.rotation.set(.015*step,walker.yaw,.028*step*sway);
          transform.scale.setScalar(walker===familiar&&showingFamiliar?0:walker.height*.80);
          transform.updateMatrix();
          farWalkers.setMatrixAt(i,transform.matrix);
        }
        farWalkers.instanceMatrix.needsUpdate=true;
        return;
      }
      for(const {flock,parts} of walkers) {
        for(const [i,walker] of flock.entries()) {
          transform.position.set(walker.x-x,walker.y-at.y,walker.z-at.z);
          transform.rotation.set(0,walker.yaw+(walker.phase-.5)*.10-walker.offset*direction*.24,0);
          transform.scale.setScalar(walker===familiar&&showingFamiliar?0:walker.height);
          transform.updateMatrix();
          const phase=gait/6.2831853+walker.phase;
          for(const {mesh,pose,local} of parts) {
            mesh.setMatrixAt(i,combined.multiplyMatrices(transform.matrix,local));
            const weights=pose.morphTargetInfluences;
            if (!weights.length) continue;
            const key=(phase%1)*weights.length, index=Math.floor(key), alpha=key-index;
            weights.fill(0);
            weights[index]=(1-alpha)*sway;
            weights[(index+1)%weights.length]=alpha*sway;
            mesh.setMorphAt(i,pose);
          }
        }
        for(const {mesh} of parts) {
          mesh.instanceMatrix.needsUpdate=true;
          if (mesh.morphTexture) mesh.morphTexture.needsUpdate=true;
        }
      }
    },
  };
}

export function crowsOverhead(scene,seed,call) {
  const random=rng(seed^47239);
  const flock=new T.Group();
  flock.name='Crows';
  flock.visible=false;
  scene.add(flock);
  const anchor=new T.Vector3(), position=new T.Vector3(), velocity=new T.Vector3(), source=new T.Vector3();
  let loading, birds=[], next=0, start=-Infinity, lastCall=-Infinity;
  function prepare() {
    loading??=Promise.all(Array.from({length:4},(_,i)=>{
      const phase=i*1.1+random()*.9, scatter=i*1.8;
      const angle=phase*.1, radius=12+scatter;
      return loadAnimal('crow',{
        ground:()=>6.1+scatter*.37,
        position:new T.Vector3(Math.cos(angle)*radius,6.1,Math.sin(angle)*radius),
        heading:-angle,
      }).then(animal=>{
        animal.setLod(2);
        return {animal,phase,scatter};
      });
    })).then(result=>{
      birds=result;
      flock.add(...birds.map(({animal})=>animal.object));
    }).catch(error=>console.warn('Crows could not load.',error));
    return loading;
  }
  return {
    flock,prepare,
    update(player,seconds,sheltered,yaw,dt) {
      if (sheltered || !birds.length) {flock.visible=false;return;}
      if (seconds>=next) {
        start=seconds;
        next=seconds+41+random()*25;
        anchor.set(player.x-Math.sin(yaw)*9,player.y,player.z-Math.cos(yaw)*9);
        flock.position.copy(anchor);
        for (const {animal} of birds) if (animal.state.mode==='ground') void animal.play('takeoff',{quick:true});
      }
      const elapsed=seconds-start;
      flock.visible=elapsed<15&&Math.hypot(player.x-anchor.x,player.z-anchor.z)<48;
      if (!flock.visible) return;
      for (const {animal,phase,scatter} of birds) {
        const angle=elapsed*.35+phase*.10;
        const radius=12+elapsed*1.45+scatter;
        const x=Math.cos(angle)*radius, z=Math.sin(angle)*radius;
        position.set(x,6.4+scatter*.37+elapsed*.39+Math.sin(angle*2+phase)*.52,z);
        velocity.set(Math.cos(angle)*1.45-Math.sin(angle)*radius*.35,.39,Math.sin(angle)*1.45+Math.cos(angle)*radius*.35);
        animal.follow(position,velocity);
        animal.update(dt);
        animal.object.visible=animal.state.mode!=='ground';
      }
      if(elapsed>2.1 && seconds-lastCall>4.7 && elapsed<11 &&
          call(source.copy(birds[1].animal.position).add(anchor),player,yaw)) lastCall=seconds;
    },
  };
}
