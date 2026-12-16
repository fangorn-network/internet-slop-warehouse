import assert from 'node:assert/strict';
import { BLOCK, planDistrict } from './infinite-plan.js';
import { createLandscape, DIRECTIONS, onRoad, terrainGrid, WATERLINE } from './outskirts-land.js';
import { failedRoad, hasDetour } from './outskirts-roads.js';
import { generate, erode } from '../../parts/strata-cliff.js';
import { referenceInterior } from './reference-interior-plan.js';
import { duplexPlan, duplexUnits } from './duplex-plan.js';
import { ordinaryInterior } from './ordinary-interiors.js';

const seeds = [1907,1,24,52,99,184,348,783,1951,4097];
for (const seed of seeds) {
  const land = createLandscape(seed);
  const features = new Set();
  for (let z=-5;z<=5;z++) for (let x=-5;x<=5;x++) {
    const district = land.describe(x,z);
    if (!district.urban) features.add(district.type);
    for (const [i,[dx,dz]] of DIRECTIONS.entries()) {
      const neighbor = land.describe(x+dx,z+dz);
      assert.equal(Boolean(district.mask&(1<<i)),Boolean(neighbor.mask&(1<<((i+2)%4))));
      for (const t of [-32,-20,-7,0,6,22,32]) {
        const px = x*BLOCK+dx*32+dz*t, pz = z*BLOCK+dz*32+dx*t;
        assert(Math.abs(land.height(district,px,pz)-land.height(neighbor,px,pz))<.0001,
          `Terrain seam at seed ${seed}, ${px}, ${pz}`);
        assert.equal(land.grade(district,px,pz),land.grade(neighbor,px,pz));
      }
    }
  }
  for (const type of ['hills','ridge','river','lake']) assert(features.has(type),`${type} missing for seed ${seed}`);
  const far = land.describe(2079,-4601);
  const grid = terrainGrid(far,land);
  assert(Number.isFinite(grid.at(far.ox,far.oz)));
  assert.deepEqual(far,createLandscape(seed).describe(2079,-4601));
  assert.deepEqual(land.describe(0,0),createLandscape(seed).describe(0,0));
}
const first = createLandscape(seeds[0]), second = createLandscape(seeds[1]);
assert.notEqual(first.terrain(212,18).y,second.terrain(212,18).y);
for(let z=-600;z<=600;z+=4) for(let x=-600;x<=600;x+=4) {
  const here=first.terrain(x,z);
  if (here.water) continue;
  for (const next of [first.terrain(x+4,z),first.terrain(x,z+4)]) {
    if (!next.water) assert(Math.abs(next.y-here.y)/4<.67,`Abrupt dry terrain at ${x}, ${z}`);
  }
}
const bridge = first.describe(4,0), bed = terrainGrid(bridge,first);
assert(onRoad(bridge.mask,-22,0) && bed.at(234,0)<WATERLINE && first.grade(bridge,234,0)>0);
for (let seed=0;seed<100;seed++) {
  const land = createLandscape(seed), damage = land.washout;
  assert(failedRoad(damage,damage.x,0));
  assert(!failedRoad(damage,damage.x,damage.south) && hasDetour(damage,damage.x,damage.south));
  assert(hasDetour(damage,damage.west,0) && hasDetour(damage,damage.east,0));
  assert.equal(land.terrain(damage.x,0).water,'river');
  const towns=[...land.towns.values()];
  assert.equal(towns.length,2);
  const far = towns[1];
  assert(far.cx*BLOCK+BLOCK/2<damage.west);
  for (const town of towns) {
    const desc=land.describe(town.cx,town.cz);
    const plan=planDistrict(seed,town.cx,town.cz,'echo',0,undefined,[0,0,0],undefined,town);
    assert(desc.urban && (desc.mask&10)===10);
    assert.equal(plan.lots.filter(lot=>lot.civic==='waterTower').length,1);
    if (town===far) assert(plan.lots.length>=8 && plan.lots.length<=12);
    for (const lot of plan.lots) for (const other of plan.lots) {
      if (other===lot) continue;
      assert(Math.abs(lot.x-other.x)>=(lot.width+other.width)/2 ||
        Math.abs(lot.z-other.z)>=(lot.depth+other.depth)/2);
    }
    for (const lot of plan.lots.filter(lot=>['duplex','market'].includes(lot.civic))) {
      const interiors=lot.civic==='duplex'
        ? duplexUnits(lot).flatMap(unit=>{
          const plan=duplexPlan(unit);
          assert.deepEqual(plan,duplexPlan({...unit}));
          assert(Math.abs(plan.entryX)>1.9 && plan.stair.width<1.2);
          return plan.levels;
        })
        : [referenceInterior(lot)];
      for (const interior of interiors) {
        for (const room of interior.rooms) {
          const [left,front,right,back]=room.bounds;
          for (const fixture of room.fixtures) {
            assert(fixture.x-fixture.width/2>=left && fixture.x+fixture.width/2<=right &&
              fixture.z-fixture.depth/2>=front && fixture.z+fixture.depth/2<=back,
              `${room.id} ${fixture.kind} exceeds its room at seed ${seed}`);
          }
          for (const socket of room.sockets) {
            const adjoining=interior.rooms.find(other=>other.id===socket.to);
            if (adjoining) assert(adjoining.sockets.some(other=>
              other.to===room.id && other.x===socket.x && other.z===socket.z && other.width===socket.width));
          }
        }
      }
    }
  }
  for (const direction of [-1,1]) {
    for (let x=0;x<200;x++) {
      const at=x*direction, block = land.describe(Math.floor((at+32)/64),0);
      assert(Math.abs(land.grade(block,at,0)-land.grade(block,at+direction*.7,0))<.085);
    }
  }
}
const cut = generate({seed:first.cutting.seed,width:23,height:5.7,cell:.27});
erode(cut,130);
assert(cut.blocks.some(block=>block.recess>.1),'The cut did not erode');
console.log('Terrain generation, feature mix, seed repeatability, bridge decks and all four seam directions passed.');
const programs=new Set();
for (let seed=0;seed<100;seed++) {
  const district=planDistrict(seed,3,1,'hurry',0,2,[0,0,0],undefined,undefined,true);
  for (const lot of district.lots.filter(lot=>!lot.colonia && !lot.tower && !lot.landmark && lot.floors===1)) {
    const plan=ordinaryInterior(lot);
    programs.add(lot.kind);
    for (const room of plan.rooms) {
      const [left,front,right,back]=room.bounds;
      for (const [i,fixture] of room.fixtures.entries()) {
        assert(fixture.x-fixture.width/2>=left && fixture.x+fixture.width/2<=right &&
          fixture.z-fixture.depth/2>=front && fixture.z+fixture.depth/2<=back,`${lot.kind}/${room.id}/${fixture.kind} leaves its room`);
        for (const other of room.fixtures.slice(i+1)) {
          assert(Math.abs(fixture.x-other.x)>=(fixture.width+other.width)/2-.035 ||
            Math.abs(fixture.z-other.z)>=(fixture.depth+other.depth)/2-.035,
            `${lot.kind}/${room.id} overlaps ${fixture.kind} and ${other.kind}`);
        }
      }
    }
  }
}
for (const program of ['cottage','clinic','market','diner','hardware','garage','utility']) assert(programs.has(program));

if (!process.argv.includes('--browser')) process.exit(0);
const fallback = new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs',import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? fallback.href);
const browser = await chromium.launch({executablePath:process.env.CHROME ?? '/usr/bin/google-chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base = process.env.GREYWATER_URL ?? 'http://127.0.0.1:8094/projects/greywater/infinite.html';
try {
  const page = await browser.newPage({viewport:{width:1050,height:690}});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if (message.type()==='error') errors.push(message.text());});
  await page.goto(`${base}?check&seed=1907&world=procedural`);
  await page.waitForFunction(()=>window.greywaterOutskirts,undefined,{timeout:90000});
  await page.evaluate(()=>window.greywaterOutskirts.prefetch());
  await page.evaluate(()=>{
    const app = window.greywaterOutskirts;
    const good = (condition,description)=>{if(!condition) throw Error(description);};
    function walk(x,z,label) {
      const {player} = app;
      const dx=x-player.x, dz=z-player.z;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/2.5));
      for (let i=0;i<steps;i++) {
        app.move(dx/steps,dz/steps);
        app.sync();
        good(app.active.size<=9,'More than nine interactive blocks loaded');
      }
      good(Math.hypot(x-player.x,z-player.z)<.10,`${label}: wanted ${x}, ${z}; got ${player.x}, ${player.z}, y=${player.y}`);
    }
    function place(cx,cz,x,z,ground=undefined) {
      const data = app.land.describe(cx,cz);
      Object.assign(app.player,{x,z,y:ground??app.land.height(data,x,z)});
      app.sync();
      return app.active.get(`${cx},${cz}`);
    }
    window.landCheck = {good,walk,place};
    walk(-11,0,'Starting curb');
    walk(31,0,'Starting street');
    const low=app.player.y;
    walk(123,0,'Raised town road');
    good(app.player.y>low+2.7,'Street stayed flat');
    walk(234,0,'Channel bridge');
    good(app.player.y>4 && app.active.get('4,0').grid.at(234,0)<-3.2,'Bridge failed to carry the player over the river');
    app.controls.setLook(0,-.42);
  });
  if (process.env.GREYWATER_TERRAIN_SHOT) await page.screenshot({path:`${process.env.GREYWATER_TERRAIN_SHOT}/river.png`});
  await page.evaluate(()=>{
    const app = window.greywaterOutskirts;
    const {good,walk,place} = window.landCheck;
    walk(312,0,'Far bank and next street seam');
    const town = place(1,0,64,0);
    const raised = town.buildings.find(entry=>entry.building.stairs?.length);
    good(raised && raised.base>1,'Missing a raised building with stairs');
    const world = p=>({x:raised.lot.x+p.x*raised.lot.side,z:raised.lot.z+p.z*raised.lot.side,y:p.y+raised.base});
    const entranceX=raised.building.entryX??0;
    const front = world({x:entranceX,z:-raised.lot.depth/2-.75,y:0});
    place(1,0,front.x,front.z,front.y);
    app.interact();
    good(raised.building.doorOpen,'Raised front door did not open');
    const flight = raised.building.stairs[0];
    for (const p of [{x:entranceX,z:flight[0].z,y:0},...flight]) {
      const target=world(p);
      walk(target.x,target.z,'Raised stair route');
      good(Math.abs(app.player.y-target.y)<.024,'Raised stairs gave the wrong foot height');
    }

    const lake = place(1,2,64,128);
    good(lake.data.terrain.type==='lake','Expected a lake block');
    let shore, toward;
    for (let z=100;z<=156&&!shore;z++) for (let x=36;x<=91&&!shore;x++) {
      const y=lake.grid.at(x,z);
      if (y<-3.12 || y>-2.60 || Math.abs(x-64)<8 || Math.abs(z-128)<6) continue;
      for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const endX=x+dx*13, endZ=z+dz*13;
        if (endX<34 || endX>94 || endZ<98 || endZ>158) continue;
        if (lake.grid.at(endX,endZ)>-4.49) continue;
        shore={x,z,y}; toward={dx,dz}; break;
      }
    }
    good(shore,'Could not find a shallow-to-deep water route');
    place(1,2,shore.x,shore.z,shore.y);
    app.move(toward.dx*13,toward.dz*13);
    good(app.player.y<-3.28 && app.player.y>=-4.141,
      `Wading did not stop at the deep-water line from ${JSON.stringify(shore)}, got y=${app.player.y}`);
    const distance=Math.hypot(app.player.x-shore.x,app.player.z-shore.z);
    good(distance>.15 && distance<12.9,'Player did not physically wade and stop at depth');
    walk(shore.x,shore.z,'Climb back onto the lake shore');
    const mark=lake.marker;
    good(mark,'Missing field survey at the lake');
    place(1,2,mark.x+.80,mark.z,mark.y);
    good(app.nearby()?.survey,'Field survey could not be read');
    app.interact();
    good(app.history.get('1,2').settings.observed,'Survey observation was not recorded');
    document.querySelector('#map-toggle').click();
    good(document.querySelector('#survey-count').textContent.includes('explored'),'Terrain map did not open');
    document.querySelector('#map-toggle').click();
    app.controls.setLook(Math.atan2(mark.x-35,mark.z-174),-.11);
  });
  if (process.env.GREYWATER_TERRAIN_SHOT) await page.screenshot({path:`${process.env.GREYWATER_TERRAIN_SHOT}/lake.png`});
  await page.evaluate(()=>{
    const app = window.greywaterOutskirts;
    const {good,place,walk} = window.landCheck;
    const ridge = place(-2,-2,-128,-128);
    good(!app.active.has('1,2'),'Lake should have unloaded before the return visit');
    let position;
    for (let z=-152;z<=-104&&!position;z+=2) for (let x=-152;x<=-104&&!position;x+=2) {
      const y=ridge.grid.at(x,z);
      if (Math.abs(x+128)<10 || Math.abs(z+128)<9 || y<10) continue;
      for (const [dx,dz] of [[4,0],[-4,0],[0,4],[0,-4]]) {
        const endX=x+dx,endZ=z+dz;
        const clear = ridge.obstacles.every(obstacle=>{
          const nearX = Math.min(Math.max(x,endX),Math.max(Math.min(x,endX),obstacle.x));
          const nearZ = Math.min(Math.max(z,endZ),Math.max(Math.min(z,endZ),obstacle.z));
          return Math.hypot(nearX-obstacle.x,nearZ-obstacle.z)>(obstacle.radius??1)+.2;
        });
        if (clear && ridge.grid.at(endX,endZ)-y>.86) { position={x,y,z,endX,endZ}; break; }
      }
    }
    good(position,'No walkable rising stretch found on the ridge');
    place(-2,-2,position.x,position.z,position.y);
    walk(position.endX,position.endZ,'Off-road hillside climb');
    good(app.player.y>position.y+.84,'The hillside did not raise the player');
    place(1,2,64,128);
    good(app.active.get('1,2').settings.observed,'Survey state was lost during streaming');
  });
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, {good,place,walk}=window.landCheck;
    const crossing=app.land.washout;
    place(0,0,0,0,app.land.throughGrade(0));
    walk(crossing.east,0,'Walk from Greywater to the washout');
    app.controls.setLook(Math.PI/2,-.10);
  });
  if (process.env.GREYWATER_TERRAIN_SHOT) await page.screenshot({path:`${process.env.GREYWATER_TERRAIN_SHOT}/washout.png`});
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, {good,walk}=window.landCheck;
    const crossing=app.land.washout;
    app.move(crossing.left-crossing.east-3,0);
    app.sync();
    good(app.player.x>crossing.right,'A walkable road surface still crosses the washout');
    walk(crossing.east,0,'Return to the footbridge turnoff');
    walk(crossing.east,crossing.south,'Near-bank footbridge approach');
    walk(crossing.west,crossing.south,'Footbridge across the washout');
    walk(crossing.west,0,'Far-bank road rejoin');
    walk(crossing.west-7,0,'Continue on the intact road');
    good(app.player.y>app.active.get(''+Math.floor((app.player.x+32)/64)+',0').grid.at(app.player.x,0)-.15,
      'Footbridge rejoin lost the graded road surface');
    const far=[...app.land.towns.values()][1];
    walk(far.cx*64,far.cz*64,'Walk from the footbridge to the far town');
  });
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, {good,place}=window.landCheck;
    const cut=app.land.cutting;
    const site=place(cut.cx,cut.cz,cut.x,0,app.land.throughGrade(cut.x));
    const face=site.root.getObjectByName('Eroded shale road cut');
    good(face?.children[0].geometry.attributes.position.count>1000,'Eroded rock face was missing from the streamed cut');
    app.controls.setLook(0,0);
  });
  if (process.env.GREYWATER_TERRAIN_SHOT) await page.screenshot({path:`${process.env.GREYWATER_TERRAIN_SHOT}/shale-cut.png`});
  await page.evaluate(async ()=>{
    const {Raycaster,Vector3} = await import('/node_modules/three/build/three.module.js');
    const app=window.greywaterOutskirts, {good,place,walk}=window.landCheck;
    let inspected=0;
    const checkCars=()=>{
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,30);
      for (const state of app.active.values()) state.root.traverse(node=>{
        const contacts=node.userData.tires;
        if (!contacts) return;
        inspected++;
        for (const [x,y,z] of contacts) {
          ray.ray.origin.set(x,state.base+12,z);
          const hit=ray.intersectObjects(state.paved,false)[0];
          const gap=y+state.base-(hit?.point.y??Infinity);
          good(gap>=.002 && gap<.12,`Parked tire clearance: ${gap}`);
        }
      });
    };
    const towns=[...app.land.towns.values()],[home,far]=towns;
    function visit(town) {
      const x=town.cx*64,z=town.cz*64;
      return place(town.cx,town.cz,x,z,app.land.grade(app.land.describe(town.cx,town.cz),x,z));
    }
    function useTower(state) {
      const entry=state.buildings.find(entry=>entry.tower);
      good(entry,'Town has no water tower');
      const {x,y,z}=entry.tower;
      place(state.data.cx,state.data.cz,x,z,y);
      app.interact();
      return entry.tower;
    }
    const first=visit(home);
    good(first.buildings.some(entry=>entry.lot.civic==='market') && first.buildings.some(entry=>entry.lot.civic==='park'),
      'Greywater is missing its grocery or park');
    checkCars();
    document.querySelector('#map-toggle').click();
    const track=document.querySelector('#duplex-track');
    good(!track.hidden && document.querySelector('#duplex-directions').textContent.includes(far.name),
      'The map did not give directions to the duplex from Greywater');
    track.click();
    good(track.getAttribute('aria-pressed')==='true' && !document.querySelector('#tracked-site').hidden,
      'The duplex waypoint did not appear in the HUD');
    document.querySelector('#map-toggle').click();
    const market=first.buildings.find(entry=>entry.lot.civic==='market');
    good(market.building.root.getObjectByName('Shattered window'),'Grocery damage did not stream with the building');
    const center=market.lot.x, marketFront=market.lot.z-market.lot.side*market.lot.depth/2;
    place(home.cx,home.cz,center,marketFront-.88*market.lot.side,market.base);
    app.interact();
    good(market.building.doorOpen,'Grocery door did not open');
    walk(center,marketFront+(market.lot.depth-.65)*market.lot.side,'Grocery sales floor and stockroom');
    good(market.building.interiorPlan?.rooms.length===2,'Reference grocery layout was not assembled');

    const origin=useTower(first);
    good(app.discoveredTowers.size===1,'First tower discovery did not persist');
    good(document.querySelector('#tower-travel button')===null,'First tower unlocked an unknown destination');

    const second=visit(far);
    const ruin=second.buildings.find(entry=>entry.building.exposed && entry.lot.fireScar);
    good(ruin,'No collapsed fire-damaged footprint streamed behind the duplex');
    checkCars();
    good(inspected>=2,'No parked cars were available for wheel-contact verification');
    const school=second.buildings.find(entry=>entry.lot.civic==='school');
    good(school,'Far town has no school');
    const local=(x,z)=>({x:school.lot.x+x*school.lot.side,z:school.lot.z+z*school.lot.side});
    const front=-school.lot.depth/2, outside=local(0,front-.83);
    place(far.cx,far.cz,outside.x,outside.z,school.base);
    app.interact();
    good(school.building.doorOpen,'School door did not open');
    for (const [x,z] of [[0,front+2],[0,-2.25],[3.22,-2.25],[3.22,-4.05],[6,-4.05],
      [3.22,-4.05],[3.22,-2.25],[0,-2.25],[0,school.lot.depth/2+.56]]) {
      const point=local(x,z);
      walk(point.x,point.z,'School doors, classroom or rear exit');
    }
    const units=second.buildings.filter(entry=>entry.lot.unit);
    good(units.length===2,'Duplex did not have two units');
    good(second.root.getObjectByName('Millworkers’ Duplex roadside sign'),'Duplex was missing its road sign');
    for (const unit of units) {
      const {lot,building,base}=unit;
      const front=-lot.depth/2, door=building.entryX, mirror=-lot.hand;
      const localWalk=(x,z,label)=>walk(lot.x+x*lot.side,lot.z+z*lot.side,label);
      place(far.cx,far.cz,lot.x+door*lot.side,lot.z+(front-.86)*lot.side,base);
      app.interact();
      good(building.doorOpen,`Duplex unit ${lot.unit} door did not open`);
      if (lot.unit==='A') good(!units[1].building.doorOpen,'Opening unit A also opened unit B');
      good(building.root.getObjectByName('Damaged fitted carpet'),'Duplex carpet was missing');
      good(building.root.getObjectByName('Lapped clapboard'),'Duplex cladding was missing');
      good(building.root.getObjectByName('Entry tile and threshold'),'Entry finish was missing');
      good(building.root.getObjectByName('Solid oak stair treads'),'Stair tread finish was missing');
      const [living,kitchen]=building.interiorPlans[0].rooms;
      for (const [x,z] of [[door,-3.75],[mirror*.73,-3.75],living.focus,[mirror*.76,-.24],[mirror*.76,.66],kitchen.focus,
        [mirror*.76,.66],[mirror*.76,-.24],living.focus,[mirror*.73,-3.75],[door,-3.75]]) {
        localWalk(x,z,'Duplex living room and kitchen');
      }
      for (const p of building.stairs[0]) localWalk(p.x,p.z,'Narrow residential stair');
      const [bedroom,bath]=building.interiorPlans[1].rooms;
      localWalk(door,2.36,'Top landing');
      localWalk(...bedroom.focus,'Reach the furnished bedroom');
      localWalk(door,2.36,'Return to the landing');
      localWalk(door,3.74,'Bathroom approach');
      localWalk(...bath.focus,'Enter the bathroom');
      good(Math.abs(app.player.y-(base+3))<.04,'Duplex bathroom floor height was wrong');
    }
    const duplex=units[0];
    window.interiorViews = [
      ['grocery',market,-.25,-market.lot.depth/2+1.48,0,1.3,-.26],
      ['stockroom',market,.06,market.lot.depth*.19+.58,0,-2.3,market.lot.depth/2-.54],
      ['living-room',duplex,.99,-3.63,0,-2.55,-1.44],
      ['duplex-front',duplex,-6.5,-11.6,0,2.38,-3.1,.17,13.7],
      ['duplex-side',duplex,-7.2,-6.9,0,-2.7,1.3,.16,13.7],
      ['entry-stairs',duplex,duplex.building.entryX,-4.48,0,duplex.building.entryX,-1.25,-.26,13.7],
      ['kitchen',duplex,.84,1.08,0,-1.28,4.48],
      ['bedroom',duplex,1.28,2.26,3,-1.1,-3.70],
      ['crt',duplex,-.92,1.06,3,-2.72,-.04,-.28,13.7],
      ['burned-cottage',ruin,.63,-ruin.lot.depth/2-4.15,0,-.2,.76],
    ];

    useTower(second);
    good(app.discoveredTowers.size===2,'Second tower discovery did not persist');
    good(document.querySelector('#tower-travel button')===null,'Travel was available without water pressure');
    const utilities=app.utilities;
    const fixtures=utilities.plan.fixtures;
    const crossovers=fixtures.filter(fixture=>fixture.kind==='crossover');
    for (const feed of crossovers) if (utilities.isOn(feed)) utilities.use(feed);
    utilities.use(fixtures.find(fixture=>fixture.kind==='break'&&fixture.id==='river'));
    for (const feed of crossovers) utilities.use(feed);
    good(utilities.primeReserve(),'Could not pressurize reserve with the grid offline');
    useTower(second);
    const button=document.querySelector('#tower-travel button');
    good(button?.textContent===origin.name,'Travel menu did not list the surveyed town');
    button.click();
    good(app.player.x===origin.x && app.player.z===origin.z && app.player.y===origin.y,
      'Fast travel did not arrive on the tower pad');
    good(app.active.size<=9,'Fast travel exceeded the streaming cap');
  });
  if (process.env.GREYWATER_TERRAIN_SHOT) {
    for (const name of ['grocery','stockroom','duplex-front','duplex-side','entry-stairs','living-room','kitchen','bedroom','crt','burned-cottage']) {
      await page.evaluate(async name=>{
        const {player,controls,sync,survival}=window.greywaterOutskirts;
        const [,entry,x,z,y,tx,tz,pitch=-.15,time]=window.interiorViews.find(view=>view[0]===name);
        if (time) survival.state.time=time;
        const {lot,base}=entry;
        Object.assign(player,{x:lot.x+x*lot.side,y:base+y,z:lot.z+z*lot.side});
        controls.setLook(Math.atan2((x-tx)*lot.side,(z-tz)*lot.side),pitch);
        sync();
        if (name==='duplex-front') {
          const district=window.greywaterOutskirts.active.get(`${Math.floor((lot.x+32)/64)},${Math.floor((lot.z+32)/64)}`);
          for (const unit of district.buildings.filter(candidate=>candidate.lot.unit)) unit.building.doorOpen=false;
        }
      },name);
      await page.waitForTimeout(400);
      await page.screenshot({path:`${process.env.GREYWATER_TERRAIN_SHOT}/${name}.png`});
    }
  }
  const bottleId=await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    const [,entry]=window.interiorViews.find(view=>view[0]==='living-room');
    const lot=entry.lot;
    Object.assign(app.player,{x:lot.x+.58*lot.side,y:entry.base,z:lot.z-2.26*lot.side});
    app.sync();
    return entry.building.objects.find(item=>item.slot==='window-bottle').id;
  });
  await page.waitForFunction(id=>[...window.greywaterOutskirts.looseObjects.objects.values()].some(row=>row.item.id===id),bottleId,{timeout:90000});
  await page.waitForFunction(()=>window.greywaterOutskirts.looseObjects.power.lamps.some(lamp=>
    lamp.cord.geometry.attributes.position?.count));
  const powerProbe=await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js');
    const app=window.greywaterOutskirts,{power,objects}=app.looseObjects;
    for (const id of ['main','tie','west']) {
      const breaker=app.utilities.plan.fixtures.find(fixture=>fixture.kind==='breaker'&&fixture.id===id);
      if (!app.utilities.isOn(breaker)) app.utilities.use(breaker);
    }
    const [,entry]=window.interiorViews.find(view=>view[0]==='living-room');
    const {lot,building}=entry;
    const book=[...objects.values()].find(row=>row.item.id.startsWith(`${lot.id}/living/`) && row.item.slot==='coffee-table/book');
    const table=building.propBodies.find(prop=>prop.name==='coffeeTable');
    const bounds=new T.Box3().setFromObject(book.mesh), center=bounds.getCenter(new T.Vector3());
    const hit=new T.Raycaster(center.clone().add(new T.Vector3(0,.28,0)),new T.Vector3(0,-1,0)).intersectObject(table,true)[0];
    if (!hit || Math.abs(bounds.min.y-hit.point.y)>.028) throw Error('Book is not resting on the actual coffee table surface');
    if (bounds.max.y-bounds.min.y>.075) throw Error('Book did not lie flat');
    if (!building.root.getObjectByName('Exhaust grille')) throw Error('Duplex ventilation grilles were not built');
    const lamp=power.lamps.find(lamp=>lamp.socket?.id===lot.id+'/lamp-0');
    if (!lamp?.cord.geometry.attributes.position?.count) throw Error('Table lamp has no visible cord');
    const probe=new T.PerspectiveCamera();
    const at=lamp.socket.at;
    probe.position.copy(at).addScaledVector(lamp.socket.forward,.59).add(new T.Vector3(.14,.23,0));
    probe.lookAt(at);
    window.powerProbe=probe;
    if (!power.lightAt(probe)) throw Error('Plugged-in lamp did not get feeder power');
    const unplug=app.looseObjects.electrical(probe);
    if (unplug?.label!=='Unplug lamp') throw Error('Outlet does not offer an unplug interaction');
    unplug.use();
    if (lamp.socket) throw Error('Lamp did not disconnect from the outlet');
    const plug=app.looseObjects.electrical(probe);
    if (plug?.label!=='Plug in lamp') throw Error('Outlet does not offer a plug interaction');
    plug.use();
    if (!lamp.socket) throw Error('Lamp did not reconnect');
    const tie=app.utilities.plan.fixtures.find(item=>item.kind==='breaker' && item.id==='tie');
    app.utilities.use(tie);
    return tie;
  });
  await page.waitForFunction(()=>!window.greywaterOutskirts.looseObjects.power.lightAt(window.powerProbe));
  await page.evaluate(tie=>window.greywaterOutskirts.utilities.use(tie),powerProbe);
  await page.waitForFunction(()=>Boolean(window.greywaterOutskirts.looseObjects.power.lightAt(window.powerProbe)));
  await page.evaluate(id=>{
    const app=window.greywaterOutskirts;
    const bottle=[...app.looseObjects.objects.values()].find(row=>row.item.id===id).mesh.position;
    const {x,y,z}=app.player, dx=bottle.x-x, dz=bottle.z-z;
    app.controls.setLook(Math.atan2(-dx,-dz),Math.atan2(bottle.y-y-1.68,Math.hypot(dx,dz)));
  },bottleId);
  await page.waitForFunction(()=>Boolean(window.greywaterOutskirts.nearby()?.object));
  await page.keyboard.press('KeyE');
  await page.waitForFunction(()=>window.greywaterOutskirts.nearby()?.object==='held');
  const impactWall=await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    const [,entry]=window.interiorViews.find(view=>view[0]==='living-room');
    const wall=entry.lot.width/2-1.31;
    Object.assign(app.player,{x:entry.lot.x+(wall-.30)*entry.lot.side,z:entry.lot.z-2.14*entry.lot.side});
    app.controls.setLook(-entry.lot.side*Math.PI/2,0);
    return {x:entry.lot.x+wall*entry.lot.side,side:entry.lot.side};
  });
  await page.waitForFunction(({x,side})=>{
    const camera=window.greywaterOutskirts.camera;
    return Math.abs(camera.position.x-x)<.31 && Math.abs(camera.rotation.y+side*Math.PI/2)<.02;
  },impactWall);
  await page.keyboard.press('KeyG');
  await page.waitForFunction(()=>window.greywaterOutskirts.nearby()?.object!=='held');
  await page.waitForFunction(id=>[...window.greywaterOutskirts.looseObjects.objects.values()].some(row=>
    row.item.id===id && row.broken),bottleId);
  assert(await page.evaluate(({id,wall})=>{
    const row=[...window.greywaterOutskirts.looseObjects.objects.values()].find(row=>row.item.id===id);
    return (row.mesh.position.x-wall.x)*wall.side<-.08 &&
      row.mesh.position.y-row.base>=.03 && row.mesh.geometry.attributes.position.count>0;
  },{id:bottleId,wall:impactWall}),'Bottle shards crossed the hall wall or were hidden below the carpet');
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    window.landCheck.place(0,0,0,0);
  });
  await page.waitForFunction(id=>[...window.greywaterOutskirts.looseObjects.objects.values()].every(row=>row.item.id!==id),bottleId);
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    const [,entry]=window.interiorViews.find(view=>view[0]==='living-room');
    Object.assign(app.player,{x:entry.lot.x,y:entry.base,z:entry.lot.z});
    app.sync();
  });
  await page.waitForFunction(id=>[...window.greywaterOutskirts.looseObjects.objects.values()].some(row=>
    row.item.id===id && row.broken),bottleId);
  const crt=await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    const [,entry]=window.interiorViews.find(view=>view[0]==='living-room');
    const item=entry.building.objects.find(item=>item.kind==='crt');
    if (!item) throw Error('No authored CRT slot');
    const {lot,base}=entry;
    Object.assign(app.player,{x:lot.x+(item.x+1.25)*lot.side,y:base+3,z:lot.z+item.z*lot.side});
    const row=[...app.looseObjects.objects.values()].find(row=>row.item.id===item.id);
    const {x,y,z}=row.mesh.position;
    const dx=x-app.player.x,dz=z-app.player.z;
    app.controls.setLook(Math.atan2(-dx,-dz),Math.atan2(y+.22-app.player.y-1.68,Math.hypot(dx,dz)));
    return {id:item.id,position:row.mesh.position.toArray()};
  });
  await page.waitForFunction(id=>window.greywaterOutskirts.nearby()?.object?.item?.id===id,crt.id);
  await page.keyboard.press('KeyE');
  await page.waitForFunction(()=>window.greywaterOutskirts.nearby()?.object==='held');
  await page.evaluate(()=>window.greywaterOutskirts.controls.setLook(0,-.35));
  await page.waitForFunction(({id,position})=>{
    const row=[...window.greywaterOutskirts.looseObjects.objects.values()].find(row=>row.item.id===id);
    return row && Math.abs(row.mesh.position.x-position[0])>.68;
  },crt);
  await page.keyboard.press('KeyG');
  await page.waitForFunction(({id,position})=>{
    const row=[...window.greywaterOutskirts.looseObjects.objects.values()].find(row=>row.item.id===id);
    return row && !row.broken && Math.hypot(row.mesh.position.x-position[0],row.mesh.position.z-position[2])>.52;
  },crt);
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts,{good,place,walk}=window.landCheck;
    const state=place(0,1,0,64);
    const annex=state.buildings.find(entry=>entry.lot.name==='Relay Annex');
    good(annex,'Relay Annex did not generate');
    const {lot,building,base}=annex, {maze,center,entrance,exit,fixtures}=building.lowerRooms;
    const world=({x,z})=>({x:lot.x+x*lot.side,z:lot.z+z*lot.side});
    const follow=(...points)=>points.forEach(p=>{
      const dest=world(p);
      walk(dest.x,dest.z,'Relay Annex maze route');
      good(Math.abs(app.player.y-base-p.y)<.04,'Wrong floor in Relay Annex');
    });
    const front=world({x:0,z:-lot.depth/2-.88});
    place(0,1,front.x,front.z,base);
    app.interact();
    good(building.doorOpen,'Relay Annex door did not open');
    const flights=[...building.stairs].reverse();
    follow({x:0,z:flights[0][3].z,y:0});
    for (const flight of flights) follow(...[...flight].reverse());
    follow({x:flights.at(-1)[0].x,z:entrance.z,y:entrance.y},entrance);
    good(app.nearby()?.dungeon?.id===fixtures[0].id,'Basement feeder interaction was missing');
    app.interact();
    good(app.survival.claimed.has(fixtures[0].id),'Basement feeder did not close');
    const prev=new Map([[maze.start,-1]]), queue=[maze.start];
    for (const i of queue) for (const [d,[dx,dz]] of [[0,-1],[1,0],[0,1],[-1,0]].entries()) {
      if (!(maze.open[i]&(1<<d))) continue;
      const next=maze.at(i%maze.w+dx,Math.floor(i/maze.w)+dz);
      if (!prev.has(next)) {prev.set(next,i);queue.push(next);}
    }
    const route=[];
    for (let i=maze.exit;i!==maze.start;i=prev.get(i)) route.unshift({...center(i),y:exit.y});
    follow(...route);
    const before=app.survival.state.parts;
    app.interact();
    good(app.survival.state.parts===before+3,'Powered repair locker did not supply three kits');
    follow(...route.slice(0,-1).reverse(),entrance,{x:flights.at(-1)[0].x,z:entrance.z,y:entrance.y});
    for (const flight of flights.reverse()) follow(...flight);
    const board=state.service.hardware.find(f=>f.kind==='breaker' && f.id==='annex');
    good(board,'Annex branch switchboard was absent');
    place(0,1,board.x,board.z+.56,board.y);
    good(app.nearby()?.utility?.id==='annex','Annex branch switchboard was unreachable');
    app.interact();
    good(!app.utilities.fuseNeeded(board) && !app.utilities.live('annex-bus') && app.survival.state.parts===before+2,
      'Fuse replacement failed or energized the branch before closing the switch');
    app.interact();
    good(app.utilities.live('annex-bus'),'Closing the repaired branch failed to energize the Annex');
    const utility=app.utilities, plan=utility.plan;
    const main=plan.fixtures.find(f=>f.kind==='break' && f.id==='greywater/low');
    const valve=plan.fixtures.find(f=>f.kind==='valve' && f.id===main.id);
    if (!utility.isBroken(main.id)) utility.use(main);
    if (utility.isOn(valve)) utility.use(valve);
    const district=place(0,0,0,0,app.land.throughGrade(0));
    const coupling=district.service.hardware.find(f=>f.kind==='break' && f.id===main.id);
    place(0,0,coupling.x,coupling.z,coupling.y);
    good(app.nearby()?.utility?.id===main.id && utility.patchable(main),'Isolated coupling was unreachable');
    app.interact();
    good(!utility.isBroken(main.id) && app.survival.state.parts===before+1,'Pipe repair did not consume one kit');
  });
  await page.reload({waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>window.greywaterOutskirts,undefined,{timeout:90000});
  assert(await page.evaluate(()=>window.greywaterOutskirts.utilities.live('annex-bus')),'Annex branch repair was not saved');
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    const town=[...app.land.towns.values()].find(town=>town.id==='westbank');
    const x=town.cx*64,z=town.cz*64,terrain=app.land.describe(town.cx,town.cz);
    Object.assign(app.player,{x,y:app.land.grade(terrain,x,z),z});
    app.sync();
  });
  await page.waitForFunction(id=>[...window.greywaterOutskirts.looseObjects.objects.values()].some(row=>
    row.item.id===id && row.broken),bottleId);
  await page.waitForFunction(({id,position})=>{
    const row=[...window.greywaterOutskirts.looseObjects.objects.values()].find(row=>row.item.id===id);
    return row && Math.hypot(row.mesh.position.x-position[0],row.mesh.position.z-position[2])>.52;
  },crt);
  assert.deepEqual(errors,[]);
  console.log('Browser terrain, duplexes, fixtures, persistent prop physics, tower travel, Relay Annex salvage, and power and water repairs passed.');
} finally {
  await browser.close();
}
