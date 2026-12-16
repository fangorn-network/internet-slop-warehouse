import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { furniture, kitchen, rooms } from './home-plan.js';
import { requiredFixtures } from './home-quality.js';
import { homeStyle } from './home-style.js';
import { townPlan } from './plan.js';

const fallback = new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs', import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? fallback.href);
const root = resolve(import.meta.dirname, '../..');
const mime = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary' };

for (let seed = 0; seed < 100; seed++) {
  const lots = townPlan(seed);
  assert.equal(lots.length, 22);
  assert.equal(new Set(lots.map(lot => lot.id)).size, 22);
  const homes=lots.filter(lot=>lot.residential);
  assert.equal(new Set(homes.map(lot=>lot.seed)).size,homes.length);
  assert.equal(new Set(homes.map(lot=>lot.architecture)).size,3);
  assert.equal(new Set(homes.map(lot=>JSON.stringify(homeStyle(lot.seed)))).size,homes.length);
  for(const home of homes)assert.deepEqual(homeStyle(home.seed),homeStyle(home.seed));
}

for(const [id,placement] of Object.entries(furniture)) {
  const room=rooms.find(room=>room.name===placement.room);
  assert(room&&placement.role,`${id} needs a room and purpose`);
  const [x,z]=placement.at,[w,d]=placement.fit,[x0,z0,x1,z1]=room.bounds;
  assert(x-w/2>=x0&&x+w/2<=x1&&z-d/2>=z0&&z+d/2<=z1,`${id} extends beyond its room`);
}
assert(kitchen.backRun.fridge[0]-(kitchen.westRun.x+.35)>kitchen.minimumAisle);

const server = createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/__greywater_frame') {
    return response.writeHead(200, { 'content-type': 'text/html' }).end(
      '<style>body{margin:0}iframe{width:100vw;height:100vh;border:0}</style><iframe title="Greywater" sandbox="allow-scripts allow-pointer-lock" src="/projects/greywater/index.html?check"></iframe>',
    );
  }
  if (pathname === '/favicon.ico') return response.writeHead(204).end();
  const path = resolve(root, '.' + pathname);
  if (!path.startsWith(root + sep)) return response.writeHead(403).end();
  try {
    const body = await readFile(path);
    response.writeHead(200, { 'content-type': mime[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 620 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  for (const seed of [39, 84]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/projects/greywater/index.html?check&seed=${seed}`);
    await page.waitForFunction(() => window.greywater);
    await page.keyboard.press('KeyM');
    assert(await page.locator('#map').isVisible());
    await page.keyboard.press('KeyM');
    assert(await page.locator('#map').isHidden());
    const result = await page.evaluate(fixtureNames => {
      const { buildings, move, cars } = window.greywater;
      for (const car of cars) {
        if (Math.abs(car.z) - car.halfWidth < 3 || Math.abs(car.z) + car.halfWidth > 5.1) {
          throw Error('Parked vehicle straddles a curb or travel lane');
        }
      }
      let homes=0,colonials=0;
      for (const building of buildings) {
        const { lot } = building;
        const { side, depth } = lot;
        const front = lot.z - side * depth / 2;
        const doorX = lot.x + (lot.kind === 'post' ? -.19 * lot.width * side : 0);
        const player = { x: doorX, z: front - side * 2 };
        const advance = metres => move(player, 0, side * metres);
        advance(4.5);
        if ((player.z - front) * side > -.20) throw Error(`${lot.id} leaked through the closed door`);
        const local = { x: (player.x - lot.x) * side, z: (player.z - lot.z) * side };
        if (!building.interact(local)) throw Error(`${lot.id} cannot open from the sidewalk`);
        advance(2);
        if ((player.z - front) * side < 1.1) throw Error(`${lot.id} cannot enter`);
        move(player, lot.x - player.x, 0);
        advance(depth * .7);
        if ((player.z - lot.z) * side < 1) throw Error(`${lot.id} rear room is unreachable`);
        if(lot.residential){
          homes++;
          for(const name of fixtureNames)if(!building.root.getObjectByName(name))throw Error(lot.id+' missing fixture '+name);
          if(building.items.length!==4||building.switchesAt.length!==6||!building.mirror.isReflector)throw Error(lot.id+' missing home features');
          const walk=(tx,tz)=>{
            move(player,lot.x+tx*side-player.x,0);
            move(player,0,lot.z+tz*side-player.z);
          };
          const local=()=>({x:(player.x-lot.x)*side,z:(player.z-lot.z)*side});
          for(const [doorZ,room] of [[-2.99,'Bedroom'],[.86,'Bathroom'],[3.67,'Utility room']]){
            walk(.16,doorZ);
            if(!building.interact(local()))throw Error(lot.id+' could not open '+room);
            walk(1.64,doorZ);
            const p=local();
            if(building.roomAt(p.x,p.z)!==room)throw Error(lot.id+' cannot reach '+room);
            walk(.12,doorZ);
          }
          if(building.twoStory){
            colonials++;
            walk(.10,-.66);
            walk(-.79,-.66);
            walk(-.79,5.20);
            if(Math.abs(player.floorY-building.upperFloor)>.02)throw Error(lot.id+' stairs did not reach the upper floor '+JSON.stringify(player));
            walk(1.36,5.20);
            walk(1.36,2.83);
            const p=local();
            if(building.roomAt(p.x,p.z,player.floorY)!=='Upstairs')throw Error(lot.id+' second floor unreachable');
            walk(1.36,5.20);
            walk(-.79,5.20);
            walk(-.79,-.68);
            if(Math.abs(player.floorY-.28)>.03)throw Error(lot.id+' stairs did not return to the ground floor '+JSON.stringify(player));
          }
        }
      }
      const crossing = { x: 27, z: 0 }, bank = { x: 27, z: 11 };
      move(crossing, 28, 0);
      move(bank, 28, 0);
      return { doors: buildings.length, homes, colonials, crossing: crossing.x, bank: bank.x };
    }, requiredFixtures.map(([name])=>name));
    assert.equal(result.doors, 22);
    assert(result.crossing > 54);
    assert(result.bank < 29);
    assert.deepEqual(errors, []);
    if (seed === 39 && process.env.GREYWATER_SCREENSHOT) await page.screenshot({ path: process.env.GREYWATER_SCREENSHOT });
    console.log(`Seed ${seed} verified all ${result.doors} entrances and private-room routes in all ${result.homes} homes, both directions on the stairs in ${result.colonials} colonial homes, bridge and river collision`);
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/greywater/index.html?check&home`);
  await page.waitForFunction(() => window.greywater);
  const testedRooms = await page.evaluate(() => {
    const { buildings, move, heightAt } = greywater;
    const house = buildings.find(b => b.lot.modelHome), { x, z } = house.lot;
    if(Math.abs(house.audit.vanityCounterHeight-.903)>.003||house.audit.mirrorBottom<1.06) {
      throw Error('Bathroom vanity or mirror is mounted too low');
    }
    const player = { x, z: z - 7.14 };
    const walk = (tx, tz) => {
      move(player, x + tx - player.x, 0);
      move(player, 0, z + tz - player.z);
    };
    const local = () => ({ x: player.x - x, z: player.z - z });
    const rooms = [];
    function room(name) {
      const p = local();
      const found = house.roomAt(p.x, p.z);
      if (found !== name) throw Error(`Could not reach ${name}, at ${JSON.stringify(p)} in ${found}`);
      rooms.push(found);
    }
    move(player, 0, 2);
    if (player.z > z - 5.83 || !house.interact(local())) throw Error('Front door did not stop and then admit the player');
    walk(0,-4.4);
    room('Living room');
    if (Math.abs(heightAt(player.x,player.z)-.28)>.01) throw Error('The raised floor is unreachable');
    walk(0,.25);
    walk(-2.06,.25); room('Dining room');
    walk(-2.06,2.89); room('Kitchen');
    walk(.04,2.89);
    for (const [doorZ,name] of [[-2.99,'Bedroom'],[.86,'Bathroom'],[3.67,'Utility room']]) {
      walk(.16,doorZ);
      if (house.nearbyDoor(local())?.id !== name.replace(' room','')+' door' && name!=='Utility room') throw Error('Wrong interior door for '+name);
      if (!house.interact(local())) throw Error('Could not open '+name);
      walk(1.64,doorZ); room(name);
      walk(.12,doorZ);
    }
    return rooms;
  });
  assert.equal(testedRooms.length, 6);
  for (const [item, px, pz] of [['living-book',-2.73,-2.35],['dining-mug',-3.70,-.50],['kitchen-kettle',-4.68,4.10],['bath-mug',1.68,1.02]]) {
    const prompt = await page.evaluate(([id,x,z]) => {
      const { buildings, camera, controls } = greywater;
      const house = buildings.find(b => b.lot.modelHome);
      const item = house.items.find(item => item.id === id);
      camera.position.floorY=.28;
      camera.position.set(house.lot.x+x,1.95,house.lot.z+z);
      const delta = house.root.localToWorld(item.point.clone()).sub(camera.position).normalize();
      controls.setLook(Math.atan2(-delta.x,-delta.z),Math.asin(delta.y));
      return `Pick up ${item.name.toLowerCase()} [E]`;
    }, [item,px,pz]);
    await page.waitForFunction(label => document.querySelector('#use').textContent===label, prompt, { timeout:8000 })
      .catch(() => { throw Error(`Pickup prompt was unavailable for ${item}`); });
    await page.keyboard.press('KeyE');
    await page.waitForFunction(id => greywater.inventory.has(id), item);
    assert(await page.evaluate(id => greywater.handling.held?.id===id&&greywater.handling.held.root.parent===greywater.camera,item));
    if(item==='living-book') {
      await page.evaluate(() => greywater.controls.setLook(-Math.PI/2,0));
      await page.waitForFunction(() => Math.abs(greywater.camera.rotation.y+Math.PI/2)<.02);
      const x=await page.evaluate(() => greywater.handling.held.root.getWorldPosition(greywater.camera.position.clone()).x);
      await page.keyboard.press('KeyQ');
      await page.waitForFunction(([id,x]) => greywater.buildings.find(b=>b.lot.modelHome).items.find(item=>item.id===id).root.position.x>x+.55,[item,x]);
      const landing=await page.evaluate(id=>{
        for(let i=0;i<120;i++)greywater.handling.update(1/60);
        const book=greywater.buildings.find(b=>b.lot.modelHome).items.find(item=>item.id===id).root;
        return book.position.y;
      },item);
      assert(landing>.20&&landing<.43,`Thrown book should land on the finished floor, found Y=${landing}`);
    } else {
      await page.keyboard.press('KeyE');
    }
    await page.waitForFunction(() => greywater.handling.held===null&&greywater.inventory.size===0);
  }
  await page.evaluate(() => {
    const {buildings,camera,controls}=greywater;
    const home=buildings.find(b=>b.lot.modelHome);
    const lever=home.switchesAt.find(control=>control.name==='Bathroom');
    camera.position.set(home.lot.x+1.81,1.95,home.lot.z+1.49);
    const delta=home.root.localToWorld(lever.position.clone()).sub(camera.position).normalize();
    controls.setLook(Math.atan2(-delta.x,-delta.z),Math.asin(delta.y));
  });
  await page.waitForFunction(() => document.querySelector('#use').textContent.startsWith('Turn off bathroom'));
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => greywater.indoorLamps.every(light=>light.intensity===0));
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => greywater.indoorLamps.every(light=>light.intensity>0));
  await page.evaluate(() => {
    const {buildings,camera,controls}=greywater;
    const home=buildings.find(b=>b.lot.modelHome);
    const mirror=home.mirror;
    mirror.onAfterRender=()=>{ mirror.userData.testRendered=true; };
    camera.position.set(home.lot.x+2.50,1.95,home.lot.z+.66);
    const d=mirror.getWorldPosition(camera.position.clone()).sub(camera.position).normalize();
    controls.setLook(Math.atan2(-d.x,-d.z),Math.asin(d.y));
  });
  await page.waitForFunction(() => {
    const mirror=greywater.buildings.find(b=>b.lot.modelHome).mirror;
    return mirror.visible&&mirror.userData.testRendered&&mirror.getRenderTarget().texture.isTexture;
  });
  console.log('Birch House verified room routes, four handheld pickups, dropping, throwing, bathroom light switch and mirror');
  if (process.env.GREYWATER_HOME_SHOT) {
    await page.evaluate(() => {
      const { buildings, camera, controls } = greywater;
      const lot = buildings.find(b => b.lot.modelHome).lot;
      camera.position.floorY=.28;
      camera.position.set(lot.x - .50, 1.95, lot.z - 3.92);
      controls.setLook(1.97, -.16);
    });
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Living room'));
    await page.waitForTimeout(350);
    await page.screenshot({ path:process.env.GREYWATER_HOME_SHOT });
  }

  if(process.env.GREYWATER_AUDIT_DIR){
    const directory=process.env.GREYWATER_AUDIT_DIR;
    await mkdir(directory,{recursive:true});
    for(const [name,eye,look] of [
      ['living',[-.55,-3.88],[-3.68,-2.64]], ['dining',[-2.04,-1.36],[-3.83,.45]],
      ['kitchen',[-1.98,2.25],[-4.42,4.63]], ['pantry',[-2.76,2.46],[-5.23,2.51]],
      ['hall',[.04,-1],[.02,3.83]], ['bedroom',[1.63,-2.82],[3.65,-4.44]],
      ['bathroom',[1.54,.68],[3.35,2.11]], ['utility',[1.64,3.62],[4.23,5.08]],
    ]){
      await page.evaluate(([eye,look])=>{
        const {buildings,camera,controls}=greywater;
        const lot=buildings.find(b=>b.lot.modelHome).lot;
        camera.position.floorY=.28;
      camera.position.set(lot.x+eye[0],1.95,lot.z+eye[1]);
        controls.setLook(Math.atan2(eye[0]-look[0],eye[1]-look[1]),-.19);
      },[eye,look]);
      await page.waitForTimeout(350);
      await page.screenshot({path:resolve(directory,`${name}.png`)});
    }
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/greywater/index.html?check&river`);
  await page.waitForFunction(() => window.greywater);
  await page.waitForFunction(() => document.querySelector('#use').textContent.startsWith('Turn bridge relay off'));
  const surfaces=await page.evaluate(()=>{
    const {handling}=greywater;
    return [handling.surfaceY(18,0),handling.surfaceY(18,6.3),handling.surfaceY(42,0)];
  });
  assert(surfaces[0]>.003&&surfaces[0]<.04,JSON.stringify(surfaces));
  assert(surfaces[1]>surfaces[0]+.06,JSON.stringify(surfaces));
  assert(surfaces[2]>.003&&surfaces[2]<.04,JSON.stringify(surfaces));

  await page.evaluate(()=>{
    const {camera,controls,river}=greywater;
    const cone=river.items[0].root.position;
    camera.position.set(cone.x-1,1.67,cone.z);
    camera.position.floorY=0;
    const d=cone.clone().sub(camera.position);
    d.y+=river.items[0].offset;
    controls.setLook(Math.atan2(-d.x,-d.z),Math.atan2(d.y,Math.hypot(d.x,d.z)));
  });
  await page.waitForFunction(() => document.querySelector('#use').textContent.startsWith('Pick up traffic cone'));
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => greywater.handling.held?.id==='road-cone');
  await page.evaluate(()=>{
    greywater.camera.position.set(16.2,1.67,0);
    greywater.camera.position.floorY=0;
    greywater.controls.setLook(-Math.PI/2,0);
  });
  await page.waitForFunction(() => Math.abs(greywater.camera.rotation.y+Math.PI/2)<.02);
  await page.keyboard.press('KeyQ');
  await page.waitForFunction(() => !greywater.handling.held);
  const roadContact=await page.evaluate(async()=>{
    const T=await import('three');
    const {river,handling}=greywater;
    for(let i=0;i<230;i++)handling.update(1/60);
    const object=river.items[0].root;
    const box=new T.Box3().setFromObject(object,true);
    return {x:object.position.x,y:box.min.y,street:handling.surfaceY(object.position.x,object.position.z)};
  });
  assert(roadContact.x>17.2&&Math.abs(roadContact.y-roadContact.street)<.025,JSON.stringify(roadContact));

  await page.evaluate(()=>{
    const {camera,controls}=greywater;
    camera.position.set(24.23,1.67,6.45);
    camera.position.floorY=0;
    controls.setLook(Math.PI,-.33);
  });
  await page.waitForFunction(() => document.querySelector('#use').textContent.startsWith('Turn bridge relay off'));
  await page.keyboard.press('KeyE');
  assert.equal(await page.evaluate(() => greywater.river.online),false);
  const anomaly=await page.evaluate(()=>{
    const {river,handling,camera}=greywater;
    const prop=river.items.find(item=>item.id==='bridge-crate');
    const before=prop.root.position.clone();
    for(let i=0;i<240;i++){
      river.update(1/60,camera.position,handling);
      handling.update(1/60);
    }
    return { reveal:river.reveal, shift:prop.root.position.distanceTo(before) };
  });
  assert(anomaly.reveal>.75&&anomaly.shift>.16,JSON.stringify(anomaly));
  if(process.env.GREYWATER_RIVER_SHOT){
    await page.evaluate(()=>{
      greywater.camera.position.set(31.25,2.0,2.3);
      greywater.camera.position.floorY=.006;
      greywater.controls.setLook(Math.atan2(-9.75,-14),.15);
    });
    await page.waitForTimeout(650);
    await page.screenshot({path:process.env.GREYWATER_RIVER_SHOT});
  }
  console.log('Outdoor objects use road, curb and bridge colliders; relay reveal moves a loose bridge crate');

  await page.goto(`http://127.0.0.1:${server.address().port}/__greywater_frame`);
  const frame = page.frames()[1];
  await frame.waitForFunction(() => window.greywater);
  const canvas = await frame.locator('body > canvas:not(#map)').boundingBox();
  const x = canvas.x + canvas.width/2, y = canvas.y + canvas.height/2;
  await page.mouse.click(x,y);
  await frame.waitForFunction(() => document.pointerLockElement === greywater.renderer.domElement);
  const oldYaw = await frame.evaluate(() => greywater.camera.rotation.y);
  await page.mouse.move(x+77,y+9);
  await frame.waitForFunction(yaw => Math.abs(greywater.camera.rotation.y-yaw)>.02, oldYaw);
  const before = await frame.evaluate(() => greywater.camera.position.toArray());
  await page.keyboard.down('KeyW');
  await frame.waitForFunction(p => Math.hypot(greywater.camera.position.x-p[0],greywater.camera.position.z-p[2])>.25, before);
  await page.keyboard.up('KeyW');
  await frame.evaluate(() => document.exitPointerLock());
  await frame.waitForFunction(() => document.pointerLockElement === null);
  assert.deepEqual(errors, []);
  console.log('Sandboxed iframe captured the mouse on one click, turned without dragging and walked with WASD');
} finally {
  await browser.close();
  server.close();
}
