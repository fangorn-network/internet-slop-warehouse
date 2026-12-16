// Survival meters and clock use game units. The renderer and the streamed
// chunks read this state without owning it.
const clamp=(value,max=100)=>Math.max(0,Math.min(max,value));
const defaults={warmth:77,energy:88,hunger:86,thirst:85,radiation:0,condition:100,damp:18,water:2,food:1,parts:1,time:18.15,night:0};
const limit={water:4,food:4,parts:8,time:24,night:9999};

export function survivalState(saved) {
  const state={};
  for (const [key,value] of Object.entries(defaults)) {
    state[key]=Number.isFinite(saved?.[key])?clamp(saved[key],limit[key]??100):value;
  }
  const claimed=new Set(Array.isArray(saved?.claimed)?saved.claimed.filter(id=>typeof id==='string').slice(0,5000):[]);
  return {state,claimed};
}

export const rainAt=(time,night)=>night%3!==2 && time>=17.95 && time<19.25;

export function updateSurvival(state,dt,{indoors=false,inn=false,fire=false,wet=false,rain=false,covered=false,moving=false,sprinting=false,dose=0,staticField=0}={}) {
  if (!Number.isFinite(dt) || dt<=0) return;
  const clock=state.time+dt/55;
  state.night+=Math.floor(clock/24);
  state.time=clock%24;
  const dark=state.time>=19 || state.time<6;
  const wetRate=inn||fire?-1.25:wet?1.5:rain&&!covered&&!indoors?.23:indoors||covered?-.23:-.08;
  state.damp=clamp((state.damp??0)+dt*wetRate);
  // Night is the cold that kills: deep night (22:00–04:00) bleeds warmth almost twice as fast as dusk.
  const deep=state.time>=22 || state.time<4;
  const dryRate=indoors?.19:-(deep?.27:dark?.17:.076)+(moving?.030:0);
  const rate=inn?.95:fire?1.15:dryRate-state.damp*.0035-(wet?.21:0);
  state.warmth=clamp(state.warmth+dt*rate);
  const energyRate=(inn || fire) ? .16 : -(sprinting ? .32 : moving ? .064 : .019);
  state.energy=clamp(state.energy+dt*(energyRate-staticField*.85));
  state.hunger=clamp(state.hunger-dt*.033);
  state.thirst=clamp(state.thirst-dt*(sprinting?.12:.059));
  state.radiation=clamp(state.radiation+dt*Math.max(0,dose));
  const depletion=[state.warmth,state.hunger,state.thirst].filter(value=>value<3).length;
  state.condition=clamp(state.condition+dt*(depletion || state.radiation>90?-(depletion*.31+.12):inn?.27:.008));
}

export function drink(state) {
  if (state.water<1) return false;
  state.water--;
  state.thirst=clamp(state.thirst+42);
  return true;
}

export function eat(state) {
  if (state.food<1) return false;
  state.food--;
  state.hunger=clamp(state.hunger+48);
  state.energy=clamp(state.energy+11);
  return true;
}

export function sleepAtInn(state) {
  if (state.time>=7.2) state.night++;
  Object.assign(state,{time:7.2,warmth:100,energy:100,condition:100,damp:0,radiation:Math.max(0,state.radiation-42)});
  state.thirst=clamp(state.thirst-9);
  state.hunger=clamp(state.hunger-11);
}

export function takeSupply(survival,id,kind) {
  const {state,claimed}=survival;
  if (claimed.has(id)) return 'empty';
  if (state[kind]>=limit[kind]) return 'full';
  state[kind]++;
  claimed.add(id);
  return 'taken';
}

export const timeLabel = time=>`${String(Math.floor(time)%24).padStart(2,'0')}:${String(Math.floor((time%1)*60)).padStart(2,'0')}`;
