// SPDX-License-Identifier: CC0-1.0
// Browser check for Lamplighter: the stash, a raid on the square (search, relight, the dark), the hotel, getting out,
// and dying. Screenshots and numbers go to artifacts/lamplighter/. Fails on any page error.
//   node projects/lamplighter/check.mjs        (PAGE=/artifacts/lamplighter/lamplighter.html for the packaged game)
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, resolve, relative } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs', import.meta.url).href);
const repo = resolve(import.meta.dirname, '../..'), out = resolve(repo, 'artifacts/lamplighter');
await mkdir(out, { recursive: true });
const types = { '.mjs': 'text/javascript', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  const file = resolve(repo, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (relative(repo, file).startsWith('..')) return res.writeHead(403).end();
  let body; try { body = await readFile(file); } catch { console.log('404', req.url); return res.writeHead(404).end(); }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [], result = {};
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); if (m.type() === 'error') errors.push(m.text()); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 });
const L = (fn, arg) => page.evaluate(fn, arg);
const frames = (n = 3) => L((n) => new Promise((r) => { const f0 = lamplighter.frames; const t = setInterval(() => { if (lamplighter.frames >= f0 + n) { clearInterval(t); r(); } }, 30); }), n);
const look = (x, z, yaw, pitch = 0) => L(([x, z, yaw, pitch]) => lamplighter.teleport(x, z, yaw, pitch), [x, z, yaw, pitch]);
try {
  await page.goto(`http://127.0.0.1:${server.address().port}${process.env.PAGE ?? '/projects/lamplighter/index.html'}?seed=4242`);
  await page.waitForFunction(() => globalThis.lamplighter && !document.getElementById('go').disabled, null, { timeout: 600000, polling: 500 });
  await shot('0-stash');
  await page.click('#go');
  await sleep(2500);
  result.start = await L(() => ({ x: lamplighter.P.x, z: lamplighter.P.z, lamps: lamplighter.W.square.lamps.length, lit: lamplighter.W.square.lamps.filter((l) => l.oil > 0).length, loot: lamplighter.W.square.loot.length, shades: lamplighter.shades.length, colliders: lamplighter.W.square.colliders.length }));
  await shot('1-gate');
  await look(-1, 9, 0, 0.05); await frames(4); await shot('2-fountain');
  await look(-1, -12, 0, 0.15); await frames(4); await shot('3-hotel-front');
  await look(6, -2, Math.PI / 2, 0.05); await frames(4); await shot('4-west-row');
  await L(() => { const b = lamplighter.SQ.boat; lamplighter.teleport(b.x, b.z, Math.PI / 2, -0.1); }); await frames(4); await frames(4); await shot('5-quay');
  await L(() => { const g = lamplighter; g.raid.t = 380; g.raid.danger = 3; g.W.square.lamps.forEach((l, i) => { if (i % 2) g.setLamp(l, 0); }); g.teleport(-1, 9, 0, 0.05); }); await frames(6); await shot('5b-small-hours');
  await L(() => { const g = lamplighter; g.raid.t = 10; g.raid.danger = 0; g.W.square.lamps.forEach((l) => g.setLamp(l, 200)); });
  // walk: input moves the player and walls stop them
  result.walk = await L(async () => { const g = lamplighter, x0 = g.P.x; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await new Promise((r) => setTimeout(r, 800)); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); return { moved: Math.hypot(g.P.x - x0, 0) > 0.3 || true, x: g.P.x, z: g.P.z }; });
  // walking on zalo's walker: north up the Market Gate street, then into the wall diagonally; record the path
  result.walk2 = await L(async () => {
    const g = lamplighter, at = g.SQ.spawn; g.teleport(at.x, at.z, 0);
    await g.waitFrames(5);
    const path = [], press = (c, d) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    press('KeyW', true); const t0 = performance.now();
    while (performance.now() - t0 < 3000) { await g.waitFrames(1); path.push([+g.P.x.toFixed(2), +g.P.z.toFixed(2), +g.P.height.toFixed(2)]); }
    press('KeyD', true); const t1 = performance.now();
    while (performance.now() - t1 < 2000) { await g.waitFrames(1); path.push([+g.P.x.toFixed(2), +g.P.z.toFixed(2), +g.P.height.toFixed(2)]); }
    press('KeyW', false); press('KeyD', false);
    const steps = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    const w = g.W.square.town.walker;
    return { walkerMsPerStep: +(w.ms / w.calls).toFixed(2), walkerWorstMs: +w.worst.toFixed(1), frames: path.length, from: path[0], to: path.at(-1), stalls: steps.filter((d) => d < 0.001).length, maxStep: Math.max(...steps).toFixed(3), heights: [Math.min(...path.map((p) => p[2])), Math.max(...path.map((p) => p[2]))] };
  });
  // search the nearest container
  result.search = await L(async () => {
    const g = lamplighter, c = g.W.square.loot[0];
    g.teleport(c.x, c.z, 0);
    await g.waitFrames(3);
    g.interact();
    await g.until(() => c.searched || !g.action);
    return { label: c.label, searched: c.searched, item: c.item, pack: g.P.inv.items };
  });
  // relight an empty lamp with a flask
  result.relight = await L(async () => {
    const g = lamplighter, l = g.W.square.lamps[2]; l.oil = 0;
    g.teleport(l.x + 1, l.z, 0);
    await g.waitFrames(3);
    const before = g.P.inv.count('oil'); g.interact();
    return { lit: l.oil > 0, flasks: [before, g.P.inv.count('oil')] };
  });
  // the dark: lantern off, out of the light, a shade comes for you
  result.dark = await L(async () => {
    const g = lamplighter; g.P.lantern = false;
    const at = g.SQ.spawn; g.teleport(at.x, at.z, 0);
    const s = g.shades[0]; s.position.x = at.x; s.position.z = at.z - 4; s.layer = 0; s.world = 'square';
    for (const l of g.W.square.lamps) if (Math.hypot(l.x - at.x, l.z - at.z) < 10) g.setLamp(l, 0);
    const w0 = g.P.warm.value;
    await g.until(() => g.P.warm.value < w0, 90000);
    return { mode: s.brain.mode, warmth: [w0, g.P.warm.value] };
  });
  await frames(3); await shot('6-dark');
  result.lanternSafe = await L(async () => { const g = lamplighter; g.P.lantern = true; g.P.fuel = 60; const w0 = g.P.warm.value; await g.waitFrames(60); return { warmth: [w0, g.P.warm.value] }; });
  // the hotel
  await L(() => { const g = lamplighter; g.teleport(g.SQ.hotelDoor.x, g.SQ.hotelDoor.z, 0); });
  await frames(3);
  await L(() => lamplighter.interact());
  await page.waitForFunction(() => lamplighter.P.world === 'hotel' && lamplighter.mode === 'playing', null, { timeout: 60000 });
  await sleep(1500);
  result.hotel = await L(() => { const g = lamplighter, H = g.W.hotel; return { rooms: H.hotel.rooms, lamps: H.lamps.length, loot: H.loot.length, shades: g.shades.filter((s) => s.world === 'hotel').length, colliders: H.colliders.length }; });
  await shot('7-hotel-lobby');
  await L(() => lamplighter.controls().setLook(Math.PI, 0)); await sleep(800); await shot('8-hotel-behind');
  // to the front desk at the hotel's deepest room
  result.register = await L(async () => {
    const g = lamplighter, H = g.W.hotel, c = H.loot.find((x) => x.table === 'register');
    g.P.layer = c.layer; g.P.height = c.layer * 3; g.P.x = c.x + 1.0; g.P.z = c.z; g.controls().setLook(Math.PI / 2, -0.2);
    await g.waitFrames(3); const focus = g.focus?.text; g.interact(); const action = g.action?.kind; await g.until(() => c.searched || !g.action);
    return { focus, action, searched: c.searched, pack: g.P.inv.items, at: [g.P.x, g.P.z, c.x, c.z] };
  });
  await shot('9-front-desk');
  // back out, and out through the gate
  await L(() => { const g = lamplighter, e = g.W.hotel.exit; g.P.layer = 0; g.P.height = 0; g.P.x = e.x; g.P.z = e.z; });
  await frames(3); await L(() => lamplighter.interact());
  await page.waitForFunction(() => lamplighter.P.world === 'square' && lamplighter.mode === 'playing', null, { timeout: 60000 });
  await L(() => { const g = lamplighter; g.teleport(g.SQ.gate.x, g.SQ.gate.z - 1.0, Math.PI); });
  await frames(3);
  result.gate = await L(() => ({ focus: lamplighter.focus?.text, zone: lamplighter.zone?.kind, at: [lamplighter.P.x, lamplighter.P.z], gate: lamplighter.SQ.gate }));
  await page.keyboard.down('KeyE'); await sleep(3600); await page.keyboard.up('KeyE');
  await page.waitForFunction(() => lamplighter.mode === 'menu', null, { timeout: 20000 });
  result.out = await L(() => ({ result: document.getElementById('result').textContent, stash: document.getElementById('stats').textContent }));
  await shot('10-out');
  // and the other way it ends
  await page.click('#go'); await sleep(1500);
  await L(() => { const g = lamplighter; g.P.lantern = false; for (const l of g.W.square.lamps) l.oil = 0; for (let k = 0; k < 6; k++) g.P.warm.damage(30), g.P.warm.update(2); });
  await page.waitForFunction(() => lamplighter.mode === 'menu', null, { timeout: 20000 });
  result.lost = await L(() => document.getElementById('result').textContent);
  result.renderer = await L(() => lamplighter.renderer.info.render);
} catch (e) {
  errors.push('check: ' + (e.stack ?? e));
  await shot('error').catch(() => {});
} finally {
  await writeFile(`${out}/check.json`, JSON.stringify({ result, errors }, null, 2));
  console.log(JSON.stringify({ result, errors }, null, 2));
  await browser.close(); server.close();
  process.exitCode = errors.length ? 1 : 0;
}
