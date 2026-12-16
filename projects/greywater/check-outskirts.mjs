import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import {
  blockDepth, influenceBand, planDistrict, recordTravel, relaySettings, travelProfile,
} from './infinite-plan.js';
import { MeshBasicMaterial } from 'three';
import { addBasement } from './outskirts-basement.js';
import { buildDistrictKit } from './outskirts-districts.js';
import { planHotel, SIZE } from './outskirts-hotel-plan.js';
import { buildStack } from './outskirts-structure.js';
import { contains, resolveFoot, stairOpening, switchback } from './outskirts-stairs.js';

const replay = sample => {
  const travel = {road:0,inside:0,vertical:0};
  for (let i=0;i<150;i++) recordTravel(travel,.1,sample);
  return [travelProfile(travel),influenceBand(travel)];
};
const patterns = [replay({}),replay({road:.76}),replay({inside:.56,visit:.135}),replay({climb:.17,returning:.19})];
const counts = patterns.map(()=>({mall:0,pool:0,civic:0}));
const structures = new Map(), inns = new Map();
const onSegment = (path,x,z)=>x>=Math.min(path.x1,path.x2)-.001 && x<=Math.max(path.x1,path.x2)+.001 &&
  z>=Math.min(path.z1,path.z2)-.001 && z<=Math.max(path.z1,path.z2)+.001;
for (let seed=0;seed<100;seed++) {
  for (const [x,z] of [[1,0],[3,1],[4,2],[8,2],[-7,-3]]) {
    for (const [index,[profile,band]] of patterns.entries()) {
      const data = planDistrict(seed,x,z,profile,0,blockDepth(x,z),band);
      assert.deepEqual(data,planDistrict(seed,x,z,profile,0,blockDepth(x,z),band));
      if (data.destination in counts[index]) counts[index][data.destination]++;
      const entrances = data.lots.length+data.lots.filter(lot=>lot.secondExit).length;
      if (data.depth>=2) assert(entrances>=8 && entrances<=12,`Entrance count ${entrances}`);
      const streets = data.paths.filter(path=>Math.abs(path.x1-data.ox)===5.55 || Math.abs(path.z1-data.oz-5.55)<.001 ||
        Math.abs(path.z1-data.oz+5.55)<.001 || Math.abs(Math.abs(path.x1-data.ox)-5.55)<.001);
      const joined = new Set(streets);
      for (const path of joined) for (const other of data.paths) {
        if (onSegment(path,other.x1,other.z1) || onSegment(path,other.x2,other.z2) ||
            onSegment(other,path.x1,path.z1) || onSegment(other,path.x2,path.z2)) joined.add(other);
      }
      assert.equal(joined.size,data.paths.length,'Public path detached from the sidewalks');
      for (const lot of data.lots) {
        assert(data.paths.some(path=>onSegment(path,lot.x+lot.side*lot.entryX,lot.z-lot.side*lot.depth/2)));
        if (lot.landmark==='inn') inns.set(seed,lot.seed);
        if (lot.floors>1 || lot.landmark==='pool' || lot.landmark==='audit') {
          const variant = ['pool','audit','civic'].includes(lot.landmark) ? seed : '';
          const key = [lot.kind,lot.landmark,lot.width,lot.depth,lot.floors,lot.colonia,lot.tower,variant].join('/');
          structures.set(key,lot);
        }
        if (lot.secondExit) assert(joined.size && [...joined].some(path=>onSegment(path,lot.secondExit.x,lot.secondExit.z)));
        for (const other of data.lots) {
          if (other===lot) continue;
          assert(Math.abs(lot.x-other.x)>=(lot.width+other.width)/2-.001 ||
            Math.abs(lot.z-other.z)>=(lot.depth+other.depth)/2-.001,`Overlapping lots ${lot.id} ${other.id}`);
        }
      }
    }
  }
}
for (const [index,type] of relaySettings.entries()) assert(counts[index+1][type]>counts[0][type]);
const travel = {road:10,inside:10,vertical:10};
recordTravel(travel,120);
assert.deepEqual(influenceBand(travel),[0,0,0]);

// Exercise the same stair inventory and collision resolver with no renderer.
const opening = stairOpening(0,0);
const solids = [], floors = [];
const cube = (_mat,x,y,z,w,h,d,kind)=>{
  if (!kind) return;
  const box = {x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0:y-h/2,y1:y+h/2,floor:kind==='floor'};
  solids.push(box);
  if (box.floor) floors.push(box);
};
const slab = (mat,{x0,x1,z0,z1},y,h=.16)=>cube(mat,(x0+x1)/2,y-h/2,(z0+z1)/2,x1-x0,h,z1-z0,'floor');
const route = switchback({box:cube,slab,rail(){}},opening,0,3,{});
slab(null,{x0:-2,x1:2,z0:-2,z1:0},0);
slab(null,{x0:-2,x1:2,z0:-2,z1:0},3);
function step(x,z,y) {
  return resolveFoot(x,z,y,[{x,z,solids,floors}],false);
}
function traverse(points) {
  let last = points[0];
  for (const next of points.slice(1)) {
    const {x,z,y} = last;
    let foot = y;
    const steps = Math.ceil(Math.hypot(next.x-x,next.z-z)/.06);
    for (let i=1;i<=steps;i++) {
      foot = step(x+(next.x-x)*i/steps,z+(next.z-z)*i/steps,foot);
      assert.notEqual(foot,undefined,`Stair lost footing at ${next.z} step ${i}`);
    }
    assert(Math.abs(foot-next.y)<.001);
    last = next;
  }
}
traverse(route);
traverse([...route].reverse());
assert.equal(step(0,opening.run/2,1.5),undefined,'Could cross the central stair guard');
cube(null,route[0].x,1.72,route[0].z,.4,.2,.4,'wall');
assert.equal(step(route[0].x,route[0].z,0),undefined,'Could walk beneath a low ceiling');
// The seeded planners share dimensions and collision across cosmetic variants.
const socketDirections = [[0,-1],[1,0],[0,1],[-1,0]];
for (const seed of inns.values()) {
  const hotel = planHotel(seed);
  const connected = new Set([1]);
  for (const i of connected) for (const [side,[dx,dz]] of socketDirections.entries()) {
    const x = i%SIZE+dx, z = Math.floor(i/SIZE)+dz;
    if (x>=0 && x<SIZE && z>=0 && z<SIZE && hotel[i].mask&(1<<side)) {
      assert(hotel[z*SIZE+x].mask&(1<<((side+2)%4)));
      connected.add(z*SIZE+x);
    }
  }
  assert.equal(connected.size,SIZE*SIZE);
}

const context = {scale(){},fillRect(){},strokeRect(){},fillText(){}};
globalThis.document = {createElement:()=>({getContext:()=>context})};
const testMaterial = new MeshBasicMaterial();
const palette = new Proxy({masonry:{brown:testMaterial,cream:testMaterial,ochre:testMaterial},siding:[testMaterial]},
  {get:(target,key)=>target[key]??testMaterial});
const ground = z=>({x:0,z,y:0});
const observe = ()=>{};
for (const lot of structures.values()) {
  const stack = !relaySettings.includes(lot.landmark);
  const building = stack ? buildStack(lot,palette,observe,{
    basement:lot.landmark==='audit' ? (kit,y,rect)=>addBasement(kit,lot,palette,y,rect) : undefined,
  }) : buildDistrictKit(lot,palette,observe,palette,observe);
  let at = ground(-lot.depth/2-.8);
  building.doorOpen = true;
  function navigate(...points) {
    for (const next of points) {
      const {x,z,y} = at;
      let foot = y;
      const steps = Math.ceil(Math.hypot(next.x-x,next.z-z)/.07);
      for (let i=1;i<=steps;i++) {
        const px = x+(next.x-x)*i/steps, pz = z+(next.z-z)*i/steps;
        assert(!(Math.abs(foot)<.21 && building.blocked(px,pz)),`Blocked entrance in ${lot.id}`);
        foot = resolveFoot(px,pz,foot,[{x:px,z:pz,floors:building.floors,solids:building.solids}],
          !building.groundCuts.some(rect=>contains(rect,px,pz)));
        assert.notEqual(foot,undefined,`No route in ${lot.id} from ${JSON.stringify(at)} to ${JSON.stringify(next)} at step ${i}`);
      }
      assert(Math.abs(foot-next.y)<.02,`Wrong landing height in ${lot.id}`);
      at = next;
    }
  }
  const stairs = building.stairs;
  navigate(ground(-lot.depth/2+1.76));
  if (building.lowerRooms) {
    navigate(ground(stairs.at(-1)[3].z));
    for (const flight of [...stairs].reverse()) navigate(...[...flight].reverse());
    const {maze,center,entrance} = building.lowerRooms;
    navigate({x:at.x,z:entrance.z,y:-12},entrance);
    const connected = new Set([maze.start]);
    for (const cell of connected) for (const [side,[dx,dz]] of socketDirections.entries()) {
      if (!(maze.open[cell]&(1<<side))) continue;
      const next = maze.at(cell%maze.w+dx,Math.floor(cell/maze.w)+dz);
      at = {...center(cell),y:-12};
      navigate({...center(next),y:-12});
      connected.add(next);
    }
    assert.equal(connected.size,maze.w*maze.h);
  } else {
    for (const [i,flight] of stairs.entries()) {
      if (i===0) navigate(ground(flight[0].z));
      navigate(...flight);
      const y = flight[3].y;
      if (stack && i+1<lot.floors) {
        const hall = {x:0,z:flight[3].z,y}, approach = {x:0,z:building.rooms[i+1].z,y};
        navigate(hall,approach,building.rooms[i+1],approach,hall,flight[3]);
      }
      if (lot.landmark==='mall') {
        const hall = {x:5.12,z:flight[3].z,y}, food = {x:5.12,z:2.89,y};
        navigate(hall,food,building.rooms[0],food,hall,flight[3]);
      }
      if (lot.landmark==='civic') {
        const hall = {x:0,z:flight[3].z,y};
        navigate(hall,{x:0,z:.02,y},building.rooms[2],{x:0,z:.02,y},
          {x:0,z:3.55,y},building.rooms[3],{x:0,z:3.55,y},{x:0,z:2.17,y},
          building.annexes[2],building.annexes[3],{x:0,z:4.69,y},hall,flight[3]);
      }
    }
    for (const flight of [...stairs].reverse()) navigate(...[...flight].reverse());
    if (lot.landmark==='pool') {
      for (const basin of building.rooms) {
        const landing = {x:basin.x,z:-3.25,y:0};
        navigate(ground(-3.25),landing,basin,landing,ground(-3.25));
      }
    }
    if (lot.landmark==='civic') {
      navigate(ground(stairs[0][0].z),ground(.02),building.rooms[0],ground(.02),ground(3.55),
        building.rooms[1],ground(3.55),ground(2.17),building.annexes[0],building.annexes[1],ground(4.69));
    }
    if (lot.secondExit) {
      if (stairs.length && lot.landmark!=='civic') navigate(ground(stairs[0][0].z));
      navigate(ground(lot.depth/2+.7));
    }
  }
  building.root.traverse(mesh=>{
    if (mesh.isInstancedMesh) mesh.dispose();
    if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    if (mesh.material?.map) {
      mesh.material.map.dispose();
      mesh.material.dispose();
    }
  });
}
delete globalThis.document;

console.log(`100 seeds, connected public paths, ${structures.size} physical layouts, deterministic generation, distinct travel mixes`,counts);
if (process.argv.includes('--plans')) process.exit(0);

const fallback = new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs',import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? fallback.href);
const root = resolve(import.meta.dirname,'../..');
const mime = {'.html':'text/html','.js':'text/javascript','.json':'application/json'};
const server = createServer(async (request,response)=>{
  const file = resolve(root,'.'+new URL(request.url,'http://localhost').pathname);
  try {
    assert(file.startsWith(root+sep));
    const data = await readFile(file);
    response.writeHead(200,{'content-type':mime[extname(file)] ?? 'application/octet-stream'}).end(data);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser = await chromium.launch({executablePath:process.env.CHROME ?? '/usr/bin/google-chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:850,height:520}});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/greywater/infinite.html?check&terrain=flat`);
  await page.waitForFunction(()=>window.greywaterOutskirts,undefined,{timeout:90000});
  await page.evaluate(()=>{
    const app = window.greywaterOutskirts;
    function assert(ok,message) { if (!ok) throw Error(message); }
    function world(entry,p) {
      return {x:entry.lot.x+p.x*entry.lot.side,z:entry.lot.z+p.z*entry.lot.side,y:p.y??0};
    }
    function walk(p,label='',expectedY=p.y) {
      const dx = p.x-app.player.x, dz = p.z-app.player.z;
      const n = Math.max(1,Math.ceil(Math.hypot(dx,dz)/1.75));
      for (let i=0;i<n;i++) {
        app.move(dx/n,dz/n);
        app.sync();
        assert(app.active.size<=9,'More than nine live blocks');
      }
      const {x,y,z} = app.player;
      assert(Math.hypot(x-p.x,z-p.z)<.09 && (expectedY===undefined || Math.abs(y-expectedY)<.02),
        `${label}: wanted ${JSON.stringify(p)}, got ${JSON.stringify({x,y,z})}`);
    }
    function set(p) { Object.assign(app.player,p); app.sync(); }
    function enter(entry) {
      const p = {x:entry.lot.entryX,z:-entry.lot.depth/2};
      set(world(entry,{...p,z:p.z-.87}));
      const origin = {...app.player};
      const closed = world(entry,{...p,z:p.z+.73});
      app.move(closed.x-origin.x,closed.z-origin.z);
      assert(!entry.building.doorOpen && Math.hypot(app.player.x-closed.x,app.player.z-closed.z)>.6,'Closed front door leaked');
      set(origin);
      app.interact();
      assert(entry.building.doorOpen,'Front door failed to open');
      walk(closed,'Walk through open front door');
    }
    function follow(entry,points,label) {
      for (const p of points) walk(world(entry,p),label);
    }
    function stairs(entry,flight,way,label) {
      follow(entry,way>0?flight:[...flight].reverse(),label);
    }
    function spawnBlock(x,z) {
      set({x:x*64,z:z*64,y:0});
      return app.active.get(`${x},${z}`);
    }
    function relay(state) {
      set({x:state.relay.x+.72,z:state.relay.z,y:0});
      assert(app.nearby()?.relay,'Relay unavailable');
    }
    window.outskirtsTest = {app,assert,world,walk,set,enter,follow,stairs,spawnBlock,relay};
    const home = app.active.get('0,0').buildings.find(entry=>entry.lot.kind==='duplex');
    enter(home);
    const flight = home.building.stairs[0];
    follow(home,[{x:0,z:flight[0].z,y:0}],'Duplex hall');
    stairs(home,flight,1,'Duplex up');
    follow(home,[{x:0,z:flight[3].z,y:3},{x:0,z:1.05,y:3},home.building.rooms[1],
      {x:0,z:1.05,y:3},{x:0,z:flight[3].z,y:3},flight[3]],'Duplex upper room');
    stairs(home,flight,-1,'Duplex down');

    set({x:0,z:0,y:0});
    for (const [x,z] of [[37,0],[0,0],[-37,0],[0,0],[0,37],[0,0],[0,-37],[0,0]]) walk({x,z,y:0},'Road seam');
    assert(app.history.size===5,'All four seam neighbors should have been recorded');
  });
  console.log('Browser duplex, room, doors and all four 64 m seams passed');

  await page.evaluate(()=>{
    const {app,assert,enter,follow,stairs,spawnBlock} = window.outskirtsTest;
    const state = spawnBlock(7,0);
    const tower = state.buildings.find(entry=>entry.lot.tower);
    assert(tower.lot.floors===13,'Expected 13 tower floors');
    enter(tower);
    follow(tower,[{x:0,z:tower.building.stairs[0][0].z,y:0}],'Tower lobby');
    for (const [i,flight] of tower.building.stairs.entries()) {
      if (i) follow(tower,[flight[0]],'Tower floor landing');
      stairs(tower,flight,1,`Tower climb to ${i+2}`);
      if (i<tower.lot.floors-1) {
        const y = (i+1)*3;
        const corridor = {x:0,z:1.05,y};
        follow(tower,[{x:0,z:flight[3].z,y},corridor,tower.building.rooms[i+1],corridor,
          {x:0,z:flight[3].z,y},flight[3]],'Tower hallway and room');
      }
    }
    const flight = tower.building.stairs.at(-1);
    follow(tower,[{x:0,z:flight[3].z,y:39},{x:0,z:tower.lot.depth/2-.6,y:39}], 'Roof lift landing');
    assert(app.nearby()?.lift,'Roof landing failed to find elevator');
    app.interact();
    assert(tower.lift.moving,'Elevator did not respond to the roof call button');
    for (let i=0;i<140;i++) app.advanceLifts(.05);
    assert(tower.lift.canPass(13),'Elevator did not open on the roof');
    window.outskirtsTest.tower = tower;
  });
  await page.evaluate(()=>{
    const {app,assert,tower,follow} = window.outskirtsTest;
    follow(tower,[{x:0,z:tower.lift.fore+1,y:39}],'Step into roof elevator');
    app.interact();
    assert(app.riding===tower,'Elevator did not take a passenger');
    for (let i=0;i<60;i++) app.advanceLifts(.05);
    assert(tower.lift.canPass(12) && Math.abs(app.player.y-36)<.01,'Elevator did not reach floor 13');
  });
  await page.evaluate(()=>{
    const {tower,follow,stairs} = window.outskirtsTest;
    const flight = tower.building.stairs[11];
    follow(tower,[{x:0,z:flight[3].z,y:36},flight[3]],'Elevator back to stairwell');
    stairs(tower,flight,-1,'Stairs after elevator');
    for (const down of tower.building.stairs.slice(0,11).reverse()) {
      follow(tower,[down[3]],'Cross landing on descent');
      stairs(tower,down,-1,'Descend to street floor');
    }
  });
  console.log('Browser tower stairs, all 13 floor rooms, roof, lift and descent passed');
  await page.evaluate(()=>window.greywaterOutskirts.prefetch());
  await page.evaluate(()=>{
    const {app,assert,enter,follow,stairs,spawnBlock,relay,tower,walk} = window.outskirtsTest;
    const status = ()=>document.querySelector('#status').textContent;
    const aimEast = ()=>app.controls.setLook(-Math.PI/2);
    const trigger = (x,z,cycle,tx,tz,type)=>{
      const source = spawnBlock(x,z);
      relay(source);
      for (let i=0;i<cycle;i++) app.interact();
      aimEast();
      app.rebuild();
      assert(app.relayTargets.get(`${tx},${tz}`)?.type===type,`Relay did not mark ${type}: ${status()}`);
      const target = spawnBlock(tx,tz);
      assert(target?.data.destination===type,`Relay did not build ${type}: ${target?.data.destination}`);
      return target.buildings.find(entry=>entry.lot.landmark===type);
    };
    const ground = z=>({x:0,z,y:0});
    function exit(entry) {
      follow(entry,[ground(entry.lot.depth/2+.7)],'Second exit to public path');
      const {data} = app.active.get(entry.lot.id.split('/')[0]);
      walk({x:data.ox-5.55,z:app.player.z,y:0},'Public path back to the street');
    }

    const origin = spawnBlock(0,0);
    relay(origin);
    app.interact();
    app.controls.setLook(0);
    app.rebuild();
    assert(status().includes('unavailable at that distance') && app.relayTargets.size===0,
      'Out-of-range relay modified the survey');
    spawnBlock(-2,0);
    spawnBlock(0,0);
    relay(origin);
    app.controls.setLook(Math.PI/2);
    app.rebuild();
    assert(status().includes('Both blocks ahead') && app.relayTargets.size===0,'Relay overwrote explored blocks');

    const mall = trigger(1,0,0,2,0,'mall');
    enter(mall);
    const mallStair = mall.building.stairs[0];
    follow(mall,[ground(mallStair[0].z)],'Arcade entrance');
    stairs(mall,mallStair,1,'Arcade to mezzanine');
    follow(mall,[{x:0,z:mallStair[3].z,y:3}],'Mezzanine rail');
    app.move(0,mall.lot.side*3.2);
    const localZ = (app.player.z-mall.lot.z)*mall.lot.side;
    assert(localZ<-2.4 && app.player.y===3,'Walked through the mezzanine rail');
    follow(mall,[{x:0,z:mallStair[3].z,y:3},{x:5.12,z:mallStair[3].z,y:3},
      {x:5.12,z:2.89,y:3},mall.building.rooms[0],{x:5.12,z:2.89,y:3},
      {x:5.12,z:mallStair[3].z,y:3},mallStair[3]],'Food court loop');
    stairs(mall,mallStair,-1,'Mezzanine to arcade');
    follow(mall,[ground(mallStair[0].z)],'Arcade exit corridor');
    exit(mall);

    const pool = trigger(3,0,1,4,0,'pool');
    enter(pool);
    for (const basin of pool.building.rooms) {
      follow(pool,[ground(-3.25),{x:basin.x,z:-3.25,y:0},basin,
        {x:basin.x,z:-3.25,y:0},ground(-3.25)],'Basin steps and deck');
    }
    exit(pool);

    const civic = trigger(4,0,2,5,0,'civic');
    enter(civic);
    const civicStair = civic.building.stairs[0];
    follow(civic,[ground(civicStair[0].z),ground(.02),civic.building.rooms[0],
      ground(.02),ground(civicStair[0].z)],'Permit hall and records');
    stairs(civic,civicStair,1,'Civic stair up');
    follow(civic,[{x:0,z:civicStair[3].z,y:3},{x:0,z:.02,y:3},
      civic.building.rooms[2],{x:0,z:.02,y:3},{x:0,z:civicStair[3].z,y:3},civicStair[3]],'Hearing rooms');
    stairs(civic,civicStair,-1,'Civic stair down');
    follow(civic,[ground(civicStair[0].z)],'Municipal exit corridor');
    exit(civic);

    assert(!app.active.has('2,0'),'Mall should be unloaded');
    const remembered = app.history.get('2,0');
    const restored = spawnBlock(2,0);
    assert(restored.data===remembered.data && restored.doors.has(mall.lot.id)
      && restored.buildings.find(entry=>entry.lot.id===mall.lot.id).building.doorOpen,
      'Unloaded layout or door state was lost');
    const poolState = spawnBlock(4,0);
    assert(poolState.settings.relay===2,'Relay selector did not survive unloading');
    document.querySelector('#map-toggle').click();
    assert(!document.querySelector('#survey').hidden && document.querySelector('#survey-count').textContent.includes('explored'),
      'Map did not show exploration history');
    document.querySelector('#map-toggle').click();
    assert(app.relayTargets.size===3,'Relay map targets should survive unloading');
    const towerBlock = spawnBlock(7,0);
    const restoredLift = towerBlock.buildings.find(entry=>entry.lot.id===tower.lot.id).lift;
    assert(restoredLift.floor===12 && restoredLift.canPass(12),'Tower lift state did not survive unloading');
  });
  console.log('Browser mall, pool, civic, all three relay settings, public exits and streaming persistence passed');

  await page.evaluate(()=>{
    const {app,assert,enter,follow,stairs,spawnBlock} = window.outskirtsTest;
    const city = spawnBlock(4,4);
    assert(city.data.colonia,'Expected a Cartagena block');
    const casa = city.buildings.filter(entry=>entry.lot.colonia).sort((a,b)=>b.lot.floors-a.lot.floors)[0];
    enter(casa);
    const flights = casa.building.stairs;
    follow(casa,[{x:0,z:flights[0][0].z,y:0}],'Cartagena landing');
    for (const [i,flight] of flights.entries()) {
      stairs(casa,flight,1,'Cartagena up');
      const y = (i+1)*3;
      follow(casa,[{x:0,z:flight[3].z,y},{x:0,z:1.05,y},casa.building.rooms[i+1],
        {x:0,z:1.05,y},{x:0,z:flight[3].z,y},flight[3]],'Cartagena upper room');
    }
    for (const flight of [...flights].reverse()) stairs(casa,flight,-1,'Cartagena down');

    const audit = spawnBlock(-1,4).buildings.find(entry=>entry.lot.landmark==='audit');
    assert(audit,'Expected Night Audit');
    enter(audit);
    const basement = audit.building.stairs;
    follow(audit,[{x:0,z:basement.at(-1)[3].z,y:0}],'Audit lobby');
    for (const flight of [...basement].reverse()) stairs(audit,flight,-1,'Audit basement descent');
    const {maze,center,entrance,exit} = audit.building.lowerRooms;
    follow(audit,[{x:basement[0][0].x,z:entrance.z,y:-12},entrance],'Lost Property entrance');
    const previous = new Map([[maze.start,-1]]);
    const queue = [maze.start];
    for (const i of queue) {
      const x = i%maze.w, z = Math.floor(i/maze.w);
      for (const [d,[dx,dz]] of [[0,-1],[1,0],[0,1],[-1,0]].entries()) {
        const j = maze.at(x+dx,z+dz);
        if ((maze.open[i]&(1<<d)) && !previous.has(j)) {
          previous.set(j,i);
          queue.push(j);
        }
      }
    }
    const route = [];
    for (let i=maze.exit;i!==maze.start;i=previous.get(i)) route.unshift({...center(i),y:-12});
    follow(audit,route,'Walk the seeded audit maze');
    assert(app.player.y===exit.y,'Expected a physical basement floor');
    follow(audit,[...route.slice(0,-1).reverse(),entrance,{x:basement[0][0].x,z:entrance.z,y:-12}],'Back to basement stairs');
    for (const flight of basement) stairs(audit,flight,1,'Back to street level');
  });
  console.log('Browser Cartagena upper rooms and walkable Night Audit maze passed');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  await new Promise(done=>server.close(done));
}
