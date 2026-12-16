import { BLOCK, chunkAt, chunkKey } from './infinite-plan.js';

const STEP = .25;
const CAPACITY = 34;
const PUMP_RATE = 2.45;
const demand = {low:.19,high:.19};

export function utilityPlan(land) {
  if (!land.towns.size) return null;
  const [east,west] = [...land.towns.values()];
  const fixtures = [], lines = [], powerEdges = [
    {id:'main',from:'source',to:east.id},
    {id:'tie',from:east.id,to:'far-bus'},
    {id:'west',from:'far-bus',to:west.id},
    {id:'annex',from:east.id,to:'annex-bus'},
  ];
  const {washout} = land;
  const add = (kind,id,x,z,options={}) => {
    fixtures.push({kind,id,x,z,key:chunkKey(chunkAt(x),chunkAt(z)),...options});
  };
  for (const [i,town] of [east,west].entries()) {
    const ox=town.cx*BLOCK, oz=town.cz*BLOCK;
    add('breaker',i?'west':'main',ox+10.0,oz+6.56,{town:town.id,name:i?'West switchboard':'County feeder switchboard'});
    lines.push({kind:'water',id:`${town.id}/supply`,x1:ox+17.8,z1:oz+14.4,x2:ox+17.8,z2:oz-6.65});
    for (const [side,zone] of [[1,'low'],[-1,'high']]) {
      const branch=`${town.id}/${zone}`, z=oz+side*6.65;
      add('valve',branch,ox+13.45,z,{town:town.id,zone,name:`${zone==='low'?'Low':'Upland'} main valve`});
      add('break',branch,ox+16.15,z,{town:town.id,zone,name:'Damaged main coupling'});
      add('tap',branch,ox+21.55,z,{town:town.id,zone,name:`${zone==='low'?'Low':'Upland'} street tap`});
      lines.push({kind:'water',id:branch,x1:ox+9.8,z1:z,x2:ox+22.6,z2:z});
    }
  }
  add('breaker','tie',washout.east+4,4.78,{name:'River feeder disconnect'});
  add('breaker','annex',-8.72,58.62,{name:'Relay Annex branch'});
  lines.push({kind:'power',id:'annex',x1:-8.72,z1:-6.66,x2:-8.72,z2:58.62});
  add('crossover',east.id,washout.east+.82,washout.south-2.65,{town:east.id,deck:true,name:'East cross-feed valve'});
  add('crossover',west.id,washout.west-.82,washout.south-2.65,{town:west.id,deck:true,name:'West cross-feed valve'});
  add('break','river',washout.x,washout.south+.62,{deck:true,name:'Exposed river main'});
  lines.push({kind:'water',id:'river',x1:washout.west,z1:washout.south,x2:washout.east,z2:washout.south});
  for (const [town,end] of [[east,washout.east],[west,washout.west]]) {
    const id=`feed/${town.id}`;
    lines.push({kind:'water',id,x1:town.cx*BLOCK+17.8,z1:6.65,x2:end,z2:6.65});
    lines.push({kind:'water',id,x1:end,z1:6.65,x2:end,z2:washout.south});
  }

  const first=west.cx*BLOCK-24, last=east.cx*BLOCK+24;
  for (let x=first;x<last;x+=16) {
    lines.push({kind:'power',id:x+8<washout.east+4?'tie':'main',x1:x,z1:-6.66,x2:x+16,z2:-6.66});
  }
  const byBlock = new Map();
  for (const fixture of fixtures) {
    if (!byBlock.has(fixture.key)) byBlock.set(fixture.key,[]);
    byBlock.get(fixture.key).push(fixture);
  }
  return {towns:[east,west],fixtures,lines,powerEdges,byBlock,first,last,washout};
}

const cap = (value,max)=>Math.max(0,Math.min(max,value));
const number = (value,fallback,max)=>Number.isFinite(value)?cap(value,max):fallback;
const toggle = (value,fallback)=>typeof value==='boolean'?value:fallback;

export function createUtilities(plan,saved) {
  const towns = plan.towns.map(town=>town.id);
  const values = {
    breakers:Object.fromEntries(plan.powerEdges.map(({id})=>[id,toggle(saved?.breakers?.[id],id!=='annex')])),
    annexFuse:toggle(saved?.annexFuse,false),
    reserve:toggle(saved?.reserve,false),
    tanks:Object.fromEntries(towns.map(id=>[id,number(saved?.tanks?.[id],CAPACITY,CAPACITY)])),
    branches:{},
    crossover:Object.fromEntries(towns.map((id,i)=>[id,toggle(saved?.crossover?.[id],i===0)])),
    river:{broken:toggle(saved?.river?.broken,false),wet:number(saved?.river?.wet,0,1)},
  };
  for (const town of towns) for (const zone of ['low','high']) {
    const id=`${town}/${zone}`, storage=saved?.branches?.[id];
    values.branches[id] = {open:toggle(storage?.open,true),broken:toggle(storage?.broken,false),
      tap:toggle(storage?.tap,false),wet:number(storage?.wet,0,1)};
  }
  let powered = new Set();
  let accumulator = 0;
  function solvePower() {
    powered = new Set(['source']);
    for (const node of powered) for (const edge of plan.powerEdges) {
      if (!values.breakers[edge.id] || edge.id==='annex' && !values.annexFuse) continue;
      if (edge.from===node) powered.add(edge.to);
      if (edge.to===node) powered.add(edge.from);
    }
  }
  solvePower();

  function service(town) {
    const pressure = cap(values.tanks[town]/(CAPACITY*.61),1);
    const levels = {};
    for (const zone of ['low','high']) {
      const branch = values.branches[`${town}/${zone}`];
      const minimum = zone==='high' ? .34 : .04;
      levels[zone] = branch?.open ? cap((pressure-minimum)/(1-minimum),1) : 0;
    }
    return {power:powered.has(town),tank:values.tanks[town]/CAPACITY,...levels};
  }

  function riverFlow() {
    if (!values.river.broken) return 0;
    return towns.reduce((total,town)=>total+(values.crossover[town]?Math.sqrt(cap(values.tanks[town]/12,1)):0),0);
  }
  const reserveFlow=()=>values.reserve&&!values.river.broken&&towns.every(town=>values.crossover[town]);
  function flow(id) {
    if (id==='river') return cap(riverFlow()*.67,1);
    const branch=values.branches[id];
    if (!branch?.open) return 0;
    const [town,zone] = id.split('/');
    const pressure=service(town)[zone];
    return branch.broken ? Math.sqrt(pressure) : branch.tap ? Math.sqrt(pressure)*.16 : 0;
  }
  function tick(dt) {
    const result = Object.fromEntries(towns.map(town=>[town,values.tanks[town]]));
    const [east,west] = towns;
    if (!values.river.broken && values.crossover[east] && values.crossover[west]) {
      const amount = Math.max(-1.15,Math.min(1.15,(result[east]-result[west])*.16))*dt;
      result[east]-=amount;
      result[west]+=amount;
    }
    for (const town of towns) {
      const state = service(town);
      let draw=0;
      for (const zone of ['low','high']) {
        const id=`${town}/${zone}`, branch=values.branches[id], rate=flow(id);
        if (state[zone]>0) draw+=demand[zone];
        if (branch.broken) draw+=rate*2.80;
        if (branch.tap) draw+=state[zone]*.23;
        branch.wet=cap(branch.wet+(rate>.02?rate*.25:-.047)*dt,1);
      }
      if (values.river.broken && values.crossover[town]) draw+=Math.sqrt(cap(values.tanks[town]/12,1))*2.12;
      const supply=state.power?PUMP_RATE:reserveFlow()?1.65:0;
      result[town]+=(supply-draw)*dt;
    }
    values.river.wet=cap(values.river.wet+(riverFlow()>.04?riverFlow()*.18:-.042)*dt,1);
    for (const town of towns) values.tanks[town]=cap(result[town],CAPACITY);
  }

  function advance(dt) {
    if (!Number.isFinite(dt) || dt<=0) return;
    accumulator+=dt;
    while (accumulator+1e-8>=STEP) {
      tick(STEP);
      accumulator-=STEP;
    }
  }

  function use(fixture) {
    const {kind,id,zone,town,name} = fixture;
    if (kind==='breaker') {
      if (id==='annex' && !values.annexFuse) return 'The branch has a blown fuse.';
      values.breakers[id]=!values.breakers[id];
      solvePower();
      return `${name} · ${values.breakers[id]?'closed':'open'}`;
    }
    if (kind==='crossover') {
      values.crossover[id]=!values.crossover[id];
      return `${name} · ${values.crossover[id]?'open':'isolated'}`;
    }
    const branch=values.branches[id];
    if (kind==='valve') {
      branch.open=!branch.open;
      return `${name} · ${branch.open?'open':'isolated'}`;
    }
    if (kind==='tap') {
      branch.tap=!branch.tap;
      if (!branch.tap) return 'Tap closed.';
      const pressure=service(town)[zone];
      return pressure>.45?'Water flows from the tap. Treatment unknown.':pressure>.025?'The tap sputters. Pressure is low.':'The tap is dry.';
    }
    if (kind==='break') {
      const target=id==='river'?values.river:branch;
      const fed=id==='river'?towns.some(town=>values.crossover[town]):branch.open;
      if (target.broken && fed) return id==='river'?'Close both cross-feed valves before patching the main.':'Isolate the branch before patching the coupling.';
      target.broken=!target.broken;
      return target.broken ? 'The coupling gives way.' : 'The damaged line is patched.';
    }
  }

  function prompt(fixture) {
    const {kind,id,name,town,zone}=fixture;
    if (kind==='breaker') return fuseNeeded(fixture)?'Replace branch fuse':`${values.breakers[id]?'Open':'Close'} ${name.toLowerCase()}`;
    if (kind==='valve') return `${values.branches[id].open?'Isolate':'Reopen'} ${zone} branch`;
    if (kind==='crossover') return `${values.crossover[id]?'Close':'Open'} ${name.toLowerCase()}`;
    if (kind==='tap') return values.branches[id].tap?'Close tap':`Open ${zone} tap`;
    const broken=id==='river'?values.river.broken:values.branches[id].broken;
    if (broken) {
      const fed = id==='river' ? towns.some(town=>values.crossover[town]) : values.branches[id].open;
      return fed ? 'Inspect damaged main' : 'Patch isolated main';
    }
    return 'Pull loose coupling';
  }

  function patchable(fixture) {
    if (fixture.kind!=='break') return false;
    if (fixture.id==='river') return values.river.broken && towns.every(town=>!values.crossover[town]);
    const branch=values.branches[fixture.id];
    return Boolean(branch?.broken && !branch.open);
  }
  function fuseNeeded(fixture) {
    return fixture.kind==='breaker' && fixture.id==='annex' && !values.annexFuse;
  }
  function replaceFuse(fixture) {
    if (!fuseNeeded(fixture)) return false;
    values.annexFuse=true;
    values.breakers.annex=false;
    solvePower();
    return true;
  }

  return {plan,service,advance,use,prompt,patchable,fuseNeeded,replaceFuse,flow,wet:id=>id==='river'?values.river.wet:values.branches[id]?.wet??0,
    reserveFlow,
    primeReserve() {
      if (values.river.broken || !towns.every(town=>values.crossover[town])) return false;
      values.reserve=true;
      for (const town of towns) values.tanks[town]=Math.max(values.tanks[town],CAPACITY*.36);
      return true;
    },
    crossFeedOpen:town=>Boolean(values.crossover[town]),
    snapshot:()=>JSON.parse(JSON.stringify(values)),
    tapFlow(fixture) {
      return values.branches[fixture.id].tap ? service(fixture.town)[fixture.zone]*.21 : 0;
    },
    fillBottle(fixture) {
      if (fixture.kind!=='tap' || !values.branches[fixture.id].tap || service(fixture.town)[fixture.zone]<.38) return false;
      values.tanks[fixture.town]=cap(values.tanks[fixture.town]-.40,CAPACITY);
      return true;
    },
    fillReserveBottle() {
      if (!reserveFlow() && (!powered.has('annex-bus')||values.river.broken||!towns.every(town=>values.crossover[town]))) return false;
      const source=towns.reduce((best,town)=>values.tanks[town]>values.tanks[best]?town:best);
      if (values.tanks[source]<1) return false;
      values.tanks[source]-=.4;
      return true;
    },
    isBroken:id=>id==='river'?values.river.broken:values.branches[id]?.broken??false,
    live:id=>powered.has(id),
    lineStatus(line) {
      if (line.kind==='power') return powered.has(line.id==='annex'?'annex-bus':line.id==='main'?towns[0]:'far-bus')?'live':'off';
      if (line.id==='river') return values.river.broken?'leak':towns.every(town=>values.crossover[town])?'live':'off';
      const [town,zone] = line.id.split('/');
      if (town==='feed') return values.crossover[zone]?'live':'off';
      const branch=values.branches[line.id];
      if (!branch) return service(town).tank>.035?'live':'off';
      if (branch.broken) return branch.open?'leak':'off';
      return service(town)[zone]>.025?'live':'off';
    },
    isOn(fixture) {
      if (fixture.kind==='breaker') return values.breakers[fixture.id];
      if (fixture.kind==='crossover') return values.crossover[fixture.id];
      if (fixture.kind==='valve') return values.branches[fixture.id].open;
      return false;
    },
  };
}
