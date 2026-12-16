// Paper Flock: herd the paper sheep into the fold before the sun goes down.
// The world is the papercraft countryside diorama (scene.js); this file adds the fold, the flock and the rules.
const FOLD = { gate: 2.5, fenceH: 1.7 };
let pen = null, segs = [];

function penFrame([x, z, w, d, a]) {
  const ca = Math.cos(a), sa = Math.sin(a);
  return {
    x, z, w, d, a,
    world: (u, v) => [x + u * ca - v * sa, z + u * sa + v * ca],
    local: (px, pz) => { const dx = px - x, dz = pz - z; return [dx * ca + dz * sa, -dx * sa + dz * ca]; },
  };
}
const segDist = (px, pz, [ax, az, bx, bz]) => {
  const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - ax - t * vx, pz - az - t * vz);
};

/** Called from buildWorld, before the fill: the fence around the printed field, a gap for the gate facing the camera. */
export function buildFoldIn({ H, popup, EX, pen: field, mark }) {
  pen = penFrame(field);
  const { w, d, a } = pen, g = FOLD.gate;
  // sides in local (u, v): back, front, right, then the left split around the gate (it faces the meadow)
  const sides = [[-w / 2, -d / 2, w / 2, -d / 2], [-w / 2, d / 2, w / 2, d / 2], [w / 2, -d / 2, w / 2, d / 2], [-w / 2, -d / 2, -w / 2, -g], [-w / 2, g, -w / 2, d / 2]];
  for (const [u0, v0, u1, v1] of sides) {
    const [ax, az] = pen.world(u0, v0), [bx, bz] = pen.world(u1, v1), len = Math.hypot(bx - ax, bz - az);
    segs.push([ax, az, bx, bz]);
    const yaw = -Math.atan2(bz - az, bx - ax);       // the card's +x runs along the side
    popup(EX.shape.fence({ w: len, h: FOLD.fenceH, pickets: Math.max(3, Math.round(len / 0.95)) }), EX.paintWood({ wood: '#b07a48' }, { planks: 1 }),
      { x: (ax + bx) / 2, z: (az + bz) / 2, yaw });
  }
  // gate posts, a touch taller, so the opening reads
  const post = EX.shape.fence({ w: 0.5, h: FOLD.fenceH * 1.35, pickets: 1 });
  for (const s of [-1, 1]) { const [px, pz] = pen.world(-w / 2, s * g); popup(post, EX.paintWood({ wood: '#8f5a34' }, { planks: 1 }), { x: px, z: pz, yaw: -(a + Math.PI / 2) }); }
  H.walk.block((x, z) => segs.some((s) => segDist(x, z, s) < 0.45));
  // nothing gets round the back of the fold: the page behind it is hedgerow country, so a sheep can't wedge itself there
  H.walk.block((x, z) => { const [u, v] = pen.local(x, z); return (v < -d / 2 - 0.2 && v > -d / 2 - 6 && u > -w / 2 - 1.5 && u < w / 2 + 6) || (u > w / 2 + 0.2 && u < w / 2 + 6 && v > -d / 2 - 6 && v < d / 2 + 1.5); });
  H.spots.fold = [pen.x, pen.z]; pen.gate = pen.world(-w / 2 - 0.6, 0); pen.inside = pen.world(0.8, 0);
}

const inFold = (x, z) => { const [u, v] = pen.local(x, z); return Math.abs(u) < pen.w / 2 - 0.2 && Math.abs(v) < pen.d / 2 - 0.2; };

// ---- sound: tiny, soft, WebAudio only -------------------------------------------------------------------------
let ac = null;
const audio = () => { if (!ac) { try { ac = new AudioContext(); } catch { ac = null; } } if (ac && ac.state === 'suspended') ac.resume(); return ac; };
function baa(pan = 0, pitch = 1) {
  const c = audio(); if (!c) return; const t = c.currentTime;
  const o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(330 * pitch, t); o.frequency.linearRampToValueAtTime(290 * pitch, t + 0.5);
  lfo.frequency.value = 22; lg.gain.value = 14 * pitch; lfo.connect(lg).connect(o.frequency);
  f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.4; p.pan.value = Math.max(-1, Math.min(1, pan));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.06); g.gain.linearRampToValueAtTime(0.035, t + 0.35); g.gain.linearRampToValueAtTime(0, t + 0.6);
  o.connect(f).connect(g).connect(p).connect(c.destination); o.start(t); lfo.start(t); o.stop(t + 0.65); lfo.stop(t + 0.65);
}
function whistle() {
  const c = audio(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(2300, t + 0.12); o.frequency.exponentialRampToValueAtTime(1700, t + 0.32);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.03); g.gain.linearRampToValueAtTime(0, t + 0.36);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.4);
}
function chime(n) {
  const c = audio(); if (!c) return; const t = c.currentTime;
  [523, 659, 784, 1047].slice(0, n).forEach((fq, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = fq;
    g.gain.setValueAtTime(0, t + i * 0.12); g.gain.linearRampToValueAtTime(0.05, t + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + i * 0.12 + 0.9);
    o.connect(g).connect(c.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 1); });
}

// ---- HUD -------------------------------------------------------------------------------------------------------
function hud() {
  const css = document.createElement('style');
  css.textContent = `
  .pf { position: fixed; font: 600 16px/1.25 Georgia, 'Times New Roman', serif; color: #3a2412; pointer-events: none; z-index: 5; }
  .pf-card { background: #f6ecd6; border-radius: 3px; box-shadow: 0 1px 0 #fffaf0 inset, 0 0 0 1.5px #6b4426, 3px 4px 0 rgba(120,70,30,.28), 6px 9px 14px rgba(90,50,20,.18); }
  #pf-tag { left: 18px; top: 16px; padding: 10px 14px 12px; transform: rotate(-1.2deg); min-width: 190px; }
  #pf-tag .row { display: flex; justify-content: space-between; gap: 14px; align-items: baseline; }
  #pf-tag b { font-size: 26px; }
  #pf-sun { position: relative; height: 10px; margin-top: 8px; background: #e2d2ae; border-radius: 5px; box-shadow: 0 0 0 1.2px #6b4426; overflow: hidden; }
  #pf-sun i { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #e8a33c, #d3572e); border-radius: 5px; }
  #pf-clap { margin-top: 7px; font-size: 13px; font-weight: 400; font-style: italic; opacity: .8; }
  #pf-msg { left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(.6deg); padding: 24px 34px 22px; text-align: center; max-width: 440px; transition: opacity .35s; }
  #pf-msg h1 { margin: 0 0 8px; font-size: 34px; letter-spacing: .02em; }
  #pf-msg p { margin: 6px 0; font-weight: 400; }
  #pf-msg .k { display: inline-block; padding: 0 6px; border-radius: 3px; box-shadow: 0 0 0 1.2px #6b4426; background: #fffaf0; font-style: normal; font-size: 14px; }
  #pf-msg .go { margin-top: 14px; font-style: italic; color: #8a3a1e; }
  .pf-pop { position: fixed; font: italic 700 18px Georgia, serif; color: #fff6e4; text-shadow: 0 1px 2px #5a3a20, 0 0 6px #5a3a20; pointer-events: none; z-index: 4; transition: transform 1s ease-out, opacity 1s; }
  `;
  document.head.appendChild(css);
  const hint = document.getElementById('hint'); if (hint) hint.remove();
  const tag = document.createElement('div'); tag.id = 'pf-tag'; tag.className = 'pf pf-card';
  tag.innerHTML = `<div class="row"><span>In the fold</span><b id="pf-n">0 / 0</b></div><div class="row" style="font-size:13px;font-weight:400"><span id="pf-round">Day 1</span><span id="pf-best"></span></div><div id="pf-sun"><i></i></div><div id="pf-clap">space: whistle</div>`;
  const msg = document.createElement('div'); msg.id = 'pf-msg'; msg.className = 'pf pf-card';
  document.body.append(tag, msg);
  return { tag, msg, n: tag.querySelector('#pf-n'), sun: tag.querySelector('#pf-sun i'), clap: tag.querySelector('#pf-clap'), round: tag.querySelector('#pf-round'), best: tag.querySelector('#pf-best') };
}

/** The flock and the rules. Called after the world is built, before H.start(). */
export function startGame({ H, popup, EX, P2 }) {
  if (!pen) return;
  window.__noClickFold = true;
  const THREE = H.THREE, ui = hud();
  const hero = () => H.hero.group.position;
  const MAX = 14;                                   // the most sheep any day brings; extras wait off the page
  const sheep = [];
  const wools = ['#f3e8d2', '#efe2c6', '#f6eedc', '#e9dcc0'];
  for (let i = 0; i < MAX; i++) {
    const big = i % 5 === 0 ? 1.15 : 1;
    const h = popup(...EX.critter.sheep(2.1 * big, { wool: wools[i % 4], skin: i % 7 === 3 ? '#2e2018' : '#5a3a26' }), { x: pen.x + (i % 4) - 1.5, z: pen.z + Math.floor(i / 4) - 1.5, yaw: 0, sway: 0.15, order: 0.3 + i * 0.05 });
    sheep.push({ h, pos: new THREE.Vector3(200 + i * 3, 0, 0), vx: 0, vz: 0, head: Math.random() * 6.28, graze: 0, face: 1, scare: 0, hop: Math.random() * 6, penned: false, active: false, baa: 2 + Math.random() * 6 });
  }

  const DAYS = [{ n: 6, t: 100 }, { n: 8, t: 110 }, { n: 10, t: 120 }, { n: 12, t: 130 }, { n: 14, t: 140 }];
  const S = { state: 'intro', day: 0, time: 0, left: 0, clapCD: 0, best: +localStorage.getItem('paperflock.best') || 0, endT: 0 };
  const day = () => DAYS[Math.min(S.day, DAYS.length - 1)];

  const A = H.walkArea || { x0: -18, x1: 22, z0: -24, z1: 7 };
  // the meadow a sheep can actually be driven home from: a flood fill over the walk field from the gate (not across the river)
  let reach = null;
  const cellOf = (x, z) => Math.round(x - A.x0) + ',' + Math.round(z - A.z0);
  function reachable() {
    if (reach) return reach;
    reach = new Set(); const q = [pen.gate.map(Math.round)];
    const ok = (x, z) => x >= A.x0 && x <= A.x1 && z >= A.z0 && z <= A.z1 && (H.walk.surface(x, z)?.y ?? 9) < 0.2;
    while (q.length) {
      const [x, z] = q.pop(), k = cellOf(x, z);
      if (reach.has(k) || !ok(x, z)) continue; reach.add(k);
      q.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
    }
    return reach;
  }
  function scatter(seed) {
    const rnd = P2.rng(seed), n = day().n, hp = hero(), placed = [];
    sheep.forEach((s, i) => {
      s.active = i < n; s.penned = false; s.vx = s.vz = 0; s.scare = 0;
      if (!s.active) { s.pos.set(200 + i * 3, 0, 0); s.h.group.position.copy(s.pos); s.h.group.visible = false; return; }
      for (let k = 0; k < 400; k++) {
        const x = A.x0 + 2 + rnd() * (A.x1 - A.x0 - 4), z = A.z0 + 3 + rnd() * (A.z1 - A.z0 - 5), sf = H.walk.surface(x, z);
        if (!sf || sf.y > 0.2 || !H.walk._feet(x, z, 0) || !reachable().has(cellOf(x, z)) || Math.hypot(x - pen.x, z - pen.z) < 9 || Math.hypot(x - hp.x, z - hp.z) < 7 || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 3)) continue;
        placed.push([x, z]); s.pos.set(x, 0, z); break;
      }
      s.h.group.position.copy(s.pos); s.h.group.visible = true;
    });
  }

  const show = (html) => { ui.msg.innerHTML = html; ui.msg.style.opacity = 1; };
  const hide = () => { ui.msg.style.opacity = 0; };
  const keys = `<p><span class="k">WASD</span> / <span class="k">arrows</span> walk &nbsp; <span class="k">space</span> whistle</p>`;
  function intro() {
    S.state = 'intro';
    show(`<h1>Paper Flock</h1><p>The sheep have wandered all over the page.<br>Walk behind them to drive them into the fold before the sun goes down.</p>${keys}<p style="font-size:14px">Sheep shy away from you. A whistle scatters them hard, so use it sparingly.</p><div class="go">press Enter to start</div>`);
  }
  function begin() {
    S.state = 'play'; S.time = 0; S.left = day().t; hide();
    ui.round.textContent = `Day ${S.day + 1}`; baa(0, 1);
  }
  // the page folds flat, the sheep are set out again, and it rises
  let folding = 0;
  function refold(next) {
    folding = 1; window.__papercraft.toggle();
    setTimeout(() => { scatter(1000 + S.day * 77 + Math.floor(Math.random() * 1e4)); window.__papercraft.place(9.5, 3); window.__papercraft.toggle(); setTimeout(() => { folding = 0; next(); }, 1300); }, 1500);
  }
  function end(win) {
    S.state = 'end'; S.endT = 0;
    if (win) {
      const score = Math.round(S.left) * 10 + day().n * 50 + S.day * 100;
      chime(4);
      if (S.day + 1 > S.best) { S.best = S.day + 1; localStorage.setItem('paperflock.best', S.best); }
      show(`<h1>All home</h1><p>${day().n} sheep in the fold with ${Math.round(S.left)} s of daylight to spare.</p><div class="go">press Enter for Day ${S.day + 2}</div>`);
      S.win = true;
    } else {
      const got = sheep.filter((s) => s.active && s.penned).length;
      chime(1);
      show(`<h1>Nightfall</h1><p>${got} of ${day().n} made it home on day ${S.day + 1}.</p><div class="go">press Enter to try the day again</div>`);
      S.win = false;
    }
  }

  addEventListener('keydown', (e) => {
    audio();
    if (e.code === 'Enter' && !folding) {
      if (S.state === 'intro') begin();
      else if (S.state === 'end') { hide(); if (S.win) S.day++; refold(begin); }
    }
    if (e.code === 'Space') { e.preventDefault(); if (S.state === 'play' && S.clapCD <= 0) { S.clapCD = 2.5; whistle(); clap(); } }
  });

  function clap() {
    const hp = hero();
    for (const s of sheep) {
      if (!s.active) continue;
      const dx = s.pos.x - hp.x, dz = s.pos.z - hp.z, d = Math.hypot(dx, dz);
      if (d < 12 && d > 0.01) { const k = (1 - d / 12) * 9 + 2; s.vx += dx / d * k; s.vz += dz / d * k; s.scare = 1.2; s.graze = 0; }
    }
  }

  function pop(text, x, z) {
    const v = new THREE.Vector3(x, 2.5, z).project(H.camera), el = document.createElement('div');
    const r = H.renderer.domElement.getBoundingClientRect();
    el.className = 'pf-pop'; el.textContent = text; el.style.left = (r.left + (v.x + 1) / 2 * r.width) + 'px'; el.style.top = (r.top + (1 - v.y) / 2 * r.height) + 'px';
    document.body.appendChild(el); requestAnimationFrame(() => { el.style.transform = 'translateY(-40px)'; el.style.opacity = 0; }); setTimeout(() => el.remove(), 1100);
  }

  scatter(1234);
  intro();
  const FLEE_R = 6.5, RUN = 5.2, WALK = 0.9;
  H.onStep((t, dt) => {
    if (!dt) return;
    S.clapCD = Math.max(0, S.clapCD - dt);
    const playing = S.state === 'play' && !folding, hp = hero();
    if (playing) { S.left -= dt; if (S.left <= 0) { S.left = 0; end(false); } }
    let penned = 0, active = 0;
    for (const s of sheep) {
      if (!s.active) continue; active++;
      const calm = s.penned ? 0.35 : 1;                        // a sheep in the fold settles: it shies less
      let ax = 0, az = 0;
      if (!folding && S.state !== 'intro') {
        const dx = s.pos.x - hp.x, dz = s.pos.z - hp.z, d = Math.hypot(dx, dz), R = FLEE_R * calm;
        if (d < R && d > 0.01) { const k = (1 - d / R); ax += dx / d * k * 18; az += dz / d * k * 18; s.graze = 0; if (k > 0.5) s.scare = Math.max(s.scare, 0.4); }
      }
      // the flock: drift toward neighbours, never stack
      let cx = 0, cz = 0, cn = 0;
      for (const o of sheep) {
        if (o === s || !o.active) continue;
        const dx = o.pos.x - s.pos.x, dz = o.pos.z - s.pos.z, d = Math.hypot(dx, dz);
        if (d < 1.6 && d > 0.01) { ax -= dx / d * (1.6 - d) * 10; az -= dz / d * (1.6 - d) * 10; }
        else if (d < 9 && o.penned === s.penned) { cx += o.pos.x; cz += o.pos.z; cn++; }
      }
      if (cn) { ax += (cx / cn - s.pos.x) * 0.25; az += (cz / cn - s.pos.z) * 0.25; }
      // grazing and ambling
      s.graze -= dt;
      if (s.graze <= 0) { s.graze = 1.5 + Math.random() * 3.5; s.head += (Math.random() - 0.5) * 2.4; s.amble = Math.random() < 0.45; }
      if (s.amble && s.scare <= 0) { ax += Math.cos(s.head) * 2.2 * calm; az += Math.sin(s.head) * 2.2 * calm; }
      s.scare = Math.max(0, s.scare - dt);
      // integrate: damped velocity, capped by mood
      const damp = Math.exp(-dt * 3.2);
      s.vx = s.vx * damp + ax * dt; s.vz = s.vz * damp + az * dt;
      const sp = Math.hypot(s.vx, s.vz), cap = s.scare > 0 ? RUN * 1.25 : (ax * ax + az * az > 9 ? RUN : WALK * 1.6);
      if (sp > cap) { s.vx *= cap / sp; s.vz *= cap / sp; }
      const bx = s.pos.x, bz = s.pos.z;
      if (sp > 0.02) { if (H.walk.surface(s.pos.x, s.pos.z)) H.walk.move(s.pos, s.vx * dt, s.vz * dt); else { s.pos.x += s.vx * dt; s.pos.z += s.vz * dt; } }   // never stuck inside a blocker
      if (s.penned && !inFold(s.pos.x, s.pos.z)) { s.pos.x = bx; s.pos.z = bz; s.vx *= -0.3; s.vz *= -0.3; }   // home is home: a penned sheep stays in
      // bumped into something: lose the blocked part, pick a new idle heading
      if (sp > 0.3 && Math.hypot(s.pos.x - bx, s.pos.z - bz) < sp * dt * 0.3) {
        // pinned against a fence or a wall: slip sideways, to the side away from the shepherd
        const side = Math.sign((s.vx * (hp.z - s.pos.z) - s.vz * (hp.x - s.pos.x))) || 1;
        if (!H.walk.move(s.pos, s.vz * dt * side, -s.vx * dt * side)) H.walk.move(s.pos, -s.vz * dt * side, s.vx * dt * side);
        s.vx *= 0.6; s.vz *= 0.6; s.head += Math.PI * (0.5 + Math.random());
      }
      const g = s.h.group;
      g.position.x = s.pos.x; g.position.z = s.pos.z;
      const speed = Math.hypot(s.vx, s.vz);
      if (Math.abs(s.vx) > 0.25) s.face = Math.sign(s.vx);
      s.h.pivot.scale.x += (s.face - s.h.pivot.scale.x) * (1 - Math.exp(-dt * 12));
      s.hop += dt * (4 + speed * 2.2);
      g.position.y = (s.pos.y || 0) + (speed > 1.2 ? Math.abs(Math.sin(s.hop)) * 0.22 * Math.min(1, speed / RUN) : 0);
      // bleats: now and then, and when spooked
      s.baa -= dt * (s.scare > 0 ? 3 : 1);
      if (s.baa <= 0) { s.baa = 6 + Math.random() * 14; if (S.state !== 'intro' && Math.random() < 0.5) baa((s.pos.x - hp.x) / 20, 0.85 + Math.random() * 0.35); }
      const was = s.penned; s.penned = inFold(s.pos.x, s.pos.z);
      if (playing && s.penned && !was) { chime(1); pop('home', s.pos.x, s.pos.z); }
      if (s.penned) penned++;
    }
    ui.n.textContent = `${penned} / ${active}`;
    ui.sun.style.width = (S.state === 'play' ? 100 * S.left / day().t : S.state === 'intro' ? 100 : ui.sun.style.width.replace('%', '')) + '%';
    ui.clap.textContent = S.clapCD > 0 ? 'whistle: catching breath...' : 'space: whistle';
    ui.best.textContent = S.best ? `best: day ${S.best}` : '';
    if (playing && penned === active && active > 0) end(true);
  });
  window.__flock = { S, sheep, inFold, pen, begin, clap };
}
