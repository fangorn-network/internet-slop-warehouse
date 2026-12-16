// SPDX-License-Identifier: CC0-1.0
// Hearthwild: wake by the fire, take your pack, walk out into a country grown from a seed.
import * as THREE from 'three';
import { generate, BIOME_NAMES } from './world.js';
import { makeMap } from './map.js';
import * as S from './sim.js';
import { makeSky, maskField, lookField, heightTexture, makeTerrain, makeGrass, makePonds, clearGrass, shared, WIND } from './land.js';
import { makeTrees } from './trees.js';
import { makeRocks, makeCamp, makeHerbs, makeFire, makeDecor } from './props.js';
import { spawn, think, thinkWolves, hurt, recover, scorch, makeFauna, KINDS } from './fauna.js';
import { makeBody, makeSword } from './player.js';
import { makeAudio } from './audio.js';
import { buildHamlet, woodpileAt } from './hamlet.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
let origin = 'wanderer';

// Title screen.
for (const [k, o] of Object.entries(S.ORIGINS)) {
  const b = document.createElement('button'); b.className = 'origin'; b.setAttribute('aria-pressed', k === origin); b.innerHTML = `<b>${o.title}</b><span>${o.blurb}</span>`;
  b.onclick = () => { origin = k; document.querySelectorAll('.origin').forEach((x) => x.setAttribute('aria-pressed', x === b)); }; $('#origins').append(b);
}
$('#seed').value = params.get('seed') ?? String(1 + Math.floor(Math.random() * 9999));
if (params.get('room')) $('#code').value = params.get('room');
const SAVE = 'hearthwild.save.v2'; // v2: the 720 m biome world
const readSave = () => { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } };
const saved = readSave();
if (saved?.seed != null) {
  const b = $('#continue'); b.classList.remove('hidden'); b.textContent = `Continue: ${S.ORIGINS[saved.origin]?.title.toLowerCase() ?? 'wanderer'}, seed ${saved.seed}`;
  b.onclick = () => { origin = saved.origin; begin({ seed: saved.seed, save: saved }); };
}
$('#play').onclick = () => begin({ seed: +$('#seed').value | 0 });
$('#host').onclick = () => { const seed = +$('#seed').value | 0; begin({ seed, host: true, save: saved?.seed === seed && saved.origin === origin ? saved : null }); };
$('#join').onclick = () => begin({ code: $('#code').value });

async function begin({ seed, host, code, save }) {
  for (const b of document.querySelectorAll('#veil button')) b.disabled = true;
  const status = (t) => { $('#status').textContent = t; };
  let net = null;
  try {
    if (host || code) {
      status(host ? 'Opening a room…' : 'Finding the host…');
      const { open } = await import('./net.js');
      net = await open(host ? { hostSeed: seed } : { code });
      if (!host) { status('Connected. Waiting for the world…'); seed = await Promise.race([net.seed, new Promise((_, no) => setTimeout(() => no(Error('The host did not answer.')), 20000))]); }
    }
    status('Growing the world…'); await new Promise((r) => setTimeout(r, 30));
    start(seed, net, save);
  } catch (e) { status(`Could not connect: ${e.message}`); for (const b of document.querySelectorAll('#veil button')) b.disabled = false; net?.leave(); }
}

function start(seed, net, save) {
  const t0 = performance.now(), world = generate(seed);
  const canvas = $('#c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 5000); scene.add(camera);
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

  const sky = makeSky(renderer, scene), mask = maskField(world), heightTex = heightTexture(world);
  const look = lookField(world); scene.add(makeTerrain(world, mask, look)); makeDecor(world, scene);
  const low = params.get('q') === 'low' || matchMedia('(pointer:coarse)').matches;
  scene.add(makeGrass(heightTex, mask, low ? { radius: 24, count: 70000, look } : { look }));
  if (!low) scene.add(makeGrass(heightTex, mask, { radius: 13, count: 80000, look })); // a denser ring close by, where blades are counted
  const ponds = makePonds(world); scene.add(ponds.group);
  const trees = makeTrees(world, scene); makeRocks(world, scene);
  const camp = makeCamp(world, scene), herbs = makeHerbs(world, scene), fauna = makeFauna(world, scene), hamlet = buildHamlet(world, scene);
  const animals = spawn(world);
  const body = makeBody(camera, world, canvas), sword = makeSword(camera, origin), audio = makeAudio();
  const me = S.newPlayer(origin);
  // Fires people strike: { id, x, z, litAt, view }. The camp hearth never goes out.
  const fires = new Map();
  const lightFire = (id, x, z, litAt) => { if (fires.has(id)) return; clearGrass(mask, x, z, 2.4); fires.set(id, { id, x, z, litAt, view: makeFire(scene, { x, z, y: world.groundAt(x, z) }) }); };
  const fireList = () => [...fires.values()].map((f) => ({ id: f.id, x: +f.x.toFixed(2), z: +f.z.toFixed(2), age: Date.now() - f.litAt }));
  const syncFires = (list) => { const ids = new Set(list.map((f) => f.id)); for (const [id, f] of fires) if (!ids.has(id)) { f.view.dispose(); fires.delete(id); } for (const f of list) lightFire(f.id, f.x, f.z, Date.now() - f.age); };
  const hearths = () => [{ x: camp.fire.x, z: camp.fire.z, s: 1 }, ...[...fires.values()].map((f) => ({ x: f.x, z: f.z, s: f.view.strength }))];
  window.hearthwild = { world, me, animals, body, camera, renderer, scene, S, herbs, fires, debug: {} };
  let hours = save?.hours ?? 12, market = save?.market ?? S.newMarket();
  const chart = makeMap(world, save?.map);
  if (save) {
    Object.assign(me, save.me);
    for (const [id, t] of save.gone ?? []) herbs.remove(id, t);
    for (const a of save.animals ?? []) { const b = animals.find((o) => o.id === a.id); if (b) Object.assign(b, a); }
    for (const f of save.fires ?? []) lightFire(f.id, f.x, f.z, f.litAt);
    if (me.hasPack) camp.takePack();
  }
  const writeSave = () => {
    if (net && !net.isHost) return;
    try { localStorage.setItem(SAVE, JSON.stringify({ v: 1, seed, origin, savedAt: Date.now(), hours, market, map: chart.save(), me, pos: { x: body.state.x, z: body.state.z, yaw: body.state.yaw }, gone: [...herbs.gone], animals: animals.map(({ id, x, z, yaw, state, hp, dressed, died, herd, t }) => ({ id, x, z, yaw, state, hp, dressed, died, herd, t })), fires: [...fires.values()].map(({ id, x, z, litAt }) => ({ id, x, z, litAt })) })); } catch { /* storage full or blocked */ }
  };
  addEventListener('pagehide', writeSave);
  Object.assign(window.hearthwild.debug, { writeSave });
  console.info(`Hearthwild seed ${seed}: built in ${(performance.now() - t0) | 0} ms`, { trees: world.trees.length, herbs: world.herbs.length, animals: animals.length });

  // ---- The rules the host applies, for itself and for peers ----
  const lastPose = new Map(), cuts = new Map(), treeById = new Map(world.trees.map((t) => [t.id, t]));
  function onAsk(peer, req) {
    const at = peer ? lastPose.get(peer) : [body.state.x, 0, body.state.z];
    if (!at) return null;
    const close = (x, z, r) => Math.hypot(at[0] - x, at[2] - z) < r;
    if (req.t === 'pick') { const h = world.herbs.find((o) => o.id === req.id); if (!h || herbs.gone.has(h.id) || !close(h.x, h.z, 4)) return null; herbs.remove(h.id); link?.herbsChanged(); return { items: { [h.kind]: h.kind === 'blackberry' ? 3 : 1 }, text: `You pick the ${S.ITEMS[h.kind].name.toLowerCase()}.` }; }
    if (req.t === 'chop') { const tr = treeById.get(req.id); if (!tr || tr.species === 'shrub' || !close(tr.x, tr.z, 4)) return null; const r = S.chop(cuts, tr.id, Date.now()); return { items: r.items ?? {}, text: r.text }; }
    if (req.t === 'ember') { if (!close(req.x, req.z, 4)) return null; const hit = scorch(animals, req.x, req.z, req.yaw, S.SIGNS.ember.reach, S.SIGNS.ember.damage); return hit.length ? { items: {}, text: '' } : null; }
    if (req.t === 'work') {
      const wp = woodpileAt(world.hamlet); if (!close(wp.x, wp.z, 5)) return null;
      if (hours < 6 || hours > 20) return { items: {}, text: 'Nobody pays for chopping in the dark.' };
      const proxy = peer ? S.newPlayer() : me; if (peer) proxy.bag = {};
      const r = S.work(market, proxy); link?.marketChanged(); return { items: peer ? { ...proxy.bag } : {}, text: r.text };
    }
    if (req.t === 'sell' || req.t === 'buy') {
      const maud = hamlet.where(hours)[0]; if (maud.at !== 'stall' || maud.moving || !close(maud.x, maud.z, 5)) return peer ? { items: req.t === 'sell' ? { [req.id]: 1 } : { silver: S.ask(market, req.id) }, text: 'Maud is not at her stall.' } : { items: {}, text: 'Maud is not at her stall.' };
      const proxy = peer ? S.newPlayer() : me; if (peer) proxy.bag = req.t === 'sell' ? { [req.id]: 1 } : { silver: S.ask(market, req.id) };
      const r = req.t === 'sell' ? S.sellTo(market, proxy, req.id) : S.buyFrom(market, proxy, req.id); link?.marketChanged();
      return { items: peer ? { ...proxy.bag } : {}, text: r.text };
    }
    if (req.t === 'fire') { if (!close(req.x, req.z, 4) || fires.size >= 12) return null; lightFire(`f${Date.now().toString(36)}${(Math.random() * 1e4) | 0}`, req.x, req.z, Date.now()); link?.firesChanged(); return { items: {}, text: '' }; }
    const a = animals.find((o) => o.id === req.id); if (!a) return null;
    if (req.t === 'hit') { if (!close(a.x, a.z, 4.5)) return null; const killed = hurt(a, Math.min(60, +req.dmg || 0), { x: at[0], z: at[2] }); return killed ? { items: {}, text: a.kind === 'deer' ? 'The deer goes down.' : a.kind === 'wolf' ? 'The wolf drops, and the others hang back.' : 'The hare lies still.' } : null; }
    if (req.t === 'dress') { if (a.state !== 'dead' || a.dressed || !close(a.x, a.z, 4)) return null; a.dressed = true; return { items: S.CARCASS[a.kind], text: a.kind === 'deer' ? 'You dress the deer with your knife. Meat and hide.' : a.kind === 'wolf' ? 'You take the wolf\'s pelt.' : 'You skin the hare.' }; }
    return null;
  }
  const receive = (r) => { if (!r) return; for (const [k, n] of Object.entries(r.items ?? {})) S.give(me, k, n); if (r.text) toast(r.text); if (Object.keys(r.items ?? {}).length) audio.pick(); refresh(); };
  let link = null;
  const ask = (req) => (net && !net.isHost ? link.ask(req) : receive(onAsk(null, req)));
  const others = new Map();
  if (net) {
    link = net.start({
      herbs, animals, onAsk: (peer, req) => onAsk(peer, req), onGive: receive, fires: fireList, onFires: syncFires, hours: () => hours, onClock: (h) => { hours = h; }, market: () => market, onMarket: (m) => { market = m; if (trading) refresh(); }, onHarm: (dmg) => harm(dmg),
      mine: () => [+body.state.x.toFixed(2), +body.state.y.toFixed(2), +body.state.z.toFixed(2), +body.state.yaw.toFixed(2), body.state.crouch ? 1 : 0, Object.keys(S.ORIGINS).indexOf(origin)],
      onLeave: (id) => { const o = others.get(id); if (o) { scene.remove(o.mesh); others.delete(id); } },
    });
    if (net.isHost) { const share = new URL(window.WAREHOUSE_URL || location.href); if (!window.WAREHOUSE_URL) share.search = ''; share.searchParams.set('room', net.room.code); $('#share').value = share.href; $('#netBox').classList.remove('hidden'); }
  }
  const cloakColours = [0x5a4a32, 0x3a3f4a, 0x4a2a2a, 0x5a5a48];
  function wanderer(i) { const g = new THREE.Group(), cloak = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.9, 4, 10), new THREE.MeshStandardMaterial({ color: cloakColours[i] ?? 0x555555, roughness: 0.9 })), head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: 0xc89a7a, roughness: 0.7 })), hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10, 0, 6.28, 0, 1.9), cloak.material); cloak.position.y = 0.72; head.position.y = 1.55; hood.position.y = 1.58; hood.rotation.x = -0.3; g.add(cloak, head, hood); g.traverse((o) => { o.castShadow = true; }); return g; }

  // ---- HUD ----
  const toast = (text) => { const d = document.createElement('div'); d.textContent = text; $('#toasts').append(d); setTimeout(() => { d.style.opacity = 0; }, 4500); setTimeout(() => d.remove(), 5600); while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove(); };
  const brewPick = new Set();
  let trading = false, working = 0, chopT = 0;
  let nearFire = false;
  function refresh() {
    const bag = $('#bag'); bag.innerHTML = '';
    if (!me.hasPack) bag.innerHTML = '<p class="small">Your pack is still by the bedroll.</p>';
    for (const [id, n] of Object.entries(me.bag).sort()) {
      const row = document.createElement('div'); row.className = 'item'; row.innerHTML = `<span>${S.itemName(id)}${n > 1 ? ` <span class="small">×${n}</span>` : ''}</span>`;
      const edible = id.startsWith('potion:') || id === 'murk' || S.ITEMS[id]?.food;
      if (edible) { const b = document.createElement('button'); b.textContent = id.startsWith('potion:') || id === 'murk' ? 'Drink' : 'Eat'; b.onclick = () => { const t = S.consume(me, id); if (t) toast(t); refresh(); }; row.append(b); }
      bag.append(row);
    }
    $('#fireSec').classList.toggle('hidden', trading); $('#tradeSec').classList.toggle('hidden', !trading);
    if (trading) {
      $('#purse').textContent = `Maud has ${Math.floor(market.purse)} silver. You have ${S.count(me, 'silver')}.`;
      const sell = $('#sellList'); sell.innerHTML = '';
      for (const id of Object.keys(me.bag).filter((k) => S.offer(market, k) > 0).sort()) { const row = document.createElement('div'); row.className = 'item'; row.innerHTML = `<span>${S.itemName(id)} <span class="small">×${me.bag[id]}</span></span>`; const b = document.createElement('button'); b.textContent = `Sell ${S.offer(market, id)}`; b.disabled = market.purse < S.offer(market, id); b.onclick = () => trade('sell', id); row.append(b); sell.append(row); }
      const buy = $('#buyList'); buy.innerHTML = '';
      for (const id of Object.keys(S.WARES)) { const row = document.createElement('div'); row.className = 'item'; row.innerHTML = `<span>${S.ITEMS[id].name} <span class="small">${Math.floor(market.stock[id] ?? 0)} left</span></span>`; const b = document.createElement('button'); b.textContent = `Buy ${S.ask(market, id)}`; b.disabled = !(market.stock[id] >= 1) || S.count(me, 'silver') < S.ask(market, id); b.onclick = () => trade('buy', id); row.append(b); buy.append(row); }
    }
    $('#fireSec').style.opacity = nearFire ? 1 : 0.45;
    const cl = $('#cookList'); cl.innerHTML = nearFire ? '' : '<p class="small">Sit by a fire to cook and brew.</p>';
    for (const id of Object.keys(me.bag).filter((k) => S.ITEMS[k]?.cooks)) { const row = document.createElement('div'); row.className = 'item'; row.innerHTML = `<span>${S.ITEMS[id].name}</span>`; const b = document.createElement('button'); b.textContent = 'Cook'; b.disabled = !nearFire; b.onclick = () => { toast(S.cook(me, id)); refresh(); }; row.append(b); cl.append(row); }
    const bh = $('#brewHerbs'); bh.innerHTML = '';
    for (const h of S.HERBS.filter((h) => S.count(me, h) > 0)) { const s = document.createElement('span'); s.className = 'herb'; s.textContent = `${S.ITEMS[h].name} ×${S.count(me, h)}`; s.setAttribute('aria-pressed', brewPick.has(h)); s.onclick = () => { brewPick.has(h) ? brewPick.delete(h) : brewPick.size < 3 && brewPick.add(h); refresh(); }; bh.append(s); }
    for (const h of [...brewPick]) if (!S.count(me, h)) brewPick.delete(h);
    $('#brew').disabled = !nearFire || brewPick.size < 2 || !S.count(me, 'flask');
    $('#journal').innerHTML = (me.signs ?? []).map((g) => `<div><b style="font-weight:400;color:var(--accent)">${S.SIGNS[g].name} sign (Q)</b><br><em>${S.SIGNS[g].blurb} Costs ${S.SIGNS[g].cost} stamina.</em></div>`).join('') + S.HERBS.map((h) => { const k = me.known[h] ?? []; return `<div>${S.ITEMS[h].name}<br><em>${S.ITEMS[h].herb.map((e) => (k.includes(e) ? S.EFFECTS[e].name : '?')).join(' · ')}</em></div>`; }).join('');
  }
  function trade(side, id) {
    if (net && !net.isHost) { if (side === 'sell') S.take(me, id); else S.take(me, 'silver', S.ask(market, id)); link.ask({ t: side, id }); refresh(); return; }
    receive(onAsk(null, { t: side, id })); refresh();
  }
  $('#strike').onclick = () => { openPanel(false); strike(); };
  $('#brew').onclick = () => { const r = S.brew(me, [...brewPick]); toast(r.text); if (r.ok) brewPick.clear(); refresh(); };
  const panel = $('#panel'), menu = $('#menu');
  let lockFailed = false;
  document.addEventListener('pointerlockerror', () => { lockFailed = true; });
  const lock = () => { if (lockFailed) return; try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => { lockFailed = true; }); } catch { lockFailed = true; } };
  const openPanel = (on) => { panel.classList.toggle('hidden', !on); if (on) { refresh(); document.exitPointerLock?.(); } else { trading = false; lock(); } };
  const openMenu = (on) => { menu.classList.toggle('hidden', !on); if (!on) lock(); };
  $('#resume').onclick = () => openMenu(false);
  canvas.addEventListener('click', () => { audio.resume(); if (!body.state.enabled || !panel.classList.contains('hidden')) return; if (lockFailed) { if (!body.state.dragged && body.state.swing < 0) swing(); } else if (!body.state.locked) lock(); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && body.state.enabled && panel.classList.contains('hidden') && mapPanel.classList.contains('hidden')) menu.classList.remove('hidden'); else if (document.pointerLockElement) menu.classList.add('hidden'); });
  addEventListener('keydown', (e) => {
    if (!body.state.enabled) return;
    if (e.code === 'Escape' && lockFailed) { openMenu(menu.classList.contains('hidden')); }
    if (e.code === 'Tab') { e.preventDefault(); openPanel(panel.classList.contains('hidden')); }
    if (e.code === 'KeyE' && panel.classList.contains('hidden')) interact();
    if (e.code === 'KeyF' && panel.classList.contains('hidden')) strike();
    if (e.code === 'KeyQ' && panel.classList.contains('hidden')) ember();
    if (e.code === 'KeyM') toggleMap();
  });
  addEventListener('mousedown', (e) => { if (e.button === 0 && body.state.locked && body.state.swing < 0) swing(); });

  // ---- The Ember sign: a short cone of flame sprites thrown from the hand, with a flash of light ----
  const burst = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.35, 'rgba(255,150,40,0.8)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c), parts = Array.from({ length: 40 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xff9a50, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.visible = false; scene.add(sp); return { sp, v: new THREE.Vector3(), life: 0 }; });
    const flash = new THREE.PointLight(0xff8030, 0, 14, 2); scene.add(flash); let flashT = 0;
    return {
      fire(cam) { const dir = new THREE.Vector3(); cam.getWorldDirection(dir); const o = cam.position.clone().addScaledVector(dir, 0.6).add(new THREE.Vector3(0, -0.2, 0));
        for (const p of parts) { p.sp.position.copy(o); p.v.copy(dir).multiplyScalar(9 + Math.random() * 5).add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.3) * 2.5, (Math.random() - 0.5) * 4)); p.sp.position.addScaledVector(p.v, Math.random() * 0.12); p.life = 0.5 + Math.random() * 0.35; p.sp.visible = true; }
        flash.position.copy(o).addScaledVector(dir, 3); flash.intensity = 25; flashT = 0.5; },
      update(dt) { for (const p of parts) { if (p.life <= 0) { p.sp.visible = false; continue; } p.life -= dt; p.sp.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 2.5); const k = Math.max(0, p.life); p.sp.scale.setScalar(0.25 + (0.85 - k) * 1.8); p.sp.material.opacity = Math.min(0.32, k * 0.7); }
        if (flashT > 0) { flashT -= dt; flash.intensity = Math.max(0, flashT) * 50; } },
    };
  })();

  // ---- The map ----
  const mapPanel = $('#mapPanel'), mapCanvas = $('#mapCanvas');
  const drawMap = () => chart.draw(mapCanvas, { me: { x: body.state.x, z: body.state.z, yaw: body.state.yaw }, others: [...(link?.others ?? [])].map(([, p]) => ({ x: p[0], z: p[2] })), fires: [...fires.values()] });
  function toggleMap(on = mapPanel.classList.contains('hidden')) {
    mapPanel.classList.toggle('hidden', !on);
    if (on) { const s = Math.min(innerWidth, innerHeight) * 0.92 | 0; mapCanvas.width = mapCanvas.height = s; drawMap(); document.exitPointerLock?.(); $('#mapNote').textContent = `${Math.round(chart.share() * 100)}% of the country walked`; } else lock();
  }
  mapPanel.addEventListener('click', () => toggleMap(false));
  const BIOME_LINES = { meadow: 'Out into the open meadows again.', woodland: 'The light goes green and close. Old woodland.', pinewood: 'Resin on the air, needles underfoot. The pinewood climbs.', heath: 'The trees fall away. Open moor, heather to the sky.', fen: 'The ground gives under your boots. Fen country.' };
  let biomeHere = 'meadow';

  // ---- Acting in the world ----
  const LINES = ['"Wolves were at the fold again. Keep a fire if you sleep out."', '"Welcome to %h. Not much, but the well is sweet."', '"Maud pays for pelts. Less, the more she has."', '"There\'s a ring of old stones out past the knolls. They say it hums at night, and teaches things to fools who stand in it."', '"Smoke to the east, they say. The war is coming this way."', '"Hares freeze before they run. Be quick."'];
  let target = null;
  function findTarget() {
    const s = body.state, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), facing = (x, z, r) => { const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); return d < r && (d < 1.1 || (dx * fx + dz * fz) / d > 0.55) ? d : Infinity; };
    let best = null, bd = Infinity;
    const offer = (d, t) => { if (d < bd) { bd = d; best = t; } };
    if (!me.hasPack) offer(facing(camp.packAt.x, camp.packAt.z, 2.4), { kind: 'pack', label: 'Take your pack' });
    const h = herbs.nearest(s.x, s.z, 2.4); if (h) offer(facing(h.x, h.z, 2.4), { kind: 'herb', h, label: h.kind === 'deadwood' ? 'Gather deadwood' : h.kind === 'resin' ? 'Scrape pine resin' : `Pick ${S.ITEMS[h.kind].name.toLowerCase()}` });
    { let tr = null, td = 2.4; for (const o of world.trees) { if (o.species === 'shrub') continue; const d = Math.hypot(o.x - s.x, o.z - s.z) - o.r; if (d < td) { td = d; tr = o; } } if (tr) offer(facing(tr.x, tr.z, 2.4 + tr.r) + 0.4, { kind: 'tree', tr, label: `Cut a log from the ${tr.species}` }); }
    for (const a of animals) if (a.state === 'dead' && !a.dressed) offer(facing(a.x, a.z, 2.6), { kind: 'carcass', a, label: a.kind === 'deer' ? 'Dress the deer' : a.kind === 'wolf' ? 'Skin the wolf' : 'Skin the hare' });
    for (const f of hearths()) if (f.s > 0.05) offer(facing(f.x, f.z, 2.8) + 0.5, { kind: 'fire', label: 'Sit by the fire' });
    { const wp = woodpileAt(world.hamlet); if (working <= 0) offer(facing(wp.x, wp.z, 2.6), { kind: 'work', label: `Split logs for Osric (${S.WORK.pay} silver, ${Math.floor(market.work?.left ?? S.WORK.perDay)} armfuls wanted)` }); }
    hamlet.where(hours).forEach((v, i) => { if (!v.visible) return; if (i === 0 && v.at === 'stall' && !v.moving) offer(facing(v.x, v.z, 3.2), { kind: 'trader', label: 'Trade with Maud' }); else offer(facing(v.x, v.z, 2.4) + 0.2, { kind: 'villager', label: `Speak to ${v.owner}`, line: LINES[(i + Math.floor(hours)) % LINES.length].replace('%h', world.hamlet.name) }); });
    return best;
  }
  function interact() {
    if (!target) return;
    if (target.kind === 'pack') { S.takePack(me); camp.takePack(); audio.pick(); toast(`You shoulder your pack. ${Object.entries(S.ORIGINS[origin].pack).map(([k, n]) => `${n > 1 ? n + ' × ' : ''}${S.ITEMS[k].name.toLowerCase()}`).join(', ')}.`); toast('The lane runs east between the knolls. Tab opens your satchel.'); refresh(); return; }
    if (!me.hasPack) { toast('Your pack first: it is lying by the bedroll.'); return; }
    if (target.kind === 'herb') ask({ t: 'pick', id: target.h.id });
    if (target.kind === 'carcass') ask({ t: 'dress', id: target.a.id });
    if (target.kind === 'tree') { if (chopCd > 0) return; chopCd = 0.8; body.state.swing = 0; audio.hit(); ask({ t: 'chop', id: target.tr.id }); }
    if (target.kind === 'fire') { nearFire = true; trading = false; openPanel(true); }
    if (target.kind === 'trader') { trading = true; openPanel(true); toast(S.dayPart(hours) === 'midday' ? '"Fair day for it. What have you got?"' : '"Well met, traveller."'); }
    if (target.kind === 'villager') toast(target.line);
    if (target.kind === 'work') { if ((market.work?.left ?? 1) < 1) { toast('"That\'s plenty for today."'); return; } working = S.WORK.seconds; toast('You take up the axe. Set, lift, split.'); }
  }
  function strike() {
    if (!me.hasPack) { toast('Your pack first.'); return; }
    const s = body.state, x = s.x - Math.sin(s.yaw) * 1.6, z = s.z - Math.cos(s.yaw) * 1.6;
    if (world.pathDist(x, z) < 1 || inWater(x, z) || world.colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1) || hearths().some((f) => Math.hypot(f.x - x, f.z - z) < 3)) { toast('Not here. Find clear ground.'); return; }
    const r = S.strikeFire(me); toast(r.text);
    if (r.ok) ask({ t: 'fire', x, z }); refresh();
  }
  Object.assign(window.hearthwild.debug, { chart, toggleMap, ember: () => ember(), trade: (s, id) => trade(s, id), market: () => market, strike, ask: (r) => ask(r), setHours: (h) => { hours = h; }, hours: () => hours });
  let emberCd = 0, chopCd = 0;
  function ember() {
    if (!me.signs?.includes('ember')) return;
    if (emberCd > 0) return; const r = S.cast(me, 'ember'); if (!r.ok) { if (r.text) toast(r.text); return; }
    emberCd = r.sign.cooldown; const s = body.state, yaw = s.yaw + Math.PI; // facing direction in world terms
    burst.fire(camera); audio.swish(); setTimeout(() => audio.hurt(), 60);
    ask({ t: 'ember', x: s.x, z: s.z, yaw });
  }
  function swing() {
    body.state.swing = 0; audio.swish();
    setTimeout(() => {
      const s = body.state, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      for (const a of animals) {
        if (a.state === 'dead' || a.state === 'gone') continue; const dx = a.x - s.x, dz = a.z - s.z, d = Math.hypot(dx, dz), reach = 1.9 + KINDS[a.kind].reach;
        if (d < reach && (dx * fx + dz * fz) / d > 0.45) { audio.hit(); const dmg = 34 * S.ORIGINS[origin].damage * (s.crouch && a.state !== 'flee' ? 1.8 : 1); if (net && !net.isHost) link.ask({ t: 'hit', id: a.id, dmg }); else receive(onAsk(null, { t: 'hit', id: a.id, dmg })); break; }
      }
    }, 150);
  }

  // ---- Hurt, falling, waking ----
  let hurtFlash = 0, fallen = 0;
  function harm(dmg) {
    if (fallen > 0 || !body.state.enabled) return;
    audio.hurt(); hurtFlash = 0.6;
    if (S.wound(me, dmg)) { fallen = 3.5; body.state.enabled = false; toast('Teeth, and the grass coming up to meet you…'); }
  }
  function wake() {
    const lost = S.fall(me); body.place(roll.x, roll.z, roll.yaw + Math.PI); body.state.enabled = true; fade.style.opacity = 0;
    toast(`You wake by your own fire, aching.${lost.length ? ' Something took the meat from your pack.' : ''}`); refresh();
  }
  $('#rest').onclick = () => {
    if (net && !net.isHost) { toast('Only the host can let the night pass.'); return; }
    if (S.dayPart(hours) !== 'night' && S.dayPart(hours) !== 'dusk') { toast('You are not tired yet.'); return; }
    hours = 6.2; link?.clockChanged(); me.satiety = Math.max(0, me.satiety - 25); me.health = me.maxHealth; toast('You sleep by the fire. Grey light, birds.'); openPanel(false);
  };

  // ---- Waking up ----
  const roll = world.camp.roll, fade = $('#fade');
  body.place(roll.x, roll.z, roll.yaw + Math.PI); body.state.pitch = 1.1; body.state.eye = 0.28;
  $('#veil').classList.add('hidden'); $('#hud').classList.remove('hidden'); fade.style.opacity = 1;
  let intro = params.get('skip') || save ? 7.25 : 0;
  if (save?.pos) { body.place(save.pos.x, save.pos.z, save.pos.yaw); body.state.pitch = 0; } const yaw0 = roll.yaw + Math.PI, yaw1 = Math.atan2(-(camp.fire.x - roll.x), -(camp.fire.z - roll.z));
  sword.hand.visible = false; audio.resume();

  // ---- Frame loop ----
  const clock = new THREE.Clock(); let hudT = 0, lastDirt = false, slowT = 1, saveT = 15, growlT = 3;
  const inWater = (x, z) => world.ponds.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 0.95 && world.groundAt(x, z) < p.level);
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime; shared.time.value = t;
    if (intro >= 0) {
      intro += dt; const k = intro;
      fade.style.opacity = k < 1.5 ? 1 : k < 2.2 ? 1 - (k - 1.5) / 0.7 * 0.8 : k < 2.6 ? 0.2 + (k - 2.2) / 0.4 * 0.6 : Math.max(0, 0.8 - (k - 2.6) / 1.2);
      const r = THREE.MathUtils.smootherstep(k, 4.2, 7.2);
      body.state.eye = 0.28 + r * 1.4; body.state.pitch = 1.1 - r * 1.25; body.state.yaw = yaw0 + Math.atan2(Math.sin(yaw1 - yaw0), Math.cos(yaw1 - yaw0)) * r;
      camera.position.set(body.state.x, body.state.y + body.state.eye, body.state.z); camera.rotation.set(body.state.pitch, body.state.yaw, 0, 'YXZ');
      if (k > 7.3) { intro = -1; body.state.enabled = true; sword.hand.visible = true; if (save) toast('You pick up where you left off.'); else { toast('Your pack lies beside the bedroll.'); toast('Click to look around (or drag). E to take it.'); } }
    }
    const mv = body.update(dt, S.moveScale(me), { inWater });
    S.tick(me, dt, { exertion: mv.exertion });
    if (mv.steps) { const dirt = world.pathDist(body.state.x, body.state.z) < 1.3; audio.step(dirt, body.state.crouch); lastDirt = dirt; }
    sword.update(body.state, dt); burst.update(dt); emberCd -= dt; chopCd -= dt;
    if (!me.signs?.includes('ember') && S.dayPart(hours) === 'night' && world.rings.some((g) => Math.hypot(body.state.x - g.x, body.state.z - g.z) < g.r - 1)) { S.learnSign(me, 'ember'); toast('The stones hum. A shape burns itself behind your eyes.'); toast('You have learned the Ember sign. Q to cast it.'); audio.howl(0, 0.2); refresh(); }
    if (working > 0) { // a shift at the block: the arm swings, the logs split, and you can walk off to stop
      if (body.state.moving) { working = 0; toast('You leave the woodpile.'); }
      else { working -= dt; if ((chopT -= dt) <= 0) { chopT = 1.1; body.state.swing = 0; audio.hit(); } if (working <= 0) ask({ t: 'work', id: 'woodpile' }); }
    }
    shared.cam.value.copy(camera.position);
    if (!net || net.isHost) hours = (hours + dt / 60) % 24; else hours = (hours + dt / 60) % 24; // guests run on and are corrected every 3 s
    const light = sky.setTime(hours, dt);
    sky.follow(camera.position);
    if (fallen > 0) { fallen -= dt; fade.style.opacity = Math.min(1, 1 - fallen / 3.5 + 0.3); if (fallen <= 0) wake(); }
    if (hurtFlash > 0) { hurtFlash -= dt; $('#hurt').style.opacity = hurtFlash; }

    if (!net || net.isHost) {
      const threats = [{ x: body.state.x, z: body.state.z, loud: body.state.crouch ? 0.45 : body.state.sprinting ? 1.6 : 1, calm: !!me.effects.calm }];
      for (const [, p] of link?.others ?? []) threats.push({ x: p[0], z: p[2], loud: p[4] ? 0.45 : 1, calm: false });
      for (const v of hamlet.where(hours)) if (v.visible) threats.push({ x: v.x, z: v.z, loud: 1, calm: false });
      for (const w of animals) if (w.kind === 'wolf' && w.state !== 'gone' && w.state !== 'dead') threats.push({ x: w.x, z: w.z, loud: 1.4, calm: false });
      think(animals, world, threats, dt);
      const players = [{ id: 'me', x: body.state.x, z: body.state.z }, ...[...(link?.others ?? [])].map(([id, p]) => ({ id, x: p[0], z: p[2] }))].filter((p) => p.id !== 'me' || fallen <= 0);
      const wasOut = animals.some((w) => w.kind === 'wolf' && w.state === 'prowl');
      for (const b of thinkWolves(animals, world, { players, fires: hearths(), night: light.night }, dt)) b.id === 'me' ? harm(b.dmg) : link?.harm(b.id, b.dmg);
      if (!wasOut && animals.some((w) => w.kind === 'wolf' && w.state === 'prowl')) { const d = animals.find((w) => w.kind === 'wolf'); audio.howl(Math.sign(d.x - body.state.x) * 0.6, 0.6); setTimeout(() => audio.howl(-0.3, 0.45), 2200); }
      if ((slowT -= dt) <= 0) {
        slowT = 5; const now = Date.now();
        let regrew = false; for (const [id, when] of [...herbs.gone]) { const kind = id.split(':')[0]; if (now - when > S.REGROW[kind]) { herbs.restore(id); regrew = true; } }
        if (regrew) link?.herbsChanged();
        recover(animals, world, 5, now); S.tickMarket(market, 5 / 60);
        let out = false; for (const [id, f] of fires) if (S.fireStrength(f.litAt, now) <= 0 && now - f.litAt > S.FIRE.burn + 60000) { f.view.dispose(); fires.delete(id); out = true; }
        if (out) link?.firesChanged();
        if ((saveT -= 5) <= 0) { saveT = 15; writeSave(); }
      }
    }
    { const now = Date.now(); for (const f of fires.values()) { f.view.strength = S.fireStrength(f.litAt, now); f.view.update(t, dt); } }
    fauna.pose(animals, dt, t);
    if ((growlT -= dt) <= 0) { growlT = 2.5 + Math.random() * 3; const near = animals.find((w) => w.kind === 'wolf' && (w.state === 'hunt' || w.state === 'prowl') && Math.hypot(w.x - body.state.x, w.z - body.state.z) < 16); if (near) audio.growl(); else if (light.night > 0.8 && Math.random() < 0.08) audio.howl(Math.random() * 2 - 1, 0.25); }
    if (link) {
      link.update(dt);
      for (const [id, p] of link.others) {
        lastPose.set(id, p);
        let o = others.get(id); if (!o) { o = { mesh: wanderer(p[5]), x: p[0], y: p[1], z: p[2], yaw: p[3] }; scene.add(o.mesh); others.set(id, o); }
        const k = 1 - Math.exp(-12 * dt); o.x += (p[0] - o.x) * k; o.y += (p[1] - o.y) * k; o.z += (p[2] - o.z) * k; o.yaw += Math.atan2(Math.sin(p[3] - o.yaw), Math.cos(p[3] - o.yaw)) * k;
        o.mesh.position.set(o.x, o.y, o.z); o.mesh.rotation.y = o.yaw; o.mesh.scale.y = p[4] ? 0.7 : 1;
      }
    }
    camp.update(t, dt); hamlet.update(hours, dt); ponds.update(t); herbs.owl(!!me.effects.owleye, t); trees.update(dt, camera);
    const p = camera.position, gust = (Math.sin((p.x * WIND.x + p.z * WIND.y) * 0.17 - t * 1.7 + Math.sin(p.z * 0.045 + t * 0.3) * 2.2) * 0.5 + 0.5) ** 2;
    audio.update(dt, { gust, fireDist: Math.min(...hearths().map((f) => Math.hypot(p.x - f.x, p.z - f.z) / Math.max(f.s, 0.05))), nearTrees: 0.6 });

    if ((hudT -= dt) <= 0) {
      hudT = 0.1;
      if (body.state.enabled) { chart.reveal(body.state.x, body.state.z); const b = world.biomeAt(body.state.x, body.state.z); if (b !== biomeHere && world.weightOf(body.state.x, body.state.z, b) > 0.7) { biomeHere = b; toast(BIOME_LINES[b]); } }
      if (!mapPanel.classList.contains('hidden') && Math.random() < 0.3) drawMap();
      if (body.state.enabled) { target = findTarget(); $('#prompt').innerHTML = target ? `<kbd>E</kbd>${target.label}` : ''; }
      nearFire = hearths().some((f) => f.s > 0.05 && Math.hypot(body.state.x - f.x, body.state.z - f.z) < 3.2);
      $('#hp').style.width = `${(me.health / me.maxHealth) * 100}%`; $('#st').style.width = `${(me.stamina / me.maxStamina) * 100}%`; $('#fd').style.width = `${me.satiety}%`;
      $('#effects').innerHTML = Object.entries(me.effects).map(([e, s]) => `<div>${S.EFFECTS[e].name} <span class="small">${Math.ceil(s)}s</span></div>`).join('');
      const others = link ? link.others.size : 0;
      $('#where').textContent = `${BIOME_NAMES[world.biomeAt(body.state.x, body.state.z)]} · ${S.dayPart(hours)} ${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.floor((hours % 1) * 60)).padStart(2, '0')} · seed ${seed}${net ? ` · ${net.isHost ? 'hosting' : 'joined'} · ${others} other${others === 1 ? '' : 's'} here` : ''}`;
    }
    renderer.render(scene, camera);
  });
}

// Testing hook: ?auto=1 starts solo at once.
if (params.get('auto')) begin({ seed: +$('#seed').value | 0 });
