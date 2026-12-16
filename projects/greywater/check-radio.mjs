import assert from 'node:assert/strict';

const fallback=new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs',import.meta.url);
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??fallback.href);
const browser=await chromium.launch({executablePath:process.env.CHROME??'/usr/bin/google-chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:1110,height:725}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if (message.type()==='error') errors.push(message.text());});
  await page.addInitScript(()=>{
    window.startedAudio=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function (...args) {
      if (this.buffer) window.startedAudio.push(this.buffer.duration);
      return start.apply(this,args);
    };
  });
  const origin=process.env.GREYWATER_URL??'http://127.0.0.1:8094/projects/greywater/infinite.html';
  await page.goto(origin+'?check&seed=1907&start=town');
  await page.waitForFunction(()=>window.greywaterOutskirts?.utilities,{},{timeout:90000});
  await page.locator('#world-loading').waitFor({state:'hidden',timeout:90000});
  await page.keyboard.press('f');
  assert(await page.evaluate(()=>window.greywaterOutskirts.flashlight));
  await page.keyboard.press('f');
  assert(await page.evaluate(()=>!window.greywaterOutskirts.flashlight));
  await page.keyboard.press('Tab');
  await page.getByRole('dialog',{name:'Backpack'}).waitFor();
  await page.keyboard.press('Escape');
  await page.mouse.click(560,363);
  await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    function block(x,z) {
      const cx=Math.floor((x+32)/64),cz=Math.floor((z+32)/64);
      Object.assign(app.player,{x,z,y:app.land.grade(app.land.describe(cx,cz),x,z)});
      app.sync();
      return app.active.get(`${cx},${cz}`);
    }
    function walk(x,z) {
      const dx=x-app.player.x,dz=z-app.player.z, n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.11));
      for (let i=0;i<n;i++) app.move(dx/n,dz/n);
      if(Math.hypot(app.player.x-x,app.player.z-z)>.26) throw Error('Walk blocked at '+JSON.stringify(app.player));
    }
    const area=block(0,38), kennel=area.buildings.find(entry=>entry.lot.civic==='kennel');
    if (!kennel) throw Error('Animal control missing');
    const {lot,base,building}=kennel;
    function at(x,z) {Object.assign(app.player,{x:lot.x+x,y:base,z:lot.z+z});app.sync();}
    function useFixture(kind,id) {
      const spec=app.utilities.plan.fixtures.find(p=>p.kind===kind&&p.id===id);
      const district=block(spec.x,spec.z);
      const fixture=district.service.hardware.find(p=>p.kind===kind&&p.id===id);
      for (const [x,z] of [[.78,0],[-.78,0],[0,.78],[0,-.78]]) {
        Object.assign(app.player,{x:fixture.x+x,y:fixture.y,z:fixture.z+z});
        if (app.nearby()?.utility?.id===id) {app.interact();return;}
      }
      throw Error('Could not reach '+id);
    }
    function tower(town) {
      const district=block(town.cx*64,town.cz*64);
      const {tower}=district.buildings.find(entry=>entry.tower);
      Object.assign(app.player,{x:tower.x,y:tower.y,z:tower.z});
      app.sync();
      return tower;
    }
    window.radioCheck={app,area,lot,base,building,at,walk,block,useFixture,tower};
    at(0,-lot.depth/2-.87);
    app.interact();
    if (!building.doorOpen) throw Error('Exterior door did not open');
    walk(lot.x,lot.z-.84);
    walk(lot.x+2.18,lot.z-.43);
    app.controls.setLook(Math.PI,-.48);
  });
  await page.waitForFunction(()=>window.radioCheck.app.dogs.guide?.root.visible,undefined,{timeout:20000});
  const shots=process.argv.find(arg=>arg.startsWith('--shots='))?.slice(8)??process.env.GREYWATER_RADIO_SHOTS;
  if (shots) {
    const pose=await page.evaluate(async()=>{
      const {Box3,Vector3}=await import('/node_modules/three/build/three.module.js');
      const {at,app,lot}=window.radioCheck;
      const animal=app.dogs.guide;
      const size=new Box3().setFromBufferAttribute(animal.root.userData.animal.render.geometry.attributes.position).getSize(new Vector3());
      at(.09,1.45);
      app.controls.setLook(Math.atan2(lot.x+.09-animal.position.x,lot.z+1.45-animal.position.z),-.49);
      return size.toArray();
    });
    assert(pose[0]>.10 && pose[1]>.35 && pose[2]>.40,`Dog model has an invalid pose: ${pose}`);
    await page.keyboard.press('f');
    await page.screenshot({path:`${shots}/kennel.png`});
    await page.keyboard.press('f');
    await page.evaluate(()=>window.radioCheck.at(2.18,-.43));
  }
  await page.keyboard.press('e');
  assert(await page.evaluate(()=>!window.radioCheck.app.journey.marks.dogFreed));
  await page.evaluate(()=>{
    const {lot,walk,app}=window.radioCheck;
    walk(lot.x-1.45,lot.z-.67);
    if (!app.nearby()?.radio) throw Error('Field radio not reachable');
  });
  await page.keyboard.press('e');
  assert(await page.evaluate(()=>window.radioCheck.app.journey.slots[0]==='radio'));
  await page.evaluate(()=>{const {lot,walk}=window.radioCheck;walk(lot.x-1.48,lot.z+1.26);});
  await page.keyboard.press('e');
  await page.getByRole('button',{name:'Take all'}).click();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.keyboard.press('Tab');
  await page.getByLabel('Quick slot for Baseball bat').selectOption('1');
  await page.keyboard.press('Escape');
  await page.keyboard.press('2');
  assert(await page.evaluate(()=>window.radioCheck.app.journey.equipped==='bat'));
  await page.mouse.move(550,350);
  await page.mouse.wheel(0,160);
  await page.waitForFunction(()=>window.radioCheck.app.journey.equipped==='radio');
  await page.mouse.click(550,350);
  await page.evaluate(()=>{
    const {app}=window.radioCheck;
    if (document.pointerLockElement!==app.renderer.domElement) return app.controls.lock();
  });
  await page.mouse.click(550,350);
  await page.getByRole('dialog',{name:'Field radio'}).waitFor();
  await page.getByText('Static.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Listen',exact:true}).count(),0);
  await page.getByRole('button',{name:'Extend antenna'}).click();
  await page.getByRole('button',{name:'Retract antenna'}).waitFor();
  const dial=await page.getByRole('slider',{name:'Tuning dial'}).boundingBox();
  await page.mouse.move(dial.x+dial.width/2,dial.y+dial.height/2);
  await page.mouse.down();
  await page.mouse.move(dial.x+dial.width/2+96,dial.y+dial.height/2,{steps:24});
  await page.mouse.up();
  await page.getByText(/Any station, this is County Base Four/).waitFor();
  await page.waitForFunction(()=>window.startedAudio.some(duration=>duration>10&&duration<12));
  if (shots) await page.screenshot({path:`${shots}/receiver.png`});
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.evaluate(()=>{
    const {lot,walk}=window.radioCheck;
    walk(lot.x,lot.z-.43);
    walk(lot.x+2.18,lot.z-.43);
  });
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.radioCheck.app.journey.marks.dogFreed);
  await page.waitForFunction(()=>window.radioCheck.app.journey.marks.dogEscaped,undefined,{timeout:45000});
  await page.evaluate(()=>{
    const {lot,at,app}=window.radioCheck;
    at(1.62,-lot.depth/2-1.1);
    if (!app.nearby()?.dog) throw Error('Dog did not wait outside');
    app.controls.setLook(0,-.21);
    app.interact();
  });
  assert(await page.evaluate(()=>window.radioCheck.app.journey.marks.dogAdopted));
  await page.keyboard.press('2');
  await page.waitForFunction(()=>window.radioCheck.app.dogs.enemies.some(enemy=>enemy.root.visible));
  assert(await page.evaluate(async()=>{
    const {Box3,Vector3}=await import('/node_modules/three/build/three.module.js');
    return window.radioCheck.app.dogs.enemies.every(enemy=>{
      const {animal}=enemy.root.userData;
      // GPU skinning moves the body out of its bind-pose Box3. Check its model
      // scale and its live position separately from translated eye meshes.
      const size=new Box3().setFromBufferAttribute(animal.render.geometry.attributes.position).getSize(new Vector3());
      return size.y>.55 && size.y<1.4 && size.z>1 && size.z<2 &&
        Math.hypot(animal.position.x-enemy.position.x,animal.position.z-enemy.position.z)<.15;
    });
  }),'Both wolves must render at animal scale');
  if (shots) await page.screenshot({path:`${shots}/rescue-yard.png`});
  await page.evaluate(()=>{
    const {app}=window.radioCheck;
    const enemy=app.dogs.enemies[0], position=enemy.position;
    Object.assign(app.player,{x:position.x+.92,y:position.y,z:position.z});
    app.sync();
    app.controls.setLook(Math.PI/2,Math.atan2(-1.11,.92));
  });
  if (shots) await page.screenshot({path:`${shots}/wolf.png`});
  await page.keyboard.press('x');
  await page.waitForFunction(()=>window.radioCheck.app.dogs.enemies[0].hp<3);
  await page.evaluate(()=>{
    const {app,tower,useFixture,block}=window.radioCheck;
    const [east,west]=app.utilities.plan.towns;
    tower(east);
    app.interact();
    if(!document.querySelector('#survey').hidden) throw Error('Unpressurized tower enabled travel');
    const yard=block(-27.1,72.93), pump=yard.field.pump;
    Object.assign(app.player,{x:pump.x,y:pump.y,z:pump.z-.75});
    app.interact();
    if(!app.journey.marks.yardSupplies) throw Error('Reserve service kits missing');
    useFixture('crossover',east.id);
    useFixture('break','river');
    useFixture('crossover',east.id);
    useFixture('crossover',west.id);
    block(pump.x,pump.z);
    Object.assign(app.player,{x:pump.x,y:pump.y,z:pump.z-.75});
    app.interact();
    if(!app.utilities.reserveFlow()||app.utilities.live('greywater')) throw Error('Water was not restored independently of power');
    tower(west);
    app.interact();
  });
  await page.getByRole('button',{name:'Greywater Water Tower',exact:true}).click();
  await page.waitForFunction(()=>window.radioCheck.app.player.x>0 && document.querySelector('#survey').hidden);
  await page.evaluate(()=>{
    const {app,block}=window.radioCheck;
    const [,west]=app.utilities.plan.towns;
    const district=block(west.cx*64,west.cz*64);
    const {lot,base}=district.buildings.find(row=>row.lot.civic==='school');
    Object.assign(app.player,{x:lot.x,y:base,z:lot.z-lot.side*(lot.depth/2+.9)});
    app.sync();
  });
  await page.keyboard.press('1');
  await page.mouse.click(550,350);
  if (!await page.locator('#receiver').isVisible()) await page.mouse.click(550,350);
  await page.getByText(/I left this on repeat/).waitFor();
  await page.waitForFunction(()=>window.startedAudio.some(duration=>duration>8&&duration<9));
  await page.reload();
  await page.waitForFunction(()=>window.greywaterOutskirts?.journey.marks.dogAdopted,undefined,{timeout:90000});
  assert(await page.evaluate(()=>{
    const app=window.greywaterOutskirts;
    return app.journey.marks.schoolSignal && app.journey.radio.antenna && app.journey.slots[0]==='radio' && app.journey.slots[1]==='bat' &&
      app.utilities.reserveFlow() && app.discoveredTowers.size===2;
  }));
  const hardware=await page.evaluate(()=>{
    const block=window.greywaterOutskirts.active.get('0,0');
    return Boolean(block.root.getObjectByName('County feeder switchboard')&&block.root.getObjectByName('Cast-iron streetlamp'));
  });
  assert(hardware,'The switchboard and streetlamp should both stream into Greywater');
  assert.deepEqual(errors,[]);
  console.log('Backpack, flashlight, quick slots, locked kennel, radio transmission, wolf hit, reserve pressure, tower travel and reload passed.');
} finally {await browser.close();}
