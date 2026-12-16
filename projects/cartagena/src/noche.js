// noche: Noche de Ahogados, the game layer over Ciudad Amurallada. attach(api) gets the town page's scene, camera,
// player and town data (see gameApi() in the page) and adds: the clock (day → dusk → the apagón at 19:00 → night →
// dawn) driving the sky, the drowned coming over the sea wall (rules in noche-rules.js), faroles to light with
// kerosene, a transformer to fix with a fuse, a machete, a pump shotgun and a flare gun, a torch, pickups watched by
// yellow butterflies, and a HUD whose captions are told rather than shown.
//   K skips ahead (day → dusk with the day's pickups, night → dawn). F torch. E use. 1 2 3 weapons. R reload.
import * as THREE from 'three'

export async function attach(api) {
  const { scene, plan, camera, me, keys, canvas, town } = api
  const rules = await api.load('noche-rules'), models = await api.load('firearm-models'), viewmodel = await api.load('firearm-viewmodel'), audioMod = await api.load('combat-audio')
  const P = api.params, seed = api.seed, ME = 'me'
  let sayT = 0, hudDirty = true, hurtT = 0
  const plan2world = (x, y, z = 0, out = new THREE.Vector3()) => out.set(x, z, -y)

  // ---------- the world ----------
  const grid = api.walkGrid(1)
  const walkAt = (x, y) => rules.walkable(grid, x, y)
  const { wx, wy, ww, wh, t: wt, height: wallH } = api.wall
  const spawns = []   // along the inner face of the sea wall, where there is street to land on
  for (let x = wx + wt + 4; x < wx + ww - wt - 4; x += 3) { const [px, py] = api.wp(x, wy + wh - wt + 0.2), [lx, ly] = api.wp(x, wy + wh - wt - 1.6); if (walkAt(lx, ly)) spawns.push([px, py, wallH]) }
  // the barrio: blocks of quarter G; the player starts on the street of its block nearest the sea
  const blocks = town.blocks.map((b, k) => ({ ...b, q: api.quarters[k] })), barrio = blocks.filter(b => b.q === 'G' && b.kind === 'houses')
  const home = barrio.reduce((a, b) => (b.rect[1] > a.rect[1] ? b : a), barrio[0] ?? blocks[0])
  const streetPts = []
  for (const b of barrio) { const [x, y, w, h] = b.rect, o = town.sidewalk + 1.2
    for (let k = 0; k < 8; k++) { const u = (k + 0.5) / 8; for (const [px, py] of [[x + w * u, y - o], [x + w * u, y + h + o], [x - o, y + h * u], [x + w + o, y + h * u]]) { const q = api.wp(px, py); if (walkAt(...q)) streetPts.push(q) } } }
  const start = (() => { const [x, y, w] = home.rect, q = api.wp(x + w * 0.3, y - town.sidewalk - town.street / 2); return walkAt(...q) ? q : streetPts[0] ?? [me.x, -me.z] })()
  me.set(start[0], 1.7, -start[1])
  { const [x, y, w] = home.rect, q = api.wp(x + w, y - town.sidewalk - town.street / 2); api.look(Math.atan2(-(q[0] - start[0]), q[1] - start[1]) - api.yaw, -api.pitch) }   // look down the street
  const world = rules.createWorld({ seed, grid, lanterns: api.lamps, transformers: api.transformers, spawns, start, night: 1 })
  world.stock(streetPts)
  // the barrio's transformer: the one nearest home (marked; the others stay dead until later nights)
  const trK = api.transformers.reduce((bi, tr, i) => Math.hypot(tr.x - start[0], tr.y - start[1]) < Math.hypot(api.transformers[bi].x - start[0], api.transformers[bi].y - start[1]) ? i : bi, 0)

  // ---------- sky: a clock blended between the page's times of day ----------
  const TM = Object.fromEntries(api.TIMES.map(t => [t.name, t]))
  const KEYS = [   // hour → sky
    [5.0, { ...TM.night }], [5.8, { ...TM.dusk, az: 110 }], [6.8, { ...TM['golden hour'], az: 105, el: 10 }], [9, TM.midday], [15, TM.midday],
    [16.6, { ...TM['golden hour'], el: 26 }], [17.6, TM['golden hour']], [18.6, TM.dusk], [19.3, TM.night], [29, TM.night]]
  const NUM = ['el', 'az', 'sun', 'hemi', 'exp', 'lit', 'env']
  function skyAt(h) {
    if (h < 5) h += 24
    let k = KEYS.findIndex(([kh]) => kh > h); if (k <= 0) k = k < 0 ? KEYS.length - 1 : 1
    const [h0, a] = KEYS[k - 1], [h1, b] = KEYS[k], f = Math.min(1, Math.max(0, (h - h0) / (h1 - h0))), o = { name: a.name }
    for (const n of NUM) o[n] = (a[n] ?? 0.4) + ((b[n] ?? 0.4) - (a[n] ?? 0.4)) * f
    return o
  }
  let lastEnvH = -99, flicker = 0
  function updateSky(dt) {
    const ph = world.state.phase, h = world.hour(), T = skyAt(ph === 'night' || ph === 'dawn' ? (h < 12 ? h + 24 : h) : h)
    // the apagón: the power dies at 19:00 with a stutter; by day everything works
    const dark = ph === 'night' || ph === 'dawn'
    if (ph === 'dusk' && world.state.t > rules.CLOCK.dusk.secs - 4) flicker += dt; else flicker = 0
    T.power = dark ? 0 : flicker > 0 ? (Math.sin(flicker * 37) > 0.2 ? 1 : 0.1) : 1
    if (dark) { T.hemi = 0.05; T.exp = 1.25; T.lit = Math.min(T.lit, 2.0) }   // the apagón is dark: only the faroles, flares and the torch
    const envNeeded = Math.abs(h - lastEnvH) > 0.2
    api.applySky(T, envNeeded); if (envNeeded) lastEnvH = h
    if (dark) scene.fog.density *= 1.7   // sea fog comes in with the drowned
  }

  // ---------- faroles: the per-lantern mask, and a flame where one burns ----------
  const flameGeo = new THREE.SphereGeometry(0.09, 10, 8), flameMat = new THREE.MeshBasicMaterial({ color: '#ffd38a' })
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, api.lamps.length); flames.count = 0; flames.frustumCulled = false; plan.add(flames)
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,220,160,1)'); r.addColorStop(0.3, 'rgba(255,170,80,0.5)'); r.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c) })()
  const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), api.lamps.length); halos.count = 0; halos.frustumCulled = false; scene.add(halos)
  let maskKey = ''
  const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1)
  function updateLanterns(t) {
    const lit = world.state.lit, dark = world.state.phase === 'night' || world.state.phase === 'dawn'
    const mask = dark ? lit : null, key = mask ? lit.join('') : 'all'
    if (key !== maskKey) { maskKey = key; api.setLanternOn(mask ? Array.from(mask) : api.lamps.map(() => 1)) }
    let n = 0
    if (dark) api.lamps.forEach((l, i) => { if (!lit[i]) return
      const fl = 1 + Math.sin(t * 0.013 + i) * 0.08 + Math.sin(t * 0.031 + i * 3) * 0.05, dr = world.state.drown[i] > 0 ? 0.4 + Math.random() * 0.6 : 1
      flames.setMatrixAt(n, M4.compose(V.set(l.x, l.y, 3.45), Q.identity(), S1.set(fl * dr, fl * dr, fl * dr * 1.3)))
      halos.setMatrixAt(n, M4.compose(plan2world(l.x, l.y, 3.45, V), camera.quaternion, S1.setScalar(1.5 * fl * dr))); n++ })
    flames.count = halos.count = n; flames.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true
  }

  // ---------- the drowned ----------
  const L = new api.GLTFLoader(), bases = []
  for (const id of ['qt-thrift-casual', 'qt-thrift-manager', 'qt-thrift-cashier']) {
    const g = await L.loadAsync(api.partUrl(id)), box = new THREE.Box3().setFromObject(g.scene)
    bases.push({ g, scale: 1.78 / (box.max.y - box.min.y) })
  }
  const SEA = ['#4f6461', '#5b6d6a', '#465a5c', '#6a7569']
  function drown(obj, k) {   // grey-green skin, sea-faded clothes, wet sheen, pale eyes
    obj.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.frustumCulled = false
      const o = m.material, n = o.name ?? '', mat = new THREE.MeshStandardMaterial({ skinning: true, roughness: 0.32, metalness: 0.05 })
      if (/Skin/.test(n)) mat.color.set(SEA[k % SEA.length])
      else if (/Eye$/.test(n) || n === 'Eye') { mat.color.set('#d8efe6'); mat.emissive.set('#9fd8c8'); mat.emissiveIntensity = 1.2 }
      else if (/Hair|Eyebrow/.test(n)) mat.color.set('#1e2624')
      else { const c = o.color?.clone() ?? new THREE.Color('#777'); const hsl = {}; c.getHSL(hsl); mat.color.setHSL(0.42 + hsl.h * 0.1, 0.12 + hsl.s * 0.15, 0.07 + hsl.l * 0.14); mat.roughness = 0.45 }
      m.material = mat })
  }
  const pool = new Map()   // enemy id → visual
  let bonesLogged = false
  function visual(e) {
    let v = pool.get(e[0]); if (v) return v
    const k = e[7] % bases.length, base = bases[k], obj = api.cloneSkinned(base.g.scene); obj.scale.setScalar(base.scale * (0.96 + (e[0] % 5) * 0.03)); drown(obj, e[0])
    const mixer = new THREE.AnimationMixer(obj), clip = n => base.g.animations.find(a => a.name === n)
    const acts = Object.fromEntries(['Walk', 'Run', 'Idle', 'HitRecieve', 'Interact'].map(n => [n, mixer.clipAction(clip(n))]))
    acts.HitRecieve.setLoop(THREE.LoopOnce); acts.HitRecieve.clampWhenFinished = false
    const bones = {}; obj.traverse(o => { if (o.isBone) { if (o.name === 'UpperArmL') bones.l = o; if (o.name === 'UpperArmR') bones.r = o; if (o.name === 'Head') bones.head = o; if (o.name === 'Chest') bones.spine = o } })
    if (!bonesLogged && P.has('bones')) { bonesLogged = true; const names = []; obj.traverse(o => o.isBone && names.push(o.name)); console.log('BONES ' + names.join(',')) }
    v = { obj, mixer, acts, cur: null, bones, deadT: 0, k, lastHp: e[5], phase: Math.random() * 6 }
    play(v, 'Walk'); acts.Walk.time = Math.random() * 2
    scene.add(obj); pool.set(e[0], v); return v
  }
  function play(v, n, fade = 0.25) { if (v.cur === n) return; const a = v.acts[n]; if (!a) return; a.reset().fadeIn(fade).play(); if (v.cur) v.acts[v.cur].fadeOut(fade); v.cur = n }
  const yawOf = r => Math.atan2(Math.cos(r), -Math.sin(r))
  const puddles = []
  function updateEnemies(dt, snap) {
    const live = new Set()
    for (const e of snap.enemies) {
      const [id, x, y, z, yaw, hp, mode, , speed] = e; live.add(id); const v = visual(e)
      if (mode === 'dead') {
        if (!v.deadT) { v.mixer.stopAllAction(); burst(x, y, 'die') }
        v.deadT += dt; const f = Math.min(1, v.deadT / 1.2)
        v.obj.rotation.x = -f * 1.45 * (id % 2 ? 1 : -1) * 0.9; v.obj.position.set(x, 0.05 - Math.max(0, v.deadT - 1.2) * 0.35, -y)   // fall, then sink into the street like water
        continue
      }
      v.obj.position.set(x, z + 0.05, -y); v.obj.rotation.y = yawOf(yaw)
      if (hp < v.lastHp) { v.acts.HitRecieve.reset().setEffectiveWeight(0.9).fadeIn(0.05).play(); setTimeout(() => v.acts.HitRecieve.fadeOut(0.25), 250) } v.lastHp = hp
      if (mode === 'fall') play(v, 'Idle', 0.1)
      else if (mode === 'drown') play(v, 'Interact')
      else if (speed > 1.9) { play(v, 'Run'); v.acts.Run.timeScale = speed / 4.2 }
      else if (speed > 0.05) { play(v, 'Walk'); v.acts.Walk.timeScale = 0.55 + speed * 0.35 }
      else play(v, 'Idle')
      v.mixer.update(dt)
      // the shamble: arms raised forward, head lolling, a sway
      v.phase += dt * (1 + speed)
      if (mode !== 'drown') { const [ax, k] = window.__armById?.[id] ?? ['x', -1.25]; /* arms reaching forward (tests pose them via __armById) */ if (v.bones.l) v.bones.l.rotation[ax] += k; if (v.bones.r) v.bones.r.rotation[ax] += k }
      if (v.bones.head) { v.bones.head.rotation.z += Math.sin(v.phase * 0.7) * 0.25; v.bones.head.rotation.x += 0.25 }
      if (v.bones.spine) v.bones.spine.rotation.z += Math.sin(v.phase * 1.3) * 0.08
      // groan now and then
      if (Math.random() < dt * 0.12) audio?.groan(plan2world(x, y, 1.6), 0.7 + (id % 7) * 0.06)
    }
    for (const [id, v] of pool) if (!live.has(id)) { v.obj.removeFromParent(); v.obj.traverse(m => m.isMesh && m.material.dispose()); pool.delete(id) }
  }

  // ---------- particles: seawater bursts, yellow flowers, yellow butterflies ----------
  const PART = 600, pPos = new Float32Array(PART * 3), pCol = new Float32Array(PART * 3), parts = []
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3))
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false })); pts.frustumCulled = false; scene.add(pts)
  const YEL = new THREE.Color('#f5cc2a'), SEAC = new THREE.Color('#9cc8c4'), BLOOD = new THREE.Color('#38524e')
  function burst(x, y, kind) {
    const n = kind === 'die' ? 40 : kind === 'hit' ? 10 : 18
    for (let k = 0; k < n && parts.length < PART; k++) {
      const flower = kind === 'die' && k % 3 === 0
      parts.push({ x, y, z: 0.6 + Math.random() * 1.1, vx: (Math.random() - 0.5) * 2.4, vy: (Math.random() - 0.5) * 2.4, vz: Math.random() * 3, life: flower ? 3 : 1.1, c: flower ? YEL : kind === 'hit' ? BLOOD : SEAC, g: flower ? 1.2 : 9.8 })
    }
  }
  function flowerRain(dt) {   // dawn: it rained tiny yellow flowers
    for (let k = 0; k < 30 * dt * 10 && parts.length < PART; k++) parts.push({ x: me.x + (Math.random() - 0.5) * 30, y: -me.z + (Math.random() - 0.5) * 30, z: 12 + Math.random() * 6, vx: 0.3, vy: 0.1, vz: -1.4, life: 9, c: YEL, g: 0, sway: Math.random() * 6 })
  }
  function updateParticles(dt, t) {
    for (const p of parts) { p.vz -= p.g * dt; p.x += p.vx * dt + (p.sway !== undefined ? Math.sin(t * 0.002 + p.sway) * dt * 0.6 : 0); p.y += p.vy * dt; p.z += p.vz * dt; if (p.z < 0.06) { p.z = 0.06; p.vx *= 0.5; p.vy *= 0.5; p.vz = 0 } p.life -= dt }
    for (let k = parts.length - 1; k >= 0; k--) if (parts[k].life <= 0) parts.splice(k, 1)
    parts.forEach((p, k) => { pPos[k * 3] = p.x; pPos[k * 3 + 1] = p.z; pPos[k * 3 + 2] = -p.y; pCol[k * 3] = p.c.r; pCol[k * 3 + 1] = p.c.g; pCol[k * 3 + 2] = p.c.b })
    pGeo.setDrawRange(0, parts.length); pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true
  }
  // butterflies: little folded yellow quads over every pickup, flapping
  const bfGeo = new THREE.BufferGeometry(); bfGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.07, 0.01, 0.05, -0.07, 0.01, -0.04, 0, 0, 0, 0.07, 0.01, 0.05, 0.07, 0.01, -0.04], 3))
  bfGeo.computeVertexNormals()
  const BF = 6, butterflies = new THREE.InstancedMesh(bfGeo, new THREE.MeshBasicMaterial({ color: '#ffd21f', side: THREE.DoubleSide }), 60 * BF); butterflies.frustumCulled = false; scene.add(butterflies)
  // the pickups themselves
  const itemMats = { kerosene: new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.45, metalness: 0.3 }), fuse: new THREE.MeshStandardMaterial({ color: '#d9d2c0', roughness: 0.5, metalness: 0.4 }), shells: new THREE.MeshStandardMaterial({ color: '#2a5d3c', roughness: 0.7 }), flares: new THREE.MeshStandardMaterial({ color: '#e06a1a', roughness: 0.5 }) }
  const itemGeos = { kerosene: new THREE.BoxGeometry(0.32, 0.42, 0.16), fuse: new THREE.CylinderGeometry(0.06, 0.06, 0.22, 12), shells: new THREE.BoxGeometry(0.22, 0.12, 0.14), flares: new THREE.BoxGeometry(0.3, 0.1, 0.2) }
  const itemMeshes = new Map()
  function updateItems(t, snap) {
    const live = new Set(snap.items.map(i => i[0]))
    for (const [id, m] of itemMeshes) if (!live.has(id)) { m.removeFromParent(); itemMeshes.delete(id) }
    let n = 0
    for (const [id, kind, x, y] of snap.items) {
      let m = itemMeshes.get(id); if (!m) { m = new THREE.Mesh(itemGeos[kind], itemMats[kind]); m.castShadow = true; m.position.set(x, 0.3, -y); scene.add(m); itemMeshes.set(id, m) }
      m.rotation.y = t * 0.0008 + id
      for (let b = 0; b < BF && n < butterflies.count; b++, n++) {
        const a = t * 0.0011 * (1 + b * 0.13) + b * 2.1 + id, r = 0.5 + 0.3 * Math.sin(a * 1.7), flap = Math.sin(t * 0.03 + b * 5) * 0.9
        butterflies.setMatrixAt(n, M4.compose(V.set(x + Math.cos(a) * r, 0.9 + Math.sin(a * 2.3) * 0.35 + b * 0.08, -y + Math.sin(a) * r), Q.setFromEuler(new THREE.Euler(0, -a, flap)), S1.set(1.4, 1, 1.4)))
      }
    }
    for (let k = n; k < butterflies.count; k++) butterflies.setMatrixAt(k, M4.makeScale(0, 0, 0))
    butterflies.instanceMatrix.needsUpdate = true
  }
  // the transformer: a hum and a spark marker
  const trMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: '#7fd4ff' }))
  { const tr = api.transformers[trK]; trMark.position.set(tr.x + 0.3, tr.h - 1.0, -tr.y); scene.add(trMark) }

  // ---------- flares (the projectile and its light) ----------
  const flareLights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#ff4a2a', 0, 18, 1.5); scene.add(l); return l })
  const flareBalls = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffb0a0' })); m.visible = false; scene.add(m); return m })
  function updateFlares(t, snap) {
    flareLights.forEach((l, k) => { const f = snap.flares[k]; if (!f) { l.intensity = 0; flareBalls[k].visible = false; return }
      const [, x, y, z, landed, life] = f; l.position.set(x, z + 0.3, -y); l.intensity = (landed ? 40 : 12) * Math.min(1, life / 3) * (0.85 + Math.random() * 0.3)
      flareBalls[k].visible = true; flareBalls[k].position.set(x, z, -y)
      if (landed && Math.random() < 0.5) parts.push({ x, y, z: z + 0.1, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, vz: 1 + Math.random(), life: 0.8, c: new THREE.Color('#ffd0c0'), g: -0.5 }) })
  }

  // ---------- the torch ----------
  const torch = new THREE.SpotLight('#fff1d8', 0, 26, 0.42, 0.55, 1.4); torch.position.set(-0.3, 0.12, 0.25); camera.add(torch); camera.add(torch.target); torch.target.position.set(0, 0, -5)
  let torchOn = false

  // ---------- arms ----------
  let audio = null
  try { audio = audioMod.attach(camera, { volume: 0.7 }) } catch (e) { console.warn('audio', e) }
  const shotgunModel = models.build('shotgun')
  const ammo = () => world.player(ME)
  const shotgun = viewmodel.attach(camera, {
    model: shotgunModel, fire: { mode: 'pump', rpm: 70, mag: 6, reloadEach: 0.5, cycle: 0.75, spread: 0.07, ads: 0.035, recoil: 0.05, pellets: 9 },
    magazine: { type: 'shell', n: 4 }, available: () => ({ shell: ammo().shells }), takeAmmo: (type, n) => { const p = ammo(), k = Math.min(n, p.shells); p.shells -= k; return k },
    hip: [0.16, -0.17, -0.42],
    onShot: ({ origin, directions }) => { audio?.shot({ kind: 'shotgun', position: origin }); resolveShot(origin, directions, 13, 'shotgun') },
    onKick: (dp, dy) => api.look(dy, dp), onMechanics: a => audio?.mechanics(a, camera.position), onDry: () => audio?.dry(camera.position),
  })
  const machete = (() => {   // a machete: a long blade with a curved spine, black handle with brass rivets
    const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#b8bcbf', metalness: 0.9, roughness: 0.32 }), grip = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 0.8 })
    const s = new THREE.Shape(); s.moveTo(0, -0.018); s.lineTo(0.42, -0.03); s.quadraticCurveTo(0.5, -0.02, 0.52, 0.02); s.lineTo(0.47, 0.03); s.lineTo(0, 0.02); s.lineTo(0, -0.018)
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }), steel); blade.position.x = 0.12
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.032, 0.024), grip); handle.position.x = 0.055
    g.add(blade, handle); g.rotation.set(0, Math.PI / 2 + 0.25, 0.35); const rig = new THREE.Group(); rig.add(g); rig.position.set(0.3, -0.3, -0.45); rig.scale.setScalar(0.72); rig.visible = false; camera.add(rig)
    rig.traverse(o => { if (o.isMesh) o.frustumCulled = false })
    return { rig, g, swing: 0, cd: 0 }
  })()
  const flaregun = (() => {
    const g = new THREE.Group(), orange = new THREE.MeshStandardMaterial({ color: '#e8641e', roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.6 })
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 14).rotateX(Math.PI / 2), orange); barrel.position.set(0, 0.03, -0.08)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.08), orange); body.position.set(0, 0.02, 0.03)
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.045).rotateX(-0.25), orange); grip.position.set(0, -0.04, 0.06)
    const trig = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.03, 0.01), dark); trig.position.set(0, -0.012, 0.02)
    g.add(barrel, body, grip, trig); g.position.set(0.17, -0.15, -0.32); g.visible = false; camera.add(g); g.traverse(o => { if (o.isMesh) o.frustumCulled = false })
    return { rig: g, cd: 0, kick: 0 }
  })()
  const WEAPONS = ['machete', 'shotgun', 'flare']
  let weapon = 'machete', mouseL = false, mouseR = false
  function setWeapon(w) { weapon = w; shotgun.rig.visible = w === 'shotgun'; machete.rig.visible = w === 'machete'; flaregun.rig.visible = w === 'flare'; hudDirty = true }
  setWeapon('machete')
  canvas.addEventListener('mousedown', e => { audio?.resume?.(); if (!document.pointerLockElement) return; if (e.button === 0) mouseL = true; if (e.button === 2) mouseR = true })
  addEventListener('mouseup', e => { if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false })
  addEventListener('contextmenu', e => e.preventDefault())
  addEventListener('wheel', e => { if (document.pointerLockElement) setWeapon(WEAPONS[(WEAPONS.indexOf(weapon) + (e.deltaY > 0 ? 1 : 2)) % 3]) })
  addEventListener('keydown', e => {
    if (e.code === 'Digit1') setWeapon('machete'); if (e.code === 'Digit2') setWeapon('shotgun'); if (e.code === 'Digit3') setWeapon('flare')
    if (e.code === 'KeyR' && weapon === 'shotgun') shotgun.reload()
    if (e.code === 'KeyF') { torchOn = !torchOn; audio?.mechanics('mag-in', camera.position) }
    if (e.code === 'KeyE') interact()
    if (e.code === 'KeyK') skip()
  })

  // hits: rays against each ahogado's capsule (body) and sphere (head), stopped by the first wall on the grid
  const Hd = new THREE.Vector3()
  function wallDist(o, d, max = 60) {   // plan march along the ray; outdoors only (the grid knows no interiors)
    if (api.indoor()) return max
    for (let s = 0.5; s < max; s += 0.4) { const x = o.x + d.x * s, y = -(o.z + d.z * s), z = o.y + d.y * s; if (z < 0) return s; if (z < 6 && !walkAt(x, y) && rules.cellOf(grid, x, y) >= 0) { const c = rules.cellOf(grid, x, y); if (grid.walk[c] === 0 && Math.hypot(x - me.x, y + me.z) > 1) return s } }
    return max
  }
  function rayEnemy(o, d, max) {   // → [enemy, dist, head]
    let best = null
    for (const e of world.state.enemies) {
      if (e.mode === 'dead' || e.mode === 'fall') continue
      const cx = e.x, cz = -e.y, base = e.z
      // head sphere
      Hd.set(cx - o.x, base + 1.62 - o.y, cz - o.z); const tc = Hd.dot(d); if (tc > 0) { const d2 = Hd.lengthSq() - tc * tc; if (d2 < 0.19 * 0.19 && tc < max && (!best || tc < best[1])) best = [e, tc, true] }
      // body: an infinite vertical cylinder, clipped to 0.05..1.48
      const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - 0.34 * 0.34, disc = b * b - 4 * a * c
      if (disc > 0 && a > 1e-6) { const t0 = (-b - Math.sqrt(disc)) / (2 * a); const y = o.y + d.y * t0 - base; if (t0 > 0 && t0 < max && y > 0.05 && y < 1.48 && (!best || t0 < best[1])) best = [e, t0, false] }
    }
    return best
  }
  function resolveShot(origin, dirs, dmg, kind) {
    const tally = new Map(), wd = wallDist(origin, dirs[0])
    for (const d of dirs) { const h = rayEnemy(origin, d, wd); if (h) { const [e, dist, head] = h, fall = Math.max(0.25, 1 - dist / 30); tally.set(e.id, (tally.get(e.id) ?? 0) + dmg * fall * (head ? 2.6 : 1)); burst(e.x, e.y, 'hit'); audio?.impact('flesh', plan2world(e.x, e.y, 1.2)) } }
    if (tally.size) world.command(ME, { type: 'hit', kind, hits: [...tally], from: [me.x, -me.z] })
    else { const p = origin.clone().addScaledVector(dirs[0], wd); audio?.impact('concrete', p) }
  }
  function swingMachete() {
    if (machete.cd > 0) return; machete.cd = 0.55; machete.swing = 1
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); const hits = []
    for (const e of world.state.enemies) { if (e.mode === 'dead' || e.mode === 'fall') continue
      const dx = e.x - me.x, dy = e.y + me.z, d = Math.hypot(dx, dy); if (d > 2.3) continue
      const fx = fwd.x, fy = -fwd.z, fl = Math.hypot(fx, fy) || 1; if ((dx * fx + dy * fy) / (d * fl) < Math.cos(0.75) && d > 0.7) continue
      hits.push([e.id, 48]); burst(e.x, e.y, 'hit') }
    if (hits.length) { world.command(ME, { type: 'hit', kind: 'machete', hits, from: [me.x, -me.z] }); audio?.impact('flesh', camera.position) }
    swish()
  }
  function fireFlare() {
    if (flaregun.cd > 0) return
    const r = world.command(ME, { type: 'flare', x: me.x, y: -me.z, z: me.y - 0.25, ...(() => { const d = new THREE.Vector3(); camera.getWorldDirection(d); return { vx: d.x * 22, vy: -d.z * 22, vz: d.y * 22 + 2 } })() })
    if (!r.ok) { say(r.text, 2); audio?.dry(camera.position); return }
    flaregun.cd = 1.2; flaregun.kick = 1; audio?.shot({ kind: 'bolt', suppressed: true, position: camera.position })
  }
  // a swish: filtered noise (the combat-audio voices are for guns)
  const AC = audio ? null : null
  function swish() { try { const ctx = swish.ctx ??= new AudioContext(), n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length) ** 2
    n.buffer = b; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, ctx.currentTime); f.frequency.linearRampToValueAtTime(3200, ctx.currentTime + 0.2); f.Q.value = 1.2; const gn = ctx.createGain(); gn.gain.value = 0.35; n.connect(f).connect(gn).connect(ctx.destination); n.start() } catch {} }

  // ---------- interaction ----------
  function nearestUse() {
    const px = me.x, py = -me.z, ph = world.state.phase
    let best = null
    if (ph !== 'day' || true) api.lamps.forEach((l, i) => { const d = Math.hypot(l.gx - px, l.gy - py); if (d < 2.8 && !world.state.lit[i] && (!best || d < best.d)) best = { d, kind: 'light', i } })
    const tr = api.transformers[trK], d = Math.hypot(tr.x - px, tr.y - py); if (d < 3.2 && !world.state.power[trK] && (!best || d < best.d)) best = { d, kind: 'fuse', i: trK }
    return best
  }
  function interact() {
    const u = nearestUse(); if (!u) return
    const r = world.command(ME, u.kind === 'light' ? { type: 'light', lantern: u.i } : { type: 'fuse', transformer: u.i })
    if (!r.ok && r.text) say(r.text, 2)
    if (r.ok && u.kind === 'fuse') say('The transformer coughs, sparks, and begins to hum. Somewhere a radio comes back on in the middle of a bolero.', 6)
    if (r.ok && u.kind === 'light' && world.state.phase !== 'night') say('The farol takes the flame. It will burn when the power fails.', 3)
  }
  function skip() { world.command(ME, { type: 'skip' }) }

  // ---------- HUD ----------
  const css = document.createElement('style'); css.textContent = `
    #nh { position: fixed; inset: 0; pointer-events: none; font: 14px/1.35 Georgia, 'Times New Roman', serif; color: #f3ead8; text-shadow: 0 1px 3px #000c; }
    #nh .clock { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); text-align: center; letter-spacing: 0.08em; }
    #nh .clock b { font-size: 22px; font-weight: normal; display: block; }
    #nh .clock i { font-size: 12px; opacity: 0.75; text-transform: uppercase; letter-spacing: 0.2em; font-style: normal; }
    #nh .say { position: absolute; bottom: 120px; left: 50%; transform: translateX(-50%); width: min(640px, 86vw); text-align: center; font-style: italic; font-size: 17px; transition: opacity 1.2s; }
    #nh .obj { position: absolute; top: 74px; left: 50%; transform: translateX(-50%); font-size: 13px; opacity: 0.85; text-align: center; }
    #nh .left { position: absolute; left: 18px; bottom: 16px; }
    #nh .bar { width: 200px; height: 5px; background: #0006; margin: 6px 0 8px; } #nh .bar i { display: block; height: 100%; background: #c9392e; }
    #nh .inv span { margin-right: 14px; } #nh .inv b { font-weight: normal; color: #ffd27a; }
    #nh .right { position: absolute; right: 18px; bottom: 16px; text-align: right; } #nh .right b { font-size: 20px; font-weight: normal; }
    #nh .xh { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; border-radius: 50%; background: #f3ead8cc; box-shadow: 0 0 2px #000; }
    #nh .use { position: absolute; left: 50%; top: 56%; transform: translateX(-50%); font-size: 13px; background: #0007; padding: 3px 10px; border-radius: 3px; }
    #nh .hurt { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 45%, #6a0f0acc 100%); opacity: 0; transition: opacity 0.15s; }
    #nh .veil { position: absolute; inset: 0; background: #05080c; opacity: 0; transition: opacity 2s; display: flex; align-items: center; justify-content: center; font-size: 20px; font-style: italic; text-align: center; padding: 0 12vw; }
    #nh .help { position: absolute; top: 14px; right: 18px; font-size: 12px; opacity: 0.6; text-align: right; }`
  document.head.appendChild(css)
  const hudEl = document.createElement('div'); hudEl.id = 'nh'; hudEl.innerHTML = `<div class="clock"><b></b><i></i></div><div class="obj"></div><div class="say"></div><div class="xh"></div><div class="use"></div>
    <div class="left"><div class="inv"></div><div class="bar"><i></i></div></div><div class="right"></div><div class="hurt"></div><div class="veil"></div>
    <div class="help">WASD · Shift run · Space jump · click: strike/shoot · right: aim<br>1 machete · 2 shotgun · 3 flare gun · R reload · F torch · E use · K skip ahead</div>`
  document.body.appendChild(hudEl)
  const $ = s => hudEl.querySelector(s)
  function say(text, secs = 6) { $('.say').textContent = text; $('.say').style.opacity = 1; sayT = secs }
  const fmt = h => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return `${(hh % 12 || 12)}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'a.m.' : 'p.m.'}` }
  function objective(s, p) {
    const ph = s.phase, items = s.items.filter(i => !i.taken).length
    if (ph === 'day') return items ? `Gather what the barrio left for you: ${items} left. Follow the yellow butterflies.` : 'You have what there is. Light the faroles, or wait for dusk (K).'
    if (ph === 'dusk') return p.kerosene ? `Light the faroles before seven (E): ${p.kerosene} kerosene${p.fuses ? ' · fix the transformer (blue spark)' : ''}` : p.fuses ? 'Fix the transformer before the power fails (the blue spark).' : 'Seven o\'clock is coming. Find a lit street.'
    if (ph === 'night') return p.alive ? `Hold the light until dawn · ${s.lit.reduce((a, v) => a + (v ? 1 : 0), 0)} lights burning · ${s.kills} returned to the sea` : 'The sea has you.'
    return `Dawn · ${s.kills} of the drowned went back to the sea`
  }
  function drawHud(s, p) {
    $('.clock b').textContent = fmt(world.hour()); $('.clock i').textContent = `night ${s.night} · ${s.phase === 'night' ? 'apagón' : s.phase}`
    $('.obj').textContent = objective(s, p)
    $('.inv').innerHTML = `<span><b>${p.kerosene}</b> kerosene</span><span><b>${p.fuses}</b> fuse</span><span><b>${p.flares}</b> flares</span>`
    $('.bar i').style.width = `${Math.max(0, p.hp)}%`
    $('.right').innerHTML = weapon === 'shotgun' ? `<b>${shotgun.magazine.n}</b> / ${p.shells}<br>pump shotgun` : weapon === 'flare' ? `<b>${p.flares}</b><br>flare gun` : `<br>machete`
    const u = nearestUse(); $('.use').style.display = u ? 'block' : 'none'
    if (u) $('.use').textContent = u.kind === 'light' ? `E · light the farol (${p.kerosene} kerosene)` : `E · fix the transformer (${p.fuses} fuse)`
  }

  // ---------- story beats, said once ----------
  const LINES = {
    start: 'Many years later, facing the drowned, the sereno would remember the afternoon Doña Tránsito sent him to look for kerosene.',
    day2: n => `On the ${['', '', 'second', 'third', 'fourth', 'fifth'][n] ?? n + 'th'} day the town woke as if nothing had happened, and everyone agreed not to speak of it.`,
    dusk: 'The sea turned the colour of tin and the birds went quiet. Light the faroles before the power fails.',
    night: 'At seven o\'clock the light went out all at once, the way it does on the coast, and the whole town smelled of the sea.',
    first: 'They came over the wall the way the tide comes in: without hurry, without mercy, with seaweed in their hair.',
    drowned: ['A farol went out with a hiss, and the dark took one more step into the barrio.', 'Another light drowned. You could hear the water running off them in the street.', 'Somewhere a farol died, and a dog stopped barking.'],
    down: 'The sea took you, as it had taken them.',
    dawn: 'At dawn it rained tiny yellow flowers, and the drowned went back to the sea.',
    wake: 'You woke at Doña Tránsito\'s with salt in your mouth and seaweed in your shoes.',
    pickup: { kerosene: 'A can of kerosene, still sealed.', fuse: 'A fuse, wrapped in a page of El Universal.', shells: 'A box of shells, damp but good.', flares: 'Two flares from a fisherman\'s locker.' },
  }
  let firstSeen = false, dropT = 0
  say(LINES.start, 9)
  function onEvents(evs) {
    for (const e of evs) {
      if (e.type === 'phase') {
        if (e.phase === 'dusk') say(LINES.dusk, 7)
        if (e.phase === 'night') { say(LINES.night, 8); firstSeen = false }
        if (e.phase === 'dawn') say(LINES.dawn, 8)
        if (e.phase === 'day') { world.stock(streetPts); if (e.night > 1) say(LINES.day2(e.night), 8) }
        hudDirty = true
      }
      if (e.type === 'arrive' && !firstSeen) { firstSeen = true; setTimeout(() => say(LINES.first, 7), 1500) }
      if (e.type === 'land') burst(e.x, e.y, 'land')
      if (e.type === 'drowned') { say(LINES.drowned[Math.floor(Math.random() * LINES.drowned.length)], 4); audio?.impact('metal', plan2world(e.x, e.y, 3)) }
      if (e.type === 'player-hurt') { hurtT = 0.4; audio?.impact('flesh', camera.position) }
      if (e.type === 'player-down') { say(LINES.down, 6); $('.veil').style.opacity = 0.92; $('.veil').textContent = LINES.down; dropT = 0 }
      if (e.type === 'player-wake') { say(LINES.wake, 7); me.set(start[0], 1.7, -start[1]) }
      if (e.type === 'pickup') say(LINES.pickup[e.kind] ?? '', 3)
      if (e.type === 'lit' || e.type === 'power') hudDirty = true
    }
  }

  // test hooks
  window.__noche = { world, grid, spawns, start, streetPts, skip, interact, setWeapon, pool, trK, face: (x, y, pitch = 0) => api.look(Math.atan2(-(x - me.x), y + me.z) - api.yaw, pitch - api.pitch), torch: on => { torchOn = on },
    summon: (d = 4) => { const f = new THREE.Vector3(); camera.getWorldDirection(f); const e = { id: world.state.nextId++, x: me.x + f.x * d, y: -me.z - f.z * d, z: 0, vz: 0, hp: 100, yaw: Math.atan2(f.z, -f.x), mode: 'hunt', cd: 9, drowning: -1, hurt: 0, look: world.state.nextId % 3, burn: 0, speed: 0 }; world.state.enemies.push(e); return e.id },
    advance: secs => { for (let k = 0; k < secs * 10; k++) onEvents(world.update(0.1, { players: [{ id: ME, x: me.x, y: -me.z, indoor: api.indoor(), doors: api.doors(), alive: world.player(ME).alive }] })) } }
  if (P.has('night')) { world.command(ME, { type: 'skip' }); world.command(ME, { type: 'skip' }) }   // ?game&night: straight to the apagón

  let hudT = 0
  const gameObj = {
    get frozen() { return !world.player(ME).alive },
    update(dt, t) {
      const s = world.state, p = world.player(ME)
      const evs = world.update(dt, { players: [{ id: ME, x: me.x, y: -me.z, indoor: api.indoor(), doors: api.doors(), alive: p.alive }] })
      onEvents(evs)
      if (s.phase === 'dawn' || s.phase === 'day') { if (!p.alive) { /* stays down until day */ } }
      if (p.alive) $('.veil').style.opacity = 0
      else if ((dropT += dt) > 4 && s.phase === 'night') world.setPhase('dawn')   // solo: the night ends for you
      updateSky(dt)
      const snap = world.snapshot()
      updateLanterns(t); updateEnemies(dt, snap); updateItems(t, snap); updateFlares(t, snap); updateParticles(dt, t)
      if (s.phase === 'dawn') flowerRain(dt)
      trMark.visible = !s.power[trK]; trMark.rotation.y += dt * 2; trMark.material.color.setHSL(0.55, 1, 0.55 + Math.sin(t * 0.01) * 0.2)
      // arms
      const moving = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD'), running = moving && (keys.has('ShiftLeft') || keys.has('ShiftRight'))
      const canUse = p.alive && !!document.pointerLockElement
      if (weapon === 'shotgun') { if (canUse && mouseL && shotgun.magazine.n > 0 && !shotgun.reloading) { /* shells are counted in the rules on reload */ } shotgun.update(dt, { fire: canUse && mouseL, ads: canUse && mouseR, moving, running }) }
      machete.cd = Math.max(0, machete.cd - dt); flaregun.cd = Math.max(0, flaregun.cd - dt)
      if (weapon === 'machete') { if (canUse && mouseL) swingMachete(); machete.swing = Math.max(0, machete.swing - dt * 3.2); const w = machete.swing, k = Math.sin((1 - w) * Math.PI)
        machete.rig.rotation.set(-k * 0.6, k * 1.4, -k * 0.5); machete.rig.position.set(0.3 - k * 0.28, -0.3 + k * 0.1 + Math.sin(t * 0.004) * 0.004 * (moving ? 3 : 1), -0.45 - k * 0.1) }
      if (weapon === 'flare') { if (canUse && mouseL) fireFlare(); flaregun.kick = Math.max(0, flaregun.kick - dt * 5); flaregun.rig.rotation.x = flaregun.kick * 0.5 }
      torch.intensity = torchOn ? 11 : 0
      // HUD
      if ((sayT -= dt) <= 0) $('.say').style.opacity = 0
      hurtT = Math.max(0, hurtT - dt); $('.hurt').style.opacity = Math.max(hurtT * 2, p.alive ? (1 - p.hp / 100) * 0.6 : 0)
      if ((hudT -= dt) <= 0 || hudDirty) { hudT = 0.2; hudDirty = false; drawHud(s, p) }
    },
  }
  return gameObj
}
