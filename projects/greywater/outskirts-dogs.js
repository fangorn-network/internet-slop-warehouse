import * as T from 'three';
import { loadAnimal } from './procedural-wildlife.js';
import { kennelDog,kennelLot } from './outskirts-kennel.js';

export const dogTrigger={x:1.7,z:33};
export const dogYard={x:-25.5,z:72};
const escapeRoute=[{x:kennelDog.x,z:kennelLot.z-.40},{x:kennelLot.x,z:kennelLot.z-1.17},
  {x:kennelLot.x,z:kennelLot.front-.58},{x:kennelLot.x+1.75,z:kennelLot.front-1.08}];
const denSites=[{x:-26.0,z:67.8},{x:-10.5,z:70.0}];
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const actions={Eating:'eat',Attack:'attack',Idle_HitReact_Left:'hit',Idle_2_HeadLow:'sniff'};

function hasRoom(position,x,z,surface,clear) {
  const y=surface(x,z), rise=y-position.y;
  if (!Number.isFinite(y) || rise>.26 || rise<-.36 || !clear(x,z)) return false;
  const radius=.16;
  return clear(x-radius,z) && clear(x+radius,z) && clear(x,z-radius) && clear(x,z+radius);
}

async function actor(type,origin,surface,heading=0) {
  const position={...origin,y:surface(origin.x,origin.z)??0};
  const animal=await loadAnimal(type,{position,heading,quality:'low',ground:(x,z)=>surface(x,z)??position.y});
  const root=animal.object;
  root.visible=false;
  const previous=new T.Vector3(position.x,position.y,position.z), velocity=new T.Vector3();
  let playing, nextSniff=0, hasCloseFur=false;
  animal.setCoverings(false);
  animal.setLod(1);
  const body={
    root,position,heading,hp:3,nextAttack:0,nextCall:0,stunnedUntil:0,
    animate(dt,pose,viewerDistance) {
      const close=hasCloseFur?viewerDistance<7:viewerDistance<5.5;
      if (close!==hasCloseFur) {
        hasCloseFur=close;
        animal.setCoverings(close);
        animal.setLod(close?0:1);
      }
      const action=actions[pose];
      if (action!==playing) {
        if (playing==='eat' || playing==='sniff') animal.stopAction(playing);
        if (action && action!=='sniff') void animal.play(action);
        playing=action;
      }
      if (action==='sniff' && animal.time>=nextSniff) {
        void animal.play('sniff');
        nextSniff=animal.time+6.1;
      }
      const dx=position.x-previous.x, dz=position.z-previous.z;
      if (Math.hypot(dx,dz)>2) {
        animal.motion.reset(position,body.heading);
        previous.set(position.x,position.y,position.z);
      }
      velocity.set((position.x-previous.x)/dt,0,(position.z-previous.z)/dt);
      animal.follow(position,velocity,{heading:body.heading});
      animal.update(dt);
      previous.set(position.x,position.y,position.z);
    },
  };
  return body;
}

export function createDogEncounter(scene,journey,{surface,clear,say,bark,save}) {
  const marks=journey.marks;
  let guide, enemies=[], nextTrailCall=0, trailCalls=0, feedingUntil=0;
  let escape=marks.dogEscaped?escapeRoute.length:0;
  let loading;
  function prepare() {
    loading??=Promise.all([
      actor('kennel',marks.dogEscaped?escapeRoute.at(-1):kennelDog,surface,Math.PI),
      actor('greyWolf',denSites[0],surface),
      actor('blackWolf',denSites[1],surface),
    ]).then(([dog,...wolves])=>{
      guide=dog;
      enemies=wolves;
      scene.add(guide.root,...enemies.map(enemy=>enemy.root));
    }).catch(error=>{loading=undefined;console.warn('Trail animals could not load.',error);});
    return loading;
  }
  function step(animal,target,speed,dt,collision=true) {
    const p=animal.position, dx=target.x-p.x,dz=target.z-p.z;
    const distance=Math.hypot(dx,dz);
    if (distance<.08) return false;
    const amount=Math.min(speed*dt,distance);
    const x=p.x+dx*amount/distance, z=p.z+dz*amount/distance;
    if (collision&&!hasRoom(p,x,z,surface,clear)) return false;
    p.x=x;p.z=z;p.y=surface(x,z)??p.y;
    animal.heading=Math.atan2(dx,dz);
    return true;
  }
  function place(animal,dt,animation,player) {
    const {x,z}=animal.position, ground=surface(x,z);
    if (!Number.isFinite(ground)) {animal.root.visible=false;return;}
    animal.position.y=ground;
    animal.root.visible=true;
    animal.animate(dt,animation,gap(player,animal.position));
  }
  function update(player,dt,seconds,sheltered,car,state) {
    if (!marks.dogHeard && !car && (gap(player,dogTrigger)<10.5 || gap(player,kennelDog)<20)) {
      marks.dogHeard=true;
      say('A dog barks somewhere down the south road.');
      save();
    }
    if (!marks.dogHeard) return;
    if (!guide) {void prepare();return;}
    const p=guide.position;
    let moving=false;
    if (marks.dogAdopted) {
      if (car||sheltered) guide.root.visible=false;
      else {
        if (seconds<feedingUntil) place(guide,dt,'Eating',player);
        else {
          if (gap(p,player)>45) Object.assign(p,{x:player.x-1.4,z:player.z+1.5});
          if (gap(p,player)>2.15) moving=step(guide,player,3.8,dt);
          place(guide,dt,moving?'Walk':'Idle',player);
        }
      }
    } else if (gap(p,player)<72) {
      if (seconds>=nextTrailCall && !car) {
        const near=gap(p,player)<9;
        if (bark(p,player,near?'whine':'trail',!marks.dogFreed&&!sheltered)) {
          nextTrailCall=seconds+(near?4:5)+(trailCalls++%3)*1.4;
        }
      }
      if (marks.dogFreed && escape<escapeRoute.length) {
        moving=step(guide,escapeRoute[escape],1.8,dt,false);
        if (gap(p,escapeRoute[escape])<.10 && ++escape===escapeRoute.length) {
          marks.dogEscaped=true;
          save();
        }
      }
      place(guide,dt,moving?'Walk':marks.dogFreed?'Idle':'Idle_2_HeadLow',player);
    } else guide.root.visible=false;

    for (const [i,hound] of enemies.entries()) {
      const distance=gap(hound.position,player);
      if (distance>26) {hound.root.visible=false;continue;}
      if (marks[`hound${i}`]) {
        // A defeated encounter stays resolved after streaming or a reload.
        hound.root.visible=false;
        continue;
      }
      if (!marks.dogFreed || !marks.dogEscaped) {hound.root.visible=false;continue;}
      if (sheltered||car) {place(hound,dt,'Idle',player);continue;}
      const stunned=seconds<hound.stunnedUntil;
      let animation=stunned?'Idle_HitReact_Left':seconds<hound.nextAttack-.54?'Attack':'Idle';
      if (!stunned && animation!=='Attack') {
        if (distance>=1.25 && distance<16 && seconds>=hound.nextCall &&
            bark(hound.position,player,distance>=10?'warning':'charge')) {
          hound.nextCall=seconds+6.4+i*1.7;
        }
        if (distance<1.25 && Math.abs(hound.position.y-player.y)<1 && seconds>=hound.nextAttack) {
          hound.nextAttack=seconds+1.12;
          state.condition=Math.max(0,state.condition-11);
          bark(hound.position,player,'snap');
          say('A wolf snaps at your leg.');
          animation='Attack';
        } else if (distance<10 && distance>1.02 && step(hound,player,3.65,dt)) animation='Gallop';
        else if (gap(hound.position,denSites[i])>.4 && distance>=10 && step(hound,denSites[i],1.2,dt)) animation='Walk';
      }
      place(hound,dt,animation,player);
    }
  }
  const aim=new T.Vector3(), toward=new T.Vector3();
  function strike(player,yaw,pitch,weapon,seconds) {
    const horizontal=Math.cos(pitch);
    aim.set(-Math.sin(yaw)*horizontal,Math.sin(pitch),-Math.cos(yaw)*horizontal);
    for (const [i,hound] of enemies.entries()) {
      if (!hound.root.visible || marks[`hound${i}`]) continue;
      const p=hound.position;
      toward.set(p.x-player.x,p.y-player.y-1.11,p.z-player.z);
      const reach=Math.hypot(toward.x,toward.z);
      if (reach>weapon.reach || toward.normalize().dot(aim)<.68) continue;
      hound.hp-=weapon.damage;
      hound.stunnedUntil=seconds+.72;
      if (hound.hp<=0) {
        marks[`hound${i}`]=true;
        hound.root.visible=false;
        save();
      }
      return p;
    }
    return false;
  }
  return {
    update, strike, prepare,
    nearby(player) {
      return marks.dogEscaped && !marks.dogAdopted && guide?.root.visible && gap(guide.position,player)<2 &&
        Math.abs(guide.position.y-player.y)<1;
    },
    feed(player) {
      if (!this.nearby(player)) return false;
      marks.dogAdopted=true;
      feedingUntil=performance.now()/1000+2.2;
      bark(guide.position,player,'whine');
      return true;
    },
    get guide(){return guide;},
    get enemies(){return enemies;},
  };
}

export function createWildDogs(scene,origins,marks,{surface,clear,bark,say,save,flare}) {
  let pack=[],loading,food,foodUntil=0;
  function prepare() {
    loading??=Promise.all(origins.map(async(origin,i)=>{
      const dog=await actor(i?'shepherd':'ditch',origin,surface);
      dog.root.name=i?'Wild dog · Shepherd':'Wild dog · Retriever';
      return Object.assign(dog,{origin,wariness:0,retreatUntil:0});
    })).then(animals=>{
      pack=animals;
      scene.add(...pack.map(dog=>dog.root));
    }).catch(error=>{
      loading=undefined;
      console.warn('Wild dogs could not load.',error);
    });
    return loading;
  }
  function step(dog,target,speed,dt) {
    const p=dog.position, d=gap(p,target);
    if (d<.12) return false;
    const heading=Math.atan2(target.x-p.x,target.z-p.z);
    const amount=Math.min(d,dt*speed);
    for (const angle of [heading,heading+.75,heading-.75]) {
      const x=p.x+Math.sin(angle)*amount,z=p.z+Math.cos(angle)*amount;
      if (!hasRoom(p,x,z,surface,clear)) continue;
      Object.assign(p,{x,y:surface(x,z),z});
      dog.heading=angle;
      return true;
    }
    return false;
  }
  function update(player,dt,seconds,{sheltered=false,car=false,run=false,state}={}) {
    const inTerritory=origins.some(origin=>gap(origin,player)<52);
    if (!inTerritory) {
      for (const dog of pack) {
        dog.root.visible=false;
        Object.assign(dog.position,dog.origin);
        dog.wariness=0;
      }
      return;
    }
    if (!pack.length) {void prepare();return;}
    for (const [i,dog] of pack.entries()) {
      const p=dog.position, d=gap(p,player), y=surface(p.x,p.z);
      if (!Number.isFinite(y) || d>45 || marks[`siltbankWildDog${i}`]) {
        dog.root.visible=false;
        continue;
      }
      p.y=y;
      const fire=flare();
      const scared=fire && Math.hypot(fire.x-p.x,fire.y-p.y,fire.z-p.z)<22;
      if (scared) dog.retreatUntil=Math.max(dog.retreatUntil,seconds+6);
      const bait=food && seconds<foodUntil;
      const canSee=!sheltered && !car && Math.abs(y-player.y)<1.8;
      let pose='Idle';
      if (scared || seconds<dog.retreatUntil || bait) {
        dog.wariness=0;
        if (bait && !scared) pose=gap(p,food)<.84?'Eating':step(dog,food,2.6,dt)?'Gallop':'Idle';
        else {
          const threat=scared?fire:player;
          const away={x:p.x+(p.x-threat.x)*2,z:p.z+(p.z-threat.z)*2};
          pose=step(dog,gap(dog.origin,p)>20?dog.origin:away,3.15,dt)?'Gallop':'Idle';
        }
      } else {
        const radius=run?17:7.8, leash=gap(dog.origin,p);
        dog.wariness=T.MathUtils.clamp(dog.wariness+dt*(canSee&&d<radius?run?1.45:.92:-1.6),0,3);
        if (d<2.0 && canSee) dog.wariness=Math.max(dog.wariness,1.5);
        if (dog.wariness>.85 && seconds>=dog.nextCall) {
          bark(p,player,dog.wariness>1.6?'charge':'warning');
          dog.nextCall=seconds+3.4+i*.7;
        }
        if (canSee && dog.wariness>=1.35 && leash<20) {
          if (d<1.22) {
            if(seconds>=dog.nextAttack) {
              dog.nextAttack=seconds+1.6;
              state.condition=Math.max(0,state.condition-8);
              bark(p,player,'snap');
              say('A wild dog bites. Back away from the ditch.');
            }
            pose=seconds<dog.nextAttack-.82?'Attack':'Idle';
          } else if(step(dog,player,3.3,dt)) pose='Gallop';
        } else if (dog.wariness<.55 || leash>=20) {
          const angle=seconds*.17+i*2;
          const patrol={x:dog.origin.x+Math.cos(angle)*2.5,z:dog.origin.z+Math.sin(angle)*2.0};
          if (step(dog,patrol,1.05,dt)) pose='Walk';
        }
      }
      dog.root.visible=true;
      p.y=surface(p.x,p.z)??y;
      dog.animate(dt,pose,d);
    }
  }
  const aim=new T.Vector3(), target=new T.Vector3();
  return {
    prepare,update,
    get pack(){return pack;},
    lure(spot,seconds) {
      food=spot;
      foodUntil=seconds+24;
    },
    strike(player,yaw,pitch,weapon,seconds) {
      aim.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
      for (const [i,dog] of pack.entries()) {
        if (!dog.root.visible || gap(player,dog.position)>weapon.reach) continue;
        const p=dog.position;
        target.set(p.x-player.x,p.y+.44-player.y-1.42,p.z-player.z).normalize();
        if (target.dot(aim)<.57) continue;
        dog.hp-=weapon.damage;
        dog.retreatUntil=seconds+4;
        if (dog.hp<=0) {
          marks[`siltbankWildDog${i}`]=true;
          dog.root.visible=false;
          save();
        }
        return p;
      }
      return false;
    },
  };
}

// Local dogs keep their own small territories and make room for people.
export function createAmbientDogs(scene,sites,{surface,clear,bark}) {
  const entries=sites.map((site,i)=>({site,i,target:null,rest:0,lastBark:0,body:null,loading:null}));
  function prepare(entry) {
    if (!entry.loading) entry.loading=actor(entry.site.kind,entry.site,surface,entry.i*2.17)
      .then(body=>{
        entry.body=body;
        body.root.name='Free-roaming dog '+(entry.i+1);
        scene.add(body.root);
        return body;
      }).catch(error=>{
        entry.loading=null;
        console.warn('A Siltbank dog could not load.',error);
      });
    return entry.loading;
  }
  return {
    prepare:()=>Promise.all(entries.map(prepare)),
    update(player,dt,time) {
      for (const entry of entries) {
        const {site,i,body}=entry;
        if (!body) {if (gap(player,site)<42) void prepare(entry);continue;}
        const p=body.position, distance=gap(player,p);
        body.root.visible=distance<52;
        if (!body.root.visible || dt<=0) continue;
        if (!entry.target || time>=entry.rest && gap(entry.target,p)<.20) {
          const angle=time*.79+i*2.4, range=1.6+Math.sin(time*.48+i)**2*3.2;
          entry.target={x:site.x+Math.cos(angle)*range,z:site.z+Math.sin(angle)*range};
          entry.rest=time+2.4+i*.8;
        }
        let target=entry.target;
        if (distance<2.4 && Math.abs(player.y-p.y)<1.3) {
          target={x:p.x+(p.x-player.x)*2,z:p.z+(p.z-player.z)*2};
          if (time-entry.lastBark>19 && bark?.(p,player,'trail')) entry.lastBark=time;
        }
        const dx=target.x-p.x,dz=target.z-p.z,length=Math.hypot(dx,dz);
        let moved=false;
        if (length>.16) {
          const amount=Math.min(length,dt*(distance<2.4?1.45:.78)),x=p.x+dx*amount/length,z=p.z+dz*amount/length;
          if (hasRoom(p,x,z,surface,clear)) {
            Object.assign(p,{x,z,y:surface(x,z)});
            body.heading=Math.atan2(dx,dz);
            moved=true;
          } else {
            entry.target=null;
          }
        }
        body.animate(dt,moved?'Walk':'Idle_2_HeadLow',distance);
      }
    },
  };
}
