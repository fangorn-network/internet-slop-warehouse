import assert from 'node:assert/strict';
import { createLandscape } from './outskirts-land.js';
import { createUtilities, utilityPlan } from './outskirts-utilities.js';

const plan = utilityPlan(createLandscape(1907));
const at = (kind,id)=>plan.fixtures.find(fixture=>fixture.kind===kind && fixture.id===id);
const boards = ['main','tie','west'].map(id=>at('breaker',id));
const low = at('break','greywater/low'), high = at('break','greywater/high');
const valve = at('valve',low.id), river = at('break','river');
const controls = ['greywater','westbank'].map(id=>at('crossover',id));
const fresh = ()=>createUtilities(plan);

for (const seed of [0,1,17,112,1907,4622,7109,9021,12000,18425]) {
  const land=createLandscape(seed);
  const design=utilityPlan(land);
  assert.deepEqual(design.fixtures,utilityPlan(createLandscape(seed)).fixtures);
  assert.equal(new Set(design.fixtures.map(f=>`${f.kind}/${f.id}`)).size,design.fixtures.length);
  for (const fixture of design.fixtures) assert(design.byBlock.get(fixture.key).includes(fixture));
  assert.equal(design.lines.filter(line=>line.id==='river').length,1);
}

const grid = fresh();
const annex = at('breaker','annex');
const spur = fresh();
assert(spur.fuseNeeded(annex) && !spur.live('annex-bus'));
spur.use(annex);
assert(!spur.isOn(annex),'A blown fuse closed the branch');
assert(spur.replaceFuse(annex) && !spur.live('annex-bus'));
spur.use(annex);
assert(spur.live('annex-bus') && createUtilities(plan,spur.snapshot()).live('annex-bus'));
spur.use(boards[0]);
assert(!spur.live('annex-bus'),'Annex remained powered after county feeder opened');
assert(grid.live('greywater') && grid.live('westbank'));
grid.use(boards[1]);
assert(grid.live('greywater') && !grid.live('westbank'));
grid.advance(16);
assert(grid.service('westbank').tank<1 && grid.service('westbank').low>0);
grid.use(boards[0]);
assert(!grid.live('greywater') && !grid.live('westbank'));
grid.use(boards[0]);
grid.use(boards[1]);
grid.use(boards[2]);
assert(grid.live('greywater') && !grid.live('westbank'));
grid.use(boards[2]);
grid.advance(20);
assert.equal(grid.service('westbank').tank,1);

const one = fresh(), both = fresh();
one.use(low);
both.use(low);
both.use(high);
both.advance(16);
one.advance(16);
assert(both.service('greywater').tank<one.service('greywater').tank);
assert(both.service('greywater').high<.07 && both.service('greywater').low>.20);
assert.equal(both.service('westbank').tank,1);
assert(both.wet(low.id)>0);
const activeSave=both.snapshot(), reloaded=createUtilities(plan,activeSave);
assert.deepEqual(reloaded.snapshot(),activeSave);
assert(both.use(low).includes('Isolate'));
both.use(valve);
assert.equal(both.flow(low.id),0);
assert(both.use(low).includes('patched'));
both.use(valve);
assert(!both.isBroken(low.id));
both.advance(23);
assert(both.wet(low.id)<.01 && both.service('greywater').tank>activeSave.tanks.greywater/34);

const crossing = fresh();
crossing.use(boards[2]);
crossing.advance(50);
const withoutTie = crossing.service('westbank').tank;
crossing.use(controls[1]);
crossing.advance(50);
assert(crossing.service('westbank').tank>withoutTie,'Eastern reservoir failed to feed the powerless town');
crossing.use(river);
crossing.advance(9);
assert(crossing.flow('river')>0);
assert(crossing.use(river).includes('both'));
crossing.use(controls[0]);
assert(crossing.flow('river')>0,'One remaining open feed should keep the damaged pipe leaking');
crossing.use(controls[1]);
assert.equal(crossing.flow('river'),0);
assert(crossing.use(river).includes('patched'));

const steps = fresh(), continuous = fresh();
for (const net of [steps,continuous]) net.use(high);
for (let n=0;n<200;n++) steps.advance(.0375);
continuous.advance(7.5);
assert.deepEqual(steps.snapshot(),continuous.snapshot());
console.log('Utility topology, isolation, cumulative pressure loss, cross-feed, outage recovery, and save replay passed.');

if (!process.argv.includes('--browser')) process.exit(0);
const fallback = new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs',import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? fallback.href);
const browser = await chromium.launch({executablePath:process.env.CHROME ?? '/usr/bin/google-chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const base = process.env.GREYWATER_URL ?? 'http://127.0.0.1:8094/projects/greywater/infinite.html';
try {
  const page = await browser.newPage({viewport:{width:1030,height:680}});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if (message.type()==='error') errors.push(message.text());});
  const url=`${base}?check&seed=1907&start=town`;
  await page.goto(url);
  await page.waitForFunction(()=>window.greywaterOutskirts?.utilities,undefined,{timeout:90000});
  await page.evaluate(()=>window.greywaterOutskirts.prefetch());
  await page.evaluate(async ()=>{
    const app=window.greywaterOutskirts, net=app.utilities;
    const require = (condition,message)=>{if (!condition) throw Error(message);};
    function go(kind,id) {
      const spec=net.plan.fixtures.find(fixture=>fixture.kind===kind && fixture.id===id);
      const [cx,cz]=spec.key.split(',').map(Number);
      Object.assign(app.player,{x:cx*64,z:cz*64,y:0});
      app.sync();
      const state=app.active.get(spec.key);
      const fixture=state.service.hardware.find(fixture=>fixture.kind===kind && fixture.id===id);
      for (const [dx,dz] of [[.76,0],[-.76,0],[0,.76],[0,-.76]]) {
        Object.assign(app.player,{x:fixture.x+dx,y:fixture.y,z:fixture.z+dz});
        const hit=app.nearby()?.utility;
        if (hit?.kind===kind && hit.id===id) return {fixture,state};
      }
      throw Error(`Could not reach ${kind} ${id}`);
    }
    function use(kind,id) {
      const where=go(kind,id);
      app.interact();
      where.state.service.apply(1.25);
      return where;
    }
    window.utilityCheck={go,use,require};

    require(!net.live('greywater')&&!net.live('westbank'),'The grid should start offline');
    for (const id of ['main','tie','west']) use('breaker',id);
    app.survival.state.parts=2;

    const wet=use('break','greywater/low');
    use('break','greywater/high');
    app.advanceUtilities(16);
    wet.state.service.apply(1.25);
    const spray=wet.state.root.getObjectByName('Water spray · greywater/low');
    const puddle=wet.state.root.getObjectByName('Runoff · greywater/low');
    require(spray.visible && puddle.material.opacity>.05,'Rupture did not render spray and runoff');
    require(net.service('greywater').high<.08,'Upland pressure did not collapse');
    use('tap','greywater/high');
    require(/sputters|dry/.test(document.querySelector('#status').textContent),'Tap did not report low pressure');
    use('valve','greywater/low');
    require(!spray.visible && net.flow('greywater/low')===0,'Isolated branch kept spraying');
    use('break','greywater/low');
    use('valve','greywater/low');

    const west=use('breaker','west');
    require(!net.service('westbank').power && net.service('greywater').power,'Wrong town lost power');
    require(!app.active.has('0,0'),'Expected Greywater to unload');
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    require(west.state.lamp.emissiveIntensity<.05 && west.state.rooms.emissiveIntensity<.05,
      'West street or room lights stayed on after opening the breaker');
    document.querySelector('#map-toggle').click();
    document.querySelector('#utility-toggle').click();
    const summary=document.querySelector('#utility-status');
    require(!summary.hidden && summary.textContent.includes('Greywater') && summary.textContent.includes('Power off'),
      'Map did not display the known utility networks');
    document.querySelector('#map-toggle').click();

    const bridge=net.isBroken('river')?go('break','river'):use('break','river');
    bridge.state.service.apply(1.25);
    require(bridge.state.root.getObjectByName('Water spray · river').visible,'River main did not spray');
    use('crossover','greywater');
    require(net.flow('river')===0,'River supply still ran after isolation');
    use('break','river');
    require(!net.isBroken('river'),'River main could not be patched');
    go('breaker','main');
    require(net.isBroken('greywater/high'),'Returning to Greywater reset the damaged main');
  });
  await page.reload();
  await page.waitForFunction(()=>window.greywaterOutskirts?.utilities,undefined,{timeout:90000});
  const saved = await page.evaluate(()=>{
    const net=window.greywaterOutskirts.utilities;
    return {high:net.isBroken('greywater/high'),power:net.service('westbank').power,river:net.isBroken('river')};
  });
  assert.deepEqual(saved,{high:true,power:false,river:false});
  assert.deepEqual(errors,[]);
  console.log('Browser controls, tap pressure, runoff, map overlay, unloading, and reload persistence passed.');
} finally {
  await browser.close();
}
