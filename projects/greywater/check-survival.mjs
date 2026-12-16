import assert from 'node:assert/strict';
import { Mesh,MeshBasicMaterial,Raycaster,Vector3 } from 'three';
import { joinedPaving } from './fog-walk/joined-paving.js';
import { countyWeather } from './outskirts-weather.js';
import { survivalState,updateSurvival,drink,eat,sleepAtInn,takeSupply } from './outskirts-survival.js';
import { advanceCar, parkedCar } from './outskirts-car.js';
import { createLandscape } from './outskirts-land.js';
import { buildFire,consume,fireLit,objectives,restoreJourney,restAtCamp,stash } from './survival-loop.js';

const run=survivalState();
updateSurvival(run.state,100,{wet:true,moving:true,sprinting:true,dose:.32});
assert(run.state.warmth<40 && run.state.radiation>=30);
assert(drink(run.state) && eat(run.state));
assert.equal(takeSupply(run,'ditch','water'),'taken');
assert.equal(takeSupply(run,'ditch','water'),'empty');
sleepAtInn(run.state);
assert.equal(run.state.warmth,100);
assert.equal(run.state.energy,100);
assert.equal(run.state.radiation,0);
assert(run.state.time>=7 && run.state.time<8);
for (const seed of [0,1,92,1907,4622]) {
  const land=createLandscape(seed), [x,z]=land.innCell;
  assert(land.describe(x,z).inn && land.describe(x,z).mask===4);
  assert(!land.describe(x,z+1).inn && land.describe(x,z+1).mask&1);
}
const car=parkedCar({x:0,y:0,z:0},{fuel:.006});
car.seated=true;
for(let i=0;i<100;i++) advanceCar(car,.07,1,0,()=>0);
assert.equal(car.fuel,0);
assert(car.z>1 && car.speed<.82);
for(let i=0;i<200;i++) advanceCar(car,.07,1,0,()=>0);
assert.equal(car.speed,0);
console.log('Survival meters, supplies, overnight recovery, hidden Inn approach, and fuel exhaustion passed.');
let openings=0;
for (let hour=0;hour<24*16;hour+=.05) {
  const weatherAt=time=>countyWeather(1907,time%24,Math.floor(time/24));
  const now=weatherAt(hour), next=weatherAt(hour+.05);
  if (now.sun>.28) openings++;
  assert(Math.abs(now.haze-next.haze)<.035 && Math.abs(now.sun-next.sun)<.045);
  if (hour%24<6 || hour%24>=20) assert.equal(now.sun,0);
}
assert(openings>10 && openings<24*16/.05*.16,'Bright gaps should occur, but stay uncommon');
const junction=new Mesh(joinedPaving([
  {line:[[-5,0,0],[5,0,0]],width:2},
  {line:[[0,0,0],[0,5,0]],width:1.8},
],()=>0),new MeshBasicMaterial());
const ray=new Raycaster(), down=new Vector3(0,-1,0);
for (let x=-.68;x<.68;x+=.13) for (let z=-.38;z<1.6;z+=.17) {
  ray.set(new Vector3(x,5,z),down);
  assert.equal(ray.intersectObject(junction).length,1,'The park fork must have one continuous surface');
}
junction.geometry.dispose();
junction.material.dispose();

const journey=restoreJourney();
assert.match(objectives(journey,null,null,{market:{x:17.8,z:-8}})[0].label,/grocery/);
const outside=survivalState({damp:15}), sheltered=survivalState({damp:15});
updateSurvival(outside.state,20,{rain:true});
updateSurvival(sheltered.state,20,{rain:true,covered:true});
assert(outside.state.damp>15 && sheltered.state.damp<15);
updateSurvival(outside.state,5,{});
assert(outside.state.damp>15,'Leaving the rain should not dry clothes immediately');
const beforeDrying=outside.state.damp;
updateSurvival(outside.state,5,{fire:true});
assert(outside.state.damp<beforeDrying && outside.state.warmth>sheltered.state.warmth);
consume(run.state,'ditchWater');
assert.equal(run.state.radiation,12);
assert(run.state.condition<100);
assert(!buildFire(journey,run.state,{x:8.65,y:.13,z:19.5}));
assert(stash(journey,'wood'));
assert(buildFire(journey,run.state,{x:8.65,y:.13,z:19.5}));
assert(fireLit(journey,run.state));
assert(restAtCamp(journey,run.state));
assert(journey.marks.rest);
const overnight=survivalState({time:22,night:1,energy:24,thirst:75,damp:73}).state;
assert(stash(journey,'wood') && buildFire(journey,overnight,{x:8.65,y:.13,z:19.5}));
assert(restAtCamp(journey,overnight,{sleep:true}));
assert.deepEqual([overnight.night,overnight.time,overnight.energy,overnight.thirst,overnight.damp],[2,5,82,47,0]);
assert(!fireLit(journey,overnight));
assert(!restAtCamp(journey,overnight,{sleep:true}));
if (!process.argv.includes('--browser')) process.exit(0);

const fallback=new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs',import.meta.url);
const { chromium }=await import(process.env.PLAYWRIGHT_MODULE??fallback.href);
const browser=await chromium.launch({executablePath:process.env.CHROME??'/usr/bin/google-chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1070,height:680}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  const origin=process.env.GREYWATER_URL??'http://127.0.0.1:8094/projects/greywater/infinite.html';
  const shots=process.argv.find(arg=>arg.startsWith('--shots='))?.slice(8)??process.env.GREYWATER_SURVIVAL_SHOT;
  const crossingOnly=process.argv.includes('--crossing');
  const chapterOnly=process.argv.includes('--chapter');
  await page.goto(`${origin}?seed=1907&check${crossingOnly||chapterOnly?'':'&start=town'}`);
  await page.waitForFunction(()=>window.greywaterOutskirts,undefined,{timeout:90000});
  if (chapterOnly) {
    await page.locator('#world-loading').waitFor({state:'hidden',timeout:90000});
    await page.evaluate(async()=>{
      const app=window.greywaterOutskirts;
      const {crossing,player,controls,siltbankStory,wildDogs}=app;
      function walk(x,z,tolerance=.31) {
        const steps=Math.max(1,Math.ceil(Math.hypot(player.x-x,player.z-z)/.18));
        for (let i=0;i<steps;i++) app.move((x-player.x)/(steps-i),(z-player.z)/(steps-i));
        if (Math.hypot(player.x-x,player.z-z)>tolerance) throw Error(`Stopped at ${player.x}, ${player.z} toward ${x}, ${z}`);
        app.sync();
      }
      window.walkChapter=walk;
      const [shore,ramp]=crossing.routes;
      shore.line.filter(p=>p.z<player.z&&p.z>=crossing.connector.z).forEach(p=>walk(p.x,p.z));
      walk(crossing.connector.x,crossing.connector.z);
      ramp.line.toReversed().slice(1).forEach(p=>walk(p.x,p.z));
      controls.setLook(Math.atan2(player.x-app.procession.positionX,player.z-3.3),.035);
      await Promise.all([siltbankStory.prefetch(),wildDogs.prepare()]);
    });
    await page.waitForFunction(()=>window.greywaterOutskirts.procession.group.visible);
    assert.equal(await page.evaluate(()=>window.greywaterOutskirts.procession.count),48);
    const first=await page.evaluate(()=>window.greywaterOutskirts.procession.positionX);
    await page.waitForFunction(x=>window.greywaterOutskirts.procession.positionX<x,first);
    assert.equal(await page.locator('#objective').textContent(),'Find the bridge lookout');
    const visor=page.locator('#visor-toggle');
    await page.keyboard.press('j');
    assert.equal(await visor.getAttribute('aria-pressed'),'true');
    if (shots) await page.screenshot({path:`${shots}/siltbank-visor.png`});
    await page.keyboard.press('j');
    assert.equal(await visor.getAttribute('aria-pressed'),'false');
    assert(await page.evaluate(()=>Boolean(window.greywaterOutskirts.procession.group.getObjectByName('The Listener · procession idol'))));
    if (shots) await page.screenshot({path:`${shots}/siltbank-procession.png`});
    const contact=await page.evaluate(()=>{
      const {player,crossing,procession,move,sync}=window.greywaterOutskirts;
      const saved={...player};
      const x=procession.positionX-7.45, z=3.19, y=crossing.drive(x,z);
      if (!Number.isFinite(y)) throw Error('The lead walker must be on the bridge deck.');
      Object.assign(player,{x:x+.9,y,z});
      sync();
      const onDeck=procession.blocks(x+.1,y,z,player);
      const belowBridge=procession.blocks(x+.1,y-2,z,player);
      move(-1.25,0);
      const separation=player.x-x;
      const before=player.x;
      move(.35,0);
      const retreat=player.x-before;
      const blocks=procession.blocks;
      // An older procession module can still be present in a cached build.
      procession.blocks=undefined;
      try {
        move(.1,0);
      } finally {
        procession.blocks=blocks;
      }
      Object.assign(player,saved);
      sync();
      return {onDeck,belowBridge,separation,retreat};
    });
    assert(contact.onDeck && !contact.belowBridge,JSON.stringify(contact));
    assert(contact.separation>.48 && contact.separation<.65 && contact.retreat>.23,JSON.stringify(contact));
    await page.evaluate(()=>{
      const app=window.greywaterOutskirts, walk=window.walkChapter;
      const junction=app.crossing.junction;
      app.crossing.routes[2].line.filter(p=>p.x<app.player.x && p.x>=junction.x)
        .toSorted((a,b)=>b.x-a.x).forEach(p=>walk(p.x,p.z));
      walk(273.7,-17.9);
    });
    await page.getByText('E · Talk to Morgan',{exact:true}).waitFor();
    const lookoutContact=await page.evaluate(()=>{
      const {player,siltbankStory,move}=window.greywaterOutskirts;
      const saved={...player}, at=siltbankStory.sites.ruth;
      move(at.x-player.x,at.z-player.z);
      const gap=Math.hypot(player.x-at.x,player.z-at.z);
      Object.assign(player,saved);
      return gap;
    });
    assert(lookoutContact>=.50 && lookoutContact<.64,`Morgan’s stop distance was ${lookoutContact}`);
    await page.keyboard.press('e');
    assert(await page.evaluate(()=>{
      const {scene}=window.greywaterOutskirts;
      const morgan=scene.getObjectByName('Morgan');
      return morgan?.visible && morgan.getObjectByName('Ruth_Weathered_Face')?.isMesh &&
        morgan.getObjectByName('Ruth_Utility_Coat')?.isMesh && !morgan.getObjectByName('Ruth’s storm hood') &&
        scene.getObjectByName('West pull-off · burning water stop') &&
        !scene.getObjectByName('Theo · Thief road boss');
    }));
    if (shots) await page.screenshot({path:`${shots}/siltbank-dialogue.png`});
    await page.getByRole('button',{name:'How do the water lines work?'}).click();
    await page.getByText(/valve on each bank/).waitFor();
    await page.getByRole('button',{name:'Back',exact:true}).click();
    await page.getByRole('button',{name:'Who was on the bridge?'}).click();
    await page.getByText(/Silent Brotherhood.*King’s toll/).waitFor();
    await page.getByRole('button',{name:'Back',exact:true}).click();
    await page.getByRole('button',{name:'I’ll get the water running'}).click();
    assert.equal(await page.evaluate(()=>window.greywaterOutskirts.journey.marks.siltbankAlly),undefined);
    await page.getByText('Claim Millrace works',{exact:true}).waitFor();
    {
      const useWorks=async(id,name,action)=>{
        await page.evaluate(id=>{
          const app=window.greywaterOutskirts;
          const {position}=app.reclamation.sites[id];
          window.walkChapter(app.player.x,-17);
          window.walkChapter(position.x,-17);
          window.walkChapter(position.x,position.z+.84);
        },id);
        await page.getByText(`E · ${name}`,{exact:true}).waitFor();
        await page.keyboard.press('e');
        await page.getByRole('button',{name:action,exact:true}).click();
      };
      await page.evaluate(()=>{
        const {position}=window.greywaterOutskirts.reclamation.sites.board;
        window.walkChapter(position.x,position.z+.84);
      });
      await page.getByText('E · Millrace works',{exact:true}).waitFor();
      await page.keyboard.press('e');
      await page.getByRole('button',{name:'Read the crew’s note'}).click();
      await page.getByRole('dialog',{name:'Note from the water crew'}).waitFor();
      await page.getByText('Follow the blue pipe',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Back to the board'}).click();
      await page.getByRole('button',{name:'Claim the works'}).click();
      await useWorks('valve','Water isolation valve','Shut isolation valve');
      const kits=await page.evaluate(()=>window.greywaterOutskirts.survival.state.parts);
      await useWorks('cabinet','Utility crew spares','Take two repair kits');
      await useWorks('leak','Split service line','Fit repair coupling');
      await useWorks('valve','Water isolation valve','Open isolation valve');
      await useWorks('tap','Water testing tap','Run the tap');
      await page.getByText('Rusty water sputters out.',{exact:true}).waitFor();
      await page.waitForFunction(()=>!window.greywaterOutskirts.reclamation.flushing);
      await useWorks('tap','Water testing tap','Check the test strip');
      await useWorks('panel','Local breaker cabinet','Fit fuse and close breaker');
      await page.getByText('Recover the missing survey ledger',{exact:true}).waitFor();
      assert(await page.evaluate(()=>{
        const lamp=window.greywaterOutskirts.scene.getObjectByName('Voss porch light');
        return lamp?.children.some(child=>child.isLight && child.intensity>0);
      }));
      await page.evaluate(()=>{
        const app=window.greywaterOutskirts;
        const tap=app.reclamation.sites.tap.position;
        window.walkChapter(tap.x,tap.z+.84);
        app.survival.state.water=2;
      });
      await page.getByText('E · Water testing tap',{exact:true}).waitFor();
      await page.keyboard.press('e');
      assert.equal(await page.evaluate(()=>window.greywaterOutskirts.survival.state.water),4);
      assert.equal(await page.evaluate(()=>window.greywaterOutskirts.survival.state.parts),kits);
      if (shots) await page.screenshot({path:`${shots}/siltbank-works.png`});
      const rations=await page.evaluate(()=>window.greywaterOutskirts.survival.state.food);
      await useWorks('barter','Millrace barter shelf','Trade a bottle for a ration');
      assert.equal(await page.evaluate(()=>window.greywaterOutskirts.survival.state.water),3);
      assert.equal(await page.evaluate(()=>window.greywaterOutskirts.survival.state.food),rations+1);
      const from=await page.evaluate(()=>{
        const game=window.greywaterOutskirts;
        const old={...game.player}, target=game.siltbankStory.deliveryObjective();
        for (let i=0;i<12;i++) {
          const angle=i*Math.PI/6;
          const x=target.x+Math.cos(angle)*.86,z=target.z+Math.sin(angle)*.86;
          const y=game.crossing.move(x,z,target.y);
          if (y===undefined || game.siltbankStory.nearby({x,y,z})?.label!=='Check the Voss delivery crate') continue;
          Object.assign(game.player,{x,y,z});
          game.sync();
          return old;
        }
        throw Error('The Voss crate has no walkable approach');
      });
      await page.getByText('E · Check the Voss delivery crate',{exact:true}).waitFor();
      await page.keyboard.press('e');
      await page.getByRole('button',{name:'Leave a filled bottle'}).click();
      assert(await page.evaluate(()=>{
        const game=window.greywaterOutskirts;
        return game.survival.state.water===2 && game.journey.marks.siltbankVossWater &&
          game.scene.getObjectByName('Voss water delivery').visible &&
          !game.siltbankStory.deliveryObjective();
      }));
      await page.evaluate(from=>{
        const game=window.greywaterOutskirts;
        Object.assign(game.player,from);
        game.sync();
      },from);
      await useWorks('board','Millrace works','Salvage yard offcuts');
      await page.evaluate(()=>{
        window.walkChapter(270,-17);
        window.walkChapter(258.5,-17);
        window.walkChapter(258.5,-21.5);
        window.greywaterOutskirts.controls.setLook(0,0);
      });
      await page.keyboard.press('h');
      await page.getByRole('button',{name:'Place Fire pit',exact:true}).click();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(()=>window.greywaterOutskirts.homestead.placingReason),'');
      await page.keyboard.press('h');
      await page.waitForFunction(()=>window.greywaterOutskirts.homestead.pieces.some(piece=>piece.kind==='firepit'));
      await page.keyboard.press('Escape');
    }

    await page.evaluate(()=>{
      window.walkChapter(258.5,-17);
      window.walkChapter(270,-17);
      window.walkChapter(273.7,-17.9);
    });
    await page.getByText('E · Talk to Morgan',{exact:true}).waitFor();
    await page.keyboard.press('e');
    await page.getByRole('button',{name:'Take the steel bar'}).click();
    assert(await page.evaluate(()=>{
      const {journey}=window.greywaterOutskirts;
      return journey.pack.includes('rod') && journey.equipped!=='rod';
    }));
    await page.getByText('Recover the missing survey ledger',{exact:true}).waitFor();
    await page.evaluate(()=>{
      const walk=window.walkChapter;
      walk(273.7,-16.4);
      walk(273.7,10);
      walk(263,17);
      walk(248.5,17);
      walk(248.5,21.5);
    });
    await page.getByText('E · Distract the dogs with food',{exact:true}).waitFor();
    assert(await page.evaluate(()=>{
      const {wildDogs,crossing}=window.greywaterOutskirts;
      const visible=wildDogs.pack.filter(dog=>dog.root.visible);
      return visible.length>0 && visible.every(({position:{x,y,z}})=>{
        const floor=crossing.ground(x,z);
        return Math.abs(y-((crossing.move(x,z,floor)??floor)+.022))<.045;
      });
    }), 'Wild dogs should sample the rendered crossing floor');
    const food=await page.evaluate(()=>window.greywaterOutskirts.survival.state.food);
    await page.keyboard.press('e');
    assert.equal(await page.evaluate(()=>window.greywaterOutskirts.survival.state.food),food-1);
    await page.evaluate(()=>{window.walkChapter(245.5,21.5);window.walkChapter(245.5,32.5);});
    await page.getByText('E · Search the survey lockbox',{exact:true}).waitFor();
    await page.keyboard.press('e');
    await page.getByRole('button',{name:'Take the ledger'}).click();
    await page.evaluate(()=>{
      const walk=window.walkChapter;
      walk(273.5,32.5); walk(273.5,-16.4); walk(273.7,-17.9);
    });
    await page.getByText('E · Talk to Morgan',{exact:true}).waitFor();
    await page.keyboard.press('e');
    await page.getByRole('button',{name:'Return the ledger'}).click();
    await page.getByText('Find Animal Control’s field radio',{exact:true}).waitFor();
    await page.reload();
    await page.locator('#world-loading').waitFor({state:'hidden',timeout:90000});
    assert.equal(await page.evaluate(()=>window.greywaterOutskirts.journey.marks.siltbankAlly),'ruth');
    assert.equal(await page.evaluate(()=>window.greywaterOutskirts.journey.marks.millraceStage),6);
    assert(await page.evaluate(()=>window.greywaterOutskirts.homestead.pieces.some(piece=>piece.kind==='firepit')));
    assert.equal(await page.evaluate(()=>window.greywaterOutskirts.journey.marks.millraceTraded),1);
    assert(await page.evaluate(()=>window.greywaterOutskirts.scene.getObjectByName('Voss water delivery').visible));
    assert(await page.evaluate(()=>window.greywaterOutskirts.scene.getObjectByName('Voss porch light')
      ?.children.some(child=>child.isLight && child.intensity>0)));
    assert.deepEqual(errors,[]);
    console.log('Procession, wild dogs, ledger, Morgan, Millrace repairs, barter, construction and campaign reload passed.');
    await browser.close();
    process.exit(0);
  }
  if (crossingOnly) {
    await page.locator('#world-loading').waitFor({state:'hidden',timeout:90000});
    await page.getByText('Find the bridge lookout',{exact:true}).waitFor();
    const ashVisible=()=>window.greywaterOutskirts.scene.getObjectByName('Falling ash').visible;
    await page.waitForFunction(ashVisible);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>!window.greywaterOutskirts.scene.getObjectByName('Falling ash').visible);
    await page.emulateMedia({reducedMotion:'no-preference'});
    if (shots) await page.screenshot({path:`${shots}/siltbank-opening.png`});
    const torch=await page.evaluate(async()=>{
      const app=window.greywaterOutskirts;
      const beam=app.scene.children.find(item=>item.isSpotLight);
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      for(let i=0;i<5;i++) await frame();
      const keys=()=>app.renderer.info.programs.map(program=>program.cacheKey).sort();
      const original=keys();
      const idle=[],toggles=[];
      for(let i=0;i<6;i++) {
        const before=await frame();
        idle.push(Math.round(await frame()-before));
      }
      for (let i=0;i<6;i++) {
        const before=await frame();
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF'}));
        const after=await frame();
        if (!beam.visible || Boolean(beam.intensity)!==(i%2===0)) throw Error('Flashlight light registration changed');
        const added=keys().filter(key=>!original.includes(key));
        if (added.length) throw Error(`Flashlight toggle compiled a new shader program: ${added.map(key=>key.slice(0,140)).join('; ')}`);
        toggles.push(Math.round(after-before));
      }
      return {idle,toggles};
    });
    console.log('Flashlight toggles kept the same shader programs. Frame intervals (ms):',torch);
    const path=await page.evaluate(()=>{
      const {crossing,land,player,move,sync}=window.greywaterOutskirts;
      function follow({x,z}) {
        const steps=Math.max(1,Math.ceil(Math.hypot(x-player.x,z-player.z)/.18));
        for (let i=0;i<steps;i++) move((x-player.x)/(steps-i),(z-player.z)/(steps-i));
        if (Math.hypot(x-player.x,z-player.z)>.3) throw Error(`Stopped at ${player.x}, ${player.z} before ${x}, ${z}`);
      }
      const start={...player};
      const [shore,ramp,sidewalk]=crossing.routes;
      const crossPark=crossing.routes[9].line;
      const loopPath=crossing.routes[7].line;
      const inland=crossing.routes[10].line;
      shore.line.filter(point=>point.z<start.z && point.z>crossPark[0].z).forEach(follow);
      crossPark.forEach(follow);
      loopPath.forEach(follow);
      const next=inland.findIndex(point=>point.z<player.z);
      inland.slice(next).forEach(follow);
      const back=crossPark.findIndex(point=>point.x<player.x);
      crossPark.slice(0,back).reverse().forEach(follow);
      shore.line.filter(point=>point.z<player.z && point.z>=crossing.connector.z).forEach(follow);
      follow(crossing.connector);
      const below=player.y;
      ramp.line.toReversed().slice(1).forEach(follow);
      const above=player.y;
      sidewalk.line.filter(point=>point.x<player.x).toSorted((a,b)=>b.x-a.x).forEach(follow);
      follow({x:239,z:-12});
      follow({x:233,z:0});
      const {x0,x1}=land.survey;
      follow({x:x0-2,z:0});
      function checkSeam(x,direction) {
        const start=x-direction*2;
        Object.assign(player,{x:start,z:0,y:crossing.drive(start,0)});
        sync();
        follow({x:x+direction*2,z:0});
        follow({x:start,z:0});
      }
      checkSeam(x0,-1);
      checkSeam(x1,1);
      const offset=crossing.root.position;
      let entrances=0;
      for (const home of crossing.homes) {
        if (!home.doorways.some(door=>door.approach && !door.garage)) throw Error('A house has no front entrance');
        for (const door of home.doorways) {
          if (!door.approach) continue;
          const point=(x,z)=>{const [px,pz]=home.world(x,z);return {x:px+offset.x,z:pz+offset.z};};
          const outside=point(door.approach.x,door.approach.z);
          Object.assign(player,{...outside,y:crossing.ground(outside.x,outside.z)});
          sync();
          follow(point(door.approach.x,door.z+.68));
          const action=window.greywaterOutskirts.nearby()?.surveyDoor;
          if (action?.door!==door || door.open) throw Error(`Could not reach the ${home.type} entrance at ${home.x}, ${home.z}`);
          window.greywaterOutskirts.interact();
          if (!door.open) throw Error('Door stayed closed');
          follow(point(door.x,door.z-.78));
          if (!crossing.inside(player)) throw Error('Room did not register as shelter');
          follow(outside);
          entrances++;
        }
      }
      return {start,below,above,homes:crossing.homes.length,entrances};
    });
    assert(path.above-path.below>2.5);
    assert(path.homes>30 && path.entrances>=path.homes);
    if (shots) {
      await page.evaluate(()=>{
        const {crossing,player,controls,sync}=window.greywaterOutskirts;
        const home=crossing.homes.find(home=>home.type==='century' && home.rooms.some(room=>room.kind==='porch'));
        const room=home.rooms.find(room=>room.kind==='room');
        const [x,z]=home.world((room.x0+room.x1)/2-.58,room.z1-1.48);
        Object.assign(player,{x:x+crossing.root.position.x,y:home.y+room.y1+crossing.root.position.y,z});
        controls.setLook(home.detail.parent.rotation.y-.93,-.25);
        sync();
      });
      await page.getByText('House · Ground floor',{exact:true}).waitFor();
      await page.screenshot({path:`${shots}/siltbank-interior.png`});
      await page.evaluate(()=>{
        const app=window.greywaterOutskirts;
        const {crossing,player,camera,controls,flare,scene,survival,sync}=app;
        Object.assign(player,crossing.junction);
        controls.setLook(Math.PI/2,-.40);
        survival.state.time=22;
        scene.fog.color.set('#040506');
        scene.environmentIntensity=.02;
        const origin=camera.position.clone().set(player.x,player.y+1.7,player.z);
        flare.fire(origin,origin.clone().set(-1,.55,0).normalize());
        flare.step(1.5,performance.now()/1000);
        flare.position.set(player.x-3.2,player.y+1.9,player.z+.55);
        sync();
      });
      await page.waitForFunction(()=>document.querySelector('#clock').textContent.startsWith('22:'));
      await page.screenshot({path:`${shots}/siltbank-pavement-flare.png`});
    }
    assert.deepEqual(errors,[]);
    console.log('Siltbank opening, river path, ramp, sidewalk and both two-way road connections passed.');
    console.log(`Walked through ${path.entrances} exterior doors across ${path.homes} surveyed homes.`);
    await browser.close();
    process.exit(0);
  }
  await page.getByRole('meter',{name:'Health'}).waitFor();
  await page.waitForFunction(()=>{
    const map=document.querySelector('#minimap'),ctx=map.getContext('2d');
    return ctx.getImageData(120,100,1,1).data[1]>20;
  });
  if (shots) await page.screenshot({path:`${shots}/approaching-cache.png`});
  await page.keyboard.press('m');
  await page.getByRole('button',{name:/Search the grocery stockroom/}).click();
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('#survey canvas'), data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    for(let i=0;i<data.length;i+=4) if(data[i]>=242 && data[i+1]>=195 && data[i+1]<=229 && data[i+2]<155) return true;
    return false;
  });
  await page.keyboard.press('m');
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, block=app.active.get('0,0');
    const {lot,building}=block.buildings.find(entry=>entry.lot.civic==='market');
    const front=-lot.depth/2, rack=block.field.access[0];
    function walk(x,z) {
      const dx=x-app.player.x,dz=z-app.player.z;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.25));
      for (let i=0;i<steps;i++) app.move(dx/steps,dz/steps);
      if (Math.hypot(x-app.player.x,z-app.player.z)>.26) throw Error(`Walk to ${x}, ${z} blocked at ${app.player.x}, ${app.player.z}`);
    }
    function go(x,z) {walk(lot.x+x*lot.side,lot.z+z*lot.side);}
    go(0,front-.85);
    app.interact();
    if (!building.doorOpen) throw Error('Grocery entrance stayed closed');
    go(0,lot.depth*.19+.95);
    go(0,(rack.z-lot.z)*lot.side);
    walk(rack.x,rack.z);
    const shelf=rack.sites[0].item.position;
    app.controls.setLook(Math.atan2(app.player.x-shelf.x,app.player.z-shelf.z),-.24);
    window.survivalOpening={app,walk,go,front,rack,lot};
  });
  await page.getByText('E · Search stockroom shelving',{exact:true}).waitFor();
  if (shots) await page.screenshot({path:`${shots}/market-stockroom.png`});
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Take Sealed tin of beans',exact:true}).waitFor();
  if (shots) await page.screenshot({path:`${shots}/provisions.png`});
  await page.getByRole('button',{name:'Eat Swollen tin of pork',exact:true}).click();
  assert(await page.evaluate(()=>window.greywaterOutskirts.survival.state.condition<85));
  await page.getByRole('button',{name:'Take all',exact:true}).click();
  assert(await page.evaluate(()=>{
    const pack=window.greywaterOutskirts.journey.pack;
    return ['beans','wood','water','dogFood','plank'].every(item=>pack.includes(item));
  }));
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByText(/Make camp and rest/).waitFor();
  await page.evaluate(()=>{
    const {app,walk,go,front,rack,lot}=window.survivalOpening;
    go(0,(rack.z-lot.z)*lot.side);
    go(0,front-1.4);
    walk(lot.x,3.2);
    walk(0,3.2);
    walk(0,19.5);
    walk(8.65,19.5);
    app.controls.setLook(Math.PI,-.20);
    app.sync();
  });
  await page.getByText('Press C to light a fire',{exact:true}).waitFor();
  await page.keyboard.press('c');
  await page.getByText('E · Campfire',{exact:true}).waitFor();
  if (shots) {
    await page.evaluate(()=>{
      const {app,walk}=window.survivalOpening;
      walk(8.65,18.14);
      app.controls.setLook(Math.PI,-.42);
    });
    await page.screenshot({path:`${shots}/loading-shelter.png`});
    await page.evaluate(()=>window.survivalOpening.walk(8.65,19.5));
  }
  await page.keyboard.press('e');
  const campSave=()=>page.evaluate(()=>Object.entries(localStorage).find(([key])=>key.endsWith(':camp') && key.includes('survival'))?.[1]).then(JSON.parse);
  await page.getByRole('button',{name:'Rest & Save',exact:true}).waitFor();
  await page.getByRole('button',{name:'Save',exact:true}).click();
  const beforeSleep=await campSave();
  assert(!beforeSleep.journey.marks.rest,'Saving at the fire should keep the current time and rest objective');
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Sleep & Save',exact:true}).click();
  const afterSleep=await campSave();
  assert(Math.abs(afterSleep.night*24+afterSleep.time-beforeSleep.night*24-beforeSleep.time-7)<.2);
  await page.getByText(/Survey the washed-out road/).waitFor();
  await page.reload();
  await page.waitForFunction(()=>window.greywaterOutskirts?.journey.marks.rest,undefined,{timeout:90000});
  assert(await page.evaluate(()=>Math.hypot(window.greywaterOutskirts.player.x-8.65,window.greywaterOutskirts.player.z-19.5)<.2));
  if (shots) {
    await page.evaluate(()=>{
      const app=window.greywaterOutskirts;
      const state=app.active.get('0,0');
      const {lot,building}=state.buildings.find(entry=>entry.lot.civic==='market');
      if (!building.root.getObjectByName('Storefront sign')) throw Error('Missing the mounted market sign');
      const x=lot.x,z=lot.z-lot.side*(lot.depth/2+6);
      Object.assign(app.player,{x,y:state.grid.at(x,z),z});
      app.controls.setLook(lot.side===1?Math.PI:0,.13);
      app.sync();
    });
    await page.screenshot({path:`${shots}/grocery-fascia.png`});
  }
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, x=app.land.washout.east+2.7,z=8.8;
    const desc=app.land.describe(Math.floor(x/64+.5),0);
    Object.assign(app.player,{x,y:app.land.height(desc,x,z),z});
    app.sync();
  });
  await page.getByText('E · Read the crossing notice',{exact:true}).waitFor();
  await page.keyboard.press('e');
  await page.getByRole('dialog',{name:'County road crew'}).waitFor();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByText(/Check the stranded service truck/).waitFor();
  if (process.argv.includes('--opening')) {
    assert.deepEqual(errors,[]);
    console.log('Grocery walk, stockroom choices, camp save and crossing notice passed.');
    await browser.close();
    process.exit(0);
  }
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, desc=app.land.describe(0,-2);
    Object.assign(app.player,{x:0,z:-116,y:app.land.grade(desc,0,-116)});
    app.sync();
  });
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    const cache=app.active.get('0,-2').supplies.find(site=>site.kind==='fuel');
    Object.assign(app.player,{x:cache.x,y:cache.y,z:cache.z-.84});
    app.sync();
  });
  await page.waitForFunction(()=>window.greywaterOutskirts.nearby()?.supply?.kind==='fuel');
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Take Fuel can',exact:true}).click();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByText(/Refuel the wagon/).waitFor();
  await page.evaluate(()=>window.greywaterOutskirts.prefetchInn());
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, {player,land}=app;
    const assert=(condition,message)=>{if(!condition) throw Error(message);};
    const [cx,cz]=land.innCell, desc=land.describe(cx,cz);
    function walk(x,z,label){
      const dx=x-player.x,dz=z-player.z;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/1.36));
      for(let j=0;j<steps;j++){
        app.move(dx/steps,dz/steps);
        app.sync();
        assert(app.active.size<=9,'Exceeded nine blocks');
      }
      assert(Math.hypot(player.x-x,player.z-z)<.10,
        `${label}: wanted ${x},${z}; got ${player.x},${player.z}, y=${player.y}`);
    }
    Object.assign(player,{x:desc.ox,z:desc.oz+25,y:land.grade(desc,desc.ox,desc.oz+25)});
    app.sync();
    const site=app.active.get(`${cx},${cz}`);
    assert(site?.inn,'The original Heartland scene did not load');
    assert(!site.settings.heartland,'The Inn was named before approaching it');
    const inn=site.inn;
    const local=(x,z,y=0)=>Object.assign(player,{x:inn.origin.x+x,z:inn.origin.z+z,y:inn.origin.y+y});
    function follow(points,label){
      for(const [x,z] of points) walk(inn.origin.x+x,inn.origin.z+z,label);
    }
    window.survivalCheck={app,site,inn,local,follow,assert};
    local(-2,11.1);
    inn.update(.65,player,18);
    follow([[-2,8.50]],'Canonical automatic front door');
  });
  await page.waitForFunction(()=>window.greywaterOutskirts.guest.discovered,undefined,{timeout:30000});
  await page.evaluate(()=>{
    const {app}=window.survivalCheck;
    const {car,player}=app;
    Object.assign(player,{x:car.x+.91,y:car.y,z:car.z});
  });
  await page.keyboard.press('t');
  await page.waitForFunction(()=>window.greywaterOutskirts.journey.marks.refuel);
  await page.evaluate(()=>{
    const {app,inn,local}=window.survivalCheck;
    local(1,4.8);
    app.nearby();
    local(8.32,-2.67);
    const cordBounds=[];
    inn.root.traverse(object=>{
      if (object.name!=='Lamp cord' || !object.geometry.attributes.position) return;
      object.geometry.computeBoundingBox();
      cordBounds.push(object.geometry.boundingBox);
    });
    if (!cordBounds.length || cordBounds.some(box=>box.min.z<-12 || box.max.z>12 || box.min.y<-.14 || box.max.y>6.5)) {
      throw Error('Lamp cords left the Inn’s local coordinate space');
    }
    if (!app.nearby()?.innLift) throw Error('The cab controls were unreachable');
  });
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'2 · Guest rooms'}).click();
  await page.waitForFunction(()=>{
    const {app,inn}=window.survivalCheck;
    return inn.cab.floor===1 && inn.cab.doors>.84 && Math.abs(app.player.y-inn.origin.y-3.2)<.08;
  },undefined,{timeout:25000});
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'1 · Lobby'}).click();
  await page.waitForFunction(()=>{
    const {app,inn}=window.survivalCheck;
    return inn.cab.floor===0 && inn.cab.doors>.84 && Math.abs(app.player.y-inn.origin.y)<.08;
  },undefined,{timeout:25000});
  await page.evaluate(()=>{
    const {app,inn,follow}=window.survivalCheck;
    follow([[7.75,-2.67],[7.75,.04]],'Exit the lift into the lobby');
    if (inn.aboard(inn.localPoint(app.player.x,app.player.z,app.player.y))) throw Error('Cab doors did not release the player');
  });
  await page.evaluate(()=>{
    const {app,site,inn,local,follow,assert}=window.survivalCheck;
    assert(site.settings.heartland,'Discovery did not record in the map');
    local(-7.55,-1.45);
    app.interact();
    assert(app.guest.key,'Front desk did not issue the Room 212 key');

    local(10.1,-1.49);
    follow([[10.1,-7.04],[11.38,-7.04],[11.38,-.47]],'Original stairwell');
    assert(Math.abs(app.player.y-inn.origin.y-3.2)<.075,'Stairwell did not reach the original second floor');
    follow([[12.88,-.36],[12.88,.29]],'Room 212 corridor');
    app.interact();
    inn.update(1.1,app.player,18);
    follow([[12.88,1.86]],'Room key unlocked the original door');
    local(15.1,6.65,3.212);
    app.survival.state.warmth=26;
    app.survival.state.radiation=54;
    app.interact();
    assert(app.guest.slept && app.survival.state.time<8 && app.survival.state.warmth===100 &&
      app.survival.state.radiation===12,'Room 212 did not advance time and restore the traveler');
    local(3.4,-7.35);
    app.interact();
    assert(app.survival.state.water===4 && app.survival.state.thirst===100,'Inn water did not refill bottles');
  });
  if (process.env.GREYWATER_SURVIVAL_SHOT) {
    await page.evaluate(()=>{
      const {app,local}=window.survivalCheck;
      local(-.6,4.50);
      app.controls.setLook(.78,-.03);
    });
    await page.screenshot({path:`${process.env.GREYWATER_SURVIVAL_SHOT}/heartland.png`});
    await page.evaluate(()=>{
      const {app,local}=window.survivalCheck;
      local(-2,28);
      app.controls.setLook(0,-.03);
    });
    await page.screenshot({path:`${process.env.GREYWATER_SURVIVAL_SHOT}/approach.png`});
  }
  await page.evaluate(()=>{
    const {app,assert}=window.survivalCheck;
    const {car,player}=app;
    Object.assign(player,{x:car.x+.91,y:car.y,z:car.z});
    app.interact();
    assert(car.seated,'Could not get into the wagon');
    const left=car.z, gas=car.fuel;
    for (let i=0;i<90;i++) {
      app.drive(.05,1,0);
      app.sync();
    }
    assert(car.z-left>19 && car.fuel<gas,'Wagon could not leave the parking lot onto the road');
    car.fuel=.003;
    for (let i=0;i<235;i++) {
      app.drive(.05,1,0);
      app.sync();
    }
    assert(car.fuel===0 && car.speed===0,'Wagon continued under power after running out of gas');
    app.interact();
    assert(!car.seated && Math.hypot(player.x-car.x,player.z-car.z)>1.25,'Could not return to walking');
  });
  await page.reload();
  await page.waitForFunction(()=>window.greywaterOutskirts,undefined,{timeout:90000});
  const persisted=await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    return {discovered:app.guest.discovered,key:app.guest.key,water:app.survival.state.water,fuel:app.car?.fuel};
  });
  assert.deepEqual(persisted,{discovered:true,key:true,water:4,fuel:0});
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts, x=app.land.washout.x+12,z=-16;
    const cx=Math.floor(x/64+.5),desc=app.land.describe(cx,0);
    Object.assign(app.player,{x,z,y:app.land.height(desc,x,z)});
    app.sync();
  });
  await page.getByText('Black static · Move away',{exact:true}).waitFor();
  await page.waitForFunction(()=>window.greywaterOutskirts.survival.state.radiation>13);
  assert.deepEqual(errors,[]);
  console.log('Browser yellow objective marker, food choices, camp saves, wagon refueling, anomaly exposure, and Heartland recovery passed.');
} finally { await browser.close(); }
