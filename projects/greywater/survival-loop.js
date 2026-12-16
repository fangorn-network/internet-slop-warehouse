export const provisions={
  beans:{name:'Sealed tin of beans',note:'The seam is tight and the lid is flat.',food:43},
  peaches:{name:'Tin of peaches',note:'The seal is intact. The syrup is still clear.',food:28,water:8},
  badTin:{name:'Swollen tin of pork',note:'The lid has bulged outward and the seam is rusted.',food:11,bad:true},
  water:{name:'Sealed drinking water',note:'The cap ring is intact.',water:42},
  ditchWater:{name:'Bottle of cloudy runoff',note:'There is a metallic smell and sediment at the bottom.',water:28,bad:true,rads:12},
  tapWater:{name:'Untested tap water',note:'The line has pressure. The treatment status is unknown.',water:32,bad:true},
  wood:{name:'Dry pallet offcuts',note:'Dry split wood kept above the flood line in the stockroom.'},
  fuel:{name:'Fuel can',note:'There is enough gasoline to refill part of the wagon’s tank.'},
  dogFood:{name:'Tin of dog food',note:'The seal is intact. Enough to coax a hungry dog closer.'},
  radio:{name:'Field radio',note:'A battery-powered VHF radio with a telescoping aerial.'},
  plank:{name:'Pallet plank',note:'An intact hardwood slat from the old loading rack.',weapon:{reach:1.82,damage:1}},
  rod:{name:'Steel bar',note:'A short pry bar kept with the crew’s tools.',weapon:{reach:1.70,damage:2}},
  flareGun:{name:'Flare pistol',note:'A 12-gauge signal pistol in orange plastic. The hinge is stiff.'},
  flare:{name:'Red flare cartridge',note:'A parachute flare. It burns for about thirty seconds.'},
  bat:{name:'Baseball bat',note:'A scuffed ash bat with a taped grip.',weapon:{reach:2.02,damage:2}},
};
export const campClearing={x:8.65,z:19.5};
export const fuelStop={x:8.7,z:-116.2};
export const campSleepHours=7;
export const packLimit=12;
export const floodSurveyPoint=washout=>washout && {x:washout.east+2.7,z:8.8};
const dayHours=24;

export function restoreJourney(saved) {
  const data=saved?.journey;
  const camp=data?.camp;
  const pack=Array.isArray(data?.pack)?data.pack.filter(kind=>Object.hasOwn(provisions,kind)).slice(0,packLimit+1):[];
  const slots=Array.from({length:10},(_,slot)=>pack.includes(data?.slots?.[slot])?data.slots[slot]:null);
  const marks=data?.marks && typeof data.marks==='object'?{...data.marks}:{};
  if (marks.dogAdopted && marks.dogFreed===undefined) Object.assign(marks,{dogFreed:true,dogEscaped:true,dogHeard:true});
  return {
    pack,slots,
    camp:camp && ['x','y','z','until'].every(key=>Number.isFinite(camp[key]))?{...camp}:null,
    marks,
    equipped:pack.includes(data?.equipped)?data.equipped:null,
    radio:{antenna:data?.radio?.antenna===true,frequency:Number.isFinite(data?.radio?.frequency)?Math.min(148,Math.max(144,data.radio.frequency)):145.5},
  };
}

export function stash(journey,kind) {
  if (!Object.hasOwn(provisions,kind) || (kind==='radio'?journey.pack.includes(kind):cargoCount(journey)>=packLimit)) return false;
  journey.pack.push(kind);
  return true;
}
export const cargoCount=journey=>journey.pack.length-Number(journey.pack.includes('radio'));
export function assignSlot(journey,kind,slot) {
  if (!journey.pack.includes(kind) || !Number.isInteger(slot) || slot<0 || slot>=10) return false;
  journey.slots=journey.slots.map(item=>item===kind?null:item);
  journey.slots[slot]=kind;
  return true;
}
export function spend(journey,kind) {
  const index=journey.pack.indexOf(kind);
  if (index<0) return false;
  journey.pack.splice(index,1);
  if (!journey.pack.includes(kind)) {
    journey.slots=journey.slots.map(item=>item===kind?null:item);
    if (journey.equipped===kind) journey.equipped=null;
  }
  return true;
}
export function consume(state,kind) {
  const item=provisions[kind];
  if (!item || !item.food && !item.water) return null;
  if (item.food) state.hunger=Math.min(100,state.hunger+item.food);
  if (item.water) state.thirst=Math.min(100,state.thirst+item.water);
  if (item.bad) {
    state.condition=Math.max(0,state.condition-21);
    state.energy=Math.max(0,state.energy-16);
    state.radiation=Math.min(100,state.radiation+(item.rads??0));
  }
  return item;
}

const time=state=>state.night*dayHours+state.time;
export const fireLit=(journey,state)=>Boolean(journey.camp && journey.camp.until>time(state));
export function buildFire(journey,state,position) {
  if (!spend(journey,'wood')) return false;
  journey.camp={...position,until:time(state)+5};
  journey.marks.fire=true;
  return true;
}
export function restAtCamp(journey,state,{sleep=false}={}) {
  if (!fireLit(journey,state)) return false;
  const start=time(state), hours=sleep?campSleepHours:2;
  const heated=Math.min(hours,journey.camp.until-start);
  const end=start+hours;
  state.night=Math.floor(end/dayHours);
  state.time=end%dayHours;
  state.warmth=Math.max(0,Math.min(100,state.warmth+Math.min(36,heated*15.5)-(hours-heated)*5));
  state.energy=Math.min(100,state.energy+(sleep?58:25));
  state.hunger=Math.max(0,state.hunger-hours*3.5);
  state.thirst=Math.max(0,state.thirst-hours*4);
  state.damp=Math.max(0,(state.damp??0)-heated*27.5);
  journey.marks.rest=true;
  return true;
}

export function objectives(journey,car,parking,route) {
  const m=journey.marks;
  if (!m.cache) return [{...route.market,label:'Search the grocery stockroom',detail:'Open the street door and head past the sales floor. Look above the flood line.'}];
  if (!m.rest) return [{...(journey.camp??campClearing),label:'Make camp and rest',detail:'Use C in the clearing, away from the roof. Rest by the fire to dry your clothes and save.'}];
  if (route.washout && !m.floodSurvey) return [{...route.washout,label:'Survey the washed-out road',detail:'Read the crossing notice from the east bank. The low ground gets the runoff.'}];
  if (!m.fuel) return [{...fuelStop,label:'Check the stranded service truck',detail:'Follow the north road. Someone set a capped fuel can down beside the truck.'}];
  if (!m.refuel) return [{...(car??parking??{x:2,z:-168}),label:'Refuel the wagon',detail:'With a fuel can, press T beside the parked wagon.'}];
  return [];
}
