// noche-rules: the rules of Noche de Ahogados as pure data (no renderer, no DOM), so the same code runs a solo game,
// a headless test, or the host of a co-op room.
//
// The world is a walk grid over the town (1 m cells, built by the page from its colliders), a list of lanterns and
// transformers, and a clock. Each night the power fails at 19:00 (the apagón) and the drowned (ahogados) come over the
// sea wall. Light holds them back: in a lit cell they slow and burn, so their route to the player bends around light.
// The ones that can't reach the player go for the nearest light and drown it.
//
//   const w = createWorld({ seed, grid, lanterns, transformers, spawns, start })
//   w.update(dt, { players: [{ id, x, y, indoor, doors, alive }] })   → events (array)
//   w.command(playerId, cmd)   → { ok, text }
//   w.snapshot() / w.load(snap)
//
// Coordinates are plan metres (x east, y north; the sea is north). Lanterns: { x, y, gx, gy } (gx, gy: the ground point
// below the lamp, where an ahogado stands to drown it). Grid: { x0, y0, nx, ny, cell, walk: Uint8Array (1 = walkable) }.

export const CLOCK = {
  // phase lengths in seconds of play; hours are the in-world clock shown on the HUD
  day: { from: 13, to: 17, secs: 240 },
  dusk: { from: 17, to: 19, secs: 90 },
  night: { from: 19, to: 29, secs: 360 },   // 19:00 → 05:00 (hours past 24 wrap)
  dawn: { from: 29, to: 31, secs: 25 },
}
export const PHASES = ['day', 'dusk', 'night', 'dawn']

export const TUNING = {
  lanternRadius: 6.5, flareRadius: 10, flareSecs: 28, transformerRadius: 46,
  ahogado: { hp: 100, dark: 2.7, edge: 1.5, lit: 0.95, reach: 1.35, damage: 14, cooldown: 1.3, burn: 3.5, radius: 0.38 },
  drownSecs: 2.6,            // an ahogado standing at a lantern this long puts it out
  maxActive: 22,
  spawnEvery: n => Math.max(2.2, 7.5 - n * 0.9),   // seconds between arrivals early in the night; quicker each night
  playerHp: 100, regenDelay: 6, regen: 3,
}

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }

// ---------- the walk grid and its distance fields ----------
export function cellOf(g, x, y) { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((y - g.y0) / g.cell); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i }
export const walkable = (g, x, y) => { const c = cellOf(g, x, y); return c >= 0 && g.walk[c] === 1 }

// Dijkstra from the source points over walkable cells, out to maxDist metres; cost(c) adds per-cell cost (light).
// Returns Float32Array of path distances (Infinity where unreached).
export function field(g, sources, { maxDist = 90, cost = null } = {}) {
  const N = g.nx * g.ny, d = new Float32Array(N).fill(Infinity), nx = g.nx, ny = g.ny, walk = g.walk
  // binary heap over typed arrays (keys and cells), lazy deletion
  let hk = new Float32Array(4096), hc = new Int32Array(4096), n = 0
  const push = (c, v) => { if (n === hk.length) { const k2 = new Float32Array(n * 2), c2 = new Int32Array(n * 2); k2.set(hk); c2.set(hc); hk = k2; hc = c2 }
    let k = n++; while (k) { const p = (k - 1) >> 1; if (hk[p] <= v) break; hk[k] = hk[p]; hc[k] = hc[p]; k = p } hk[k] = v; hc[k] = c }
  let pv = 0
  const pop = () => { const c = hc[0]; pv = hk[0]; const lv = hk[--n], lc = hc[n]; let k = 0
    for (;;) { const l = 2 * k + 1; if (l >= n) break; const r = l + 1, m = r < n && hk[r] < hk[l] ? r : l; if (hk[m] >= lv) break; hk[k] = hk[m]; hc[k] = hc[m]; k = m }
    hk[k] = lv; hc[k] = lc; return c }
  for (const [x, y] of sources) { const c = nearestWalk(g, x, y); if (c >= 0 && d[c] > 0) { d[c] = 0; push(c, 0) } }
  const cell = g.cell, diag = 1.41421 * cell
  while (n) {
    const c = pop(), v = pv; if (v > d[c] || v > maxDist) continue
    const i = c % nx, j = (c - i) / nx
    for (let k = 0; k < 8; k++) {
      const di = k < 4 ? (k === 0 ? 1 : k === 1 ? -1 : 0) : (k & 1 ? 1 : -1), dj = k < 4 ? (k === 2 ? 1 : k === 3 ? -1 : 0) : (k < 6 ? 1 : -1)
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue
      const m = b * nx + a; if (walk[m] !== 1) continue
      if (di && dj && (walk[j * nx + a] !== 1 || walk[b * nx + i] !== 1)) continue   // no corner cutting
      const nv = v + (di && dj ? diag : cell) * (1 + (cost ? cost[m] : 0)); if (nv < d[m]) { d[m] = nv; push(m, nv) }
    }
  }
  return d
}
export function nearestWalk(g, x, y) {
  const c = cellOf(g, x, y); if (c >= 0 && g.walk[c] === 1) return c
  const i0 = Math.floor((x - g.x0) / g.cell), j0 = Math.floor((y - g.y0) / g.cell)
  for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue
    const a = i0 + di, b = j0 + dj; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue
    if (g.walk[b * g.nx + a] === 1) return b * g.nx + a
  }
  return -1
}
// steepest descent: a unit direction toward the field's sources, or null
export function descend(g, d, x, y) {
  const c = cellOf(g, x, y); if (c < 0) return null
  const i = c % g.nx, j = (c - i) / g.nx; let best = d[c], bi = 0, bj = 0
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue
    if (di && dj && (g.walk[j * g.nx + a] !== 1 || g.walk[b * g.nx + i] !== 1)) continue
    const v = d[b * g.nx + a] + (di && dj ? 0.05 : 0); if (v < best) { best = v; bi = di; bj = dj }
  }
  if (!bi && !bj) return null
  const tx = g.x0 + (i + bi + 0.5) * g.cell - x, ty = g.y0 + (j + bj + 0.5) * g.cell - y, L = Math.hypot(tx, ty) || 1
  return [tx / L, ty / L]
}
// line of sight on the grid (a 2D march; walls and houses block)
export function sight(g, ax, ay, bx, by) {
  const L = Math.hypot(bx - ax, by - ay), n = Math.ceil(L / (g.cell * 0.5))
  for (let k = 1; k < n; k++) { const t = k / n; if (!walkable(g, ax + (bx - ax) * t, ay + (by - ay) * t)) return false }
  return true
}

// ---------- the world ----------
export function createWorld({ seed = 1, grid, lanterns = [], transformers = [], spawns = [], start = [0, 0], night = 1, phase = 'day', t = 0, tuning = TUNING } = {}) {
  const T = tuning, R = rng(seed * 9973 + night)
  const S = {
    seed, night, phase, t,   // t: seconds into the phase
    lit: new Uint8Array(lanterns.length),       // 1: a kerosene farol is burning in it; 2: lit from a repaired transformer
    drown: new Float32Array(lanterns.length),   // seconds an ahogado has stood at it
    power: new Uint8Array(transformers.length), // repaired transformers
    enemies: [], flares: [], nextId: 1, spawnT: 4, kills: 0,
    players: {},
    items: [],    // pickups lying in the barrio by day: { id, kind, x, y, taken }
  }
  const events = []
  const emit = e => events.push(e)
  const player = id => S.players[id] ??= { id, hp: T.playerHp, alive: true, hurtT: 99, kerosene: 0, fuses: 0, shells: 12, flares: 3, x: start[0], y: start[1] }

  // pickups for the day: kerosene cans, a fuse, shells, flares, spread over walkable street points
  function stock(points) {
    S.items = []; let id = 1
    const kinds = ['kerosene', 'kerosene', 'kerosene', 'kerosene', 'kerosene', 'kerosene', 'fuse', 'shells', 'shells', 'flares']
    const pts = points.slice(); for (let k = pts.length - 1; k > 0; k--) { const m = Math.floor(R() * (k + 1)); [pts[k], pts[m]] = [pts[m], pts[k]] }
    kinds.forEach((kind, k) => { const p = pts[k % pts.length]; if (p) S.items.push({ id: id++, kind, x: p[0], y: p[1], taken: false }) })
  }

  // ---------- light ----------
  const lights = () => {
    const L = []
    if (isDark()) lanterns.forEach((l, i) => { if (S.lit[i]) L.push([l.gx, l.gy, T.lanternRadius]) })
    for (const f of S.flares) if (f.landed) L.push([f.x, f.y, T.flareRadius * Math.min(1, f.life / 3)])
    return L
  }
  const isDark = () => S.phase === 'night'
  function lightAt(x, y, L = lights()) { let v = 0; for (const [lx, ly, r] of L) { const d = Math.hypot(x - lx, y - ly); if (d < r) v = Math.max(v, 1 - (d / r) ** 2 * 0.6) } return v }
  let lightCost = null, lightKey = ''
  function lightCostField(L) {
    const key = L.map(l => l.map(v => v.toFixed(0)).join(',')).join(';'); if (key === lightKey && lightCost) return lightCost
    lightKey = key; const c = new Float32Array(grid.nx * grid.ny)
    for (const [lx, ly, r] of L) {
      const i0 = Math.floor((lx - r - grid.x0) / grid.cell), i1 = Math.ceil((lx + r - grid.x0) / grid.cell), j0 = Math.floor((ly - r - grid.y0) / grid.cell), j1 = Math.ceil((ly + r - grid.y0) / grid.cell)
      for (let j = Math.max(0, j0); j < Math.min(grid.ny, j1); j++) for (let i = Math.max(0, i0); i < Math.min(grid.nx, i1); i++) {
        const x = grid.x0 + (i + 0.5) * grid.cell, y = grid.y0 + (j + 0.5) * grid.cell, d = Math.hypot(x - lx, y - ly)
        if (d < r) c[j * grid.nx + i] = Math.max(c[j * grid.nx + i], 5 * (1 - d / r) + 1)
      }
    }
    return lightCost = c
  }

  // ---------- fields (recomputed on a timer) ----------
  let toPlayers = null, toLights = null, fieldT = 0, lightsKey = ''
  function refreshFields(players, L) {
    const srcs = []
    for (const p of players) if (p.alive) { if (p.indoor && p.doors?.length) srcs.push(...p.doors); else srcs.push([p.x, p.y]) }
    toPlayers = srcs.length ? field(grid, srcs, { maxDist: 120, cost: lightCostField(L) }) : null
    const lk = Array.from(S.lit).join('')
    if (lk !== lightsKey || !toLights) {
      lightsKey = lk; const ls = lanterns.map((l, i) => S.lit[i] ? [l.gx, l.gy] : null).filter(Boolean)
      toLights = ls.length ? field(grid, ls, { maxDist: 260 }) : null
    }
  }

  // ---------- the drowned ----------
  function spawn(players) {
    if (!spawns.length) return
    // come over the wall near someone: the sea-wall points within reach of a living player, else anywhere
    const alive = players.filter(p => p.alive), near = spawns.filter(s => alive.some(p => Math.abs(s[0] - p.x) < 70))
    const pool = near.length ? near : spawns, s = pool[Math.floor(R() * pool.length)]
    const e = { id: S.nextId++, x: s[0] + (R() - 0.5) * 3, y: s[1], z: s[2] ?? 9, vz: 0, hp: T.ahogado.hp, yaw: -Math.PI / 2, mode: 'fall', cd: 0, drowning: -1, hurt: 0, look: Math.floor(R() * 3), burn: 0, speed: 0 }
    S.enemies.push(e); emit({ type: 'arrive', id: e.id, x: e.x, y: e.y })
  }
  function hurtEnemy(e, dmg, from, kind) {
    if (e.hp <= 0) return
    e.hp -= dmg; e.hurt = 0.35
    if (from) { const dx = e.x - from[0], dy = e.y - from[1], L = Math.hypot(dx, dy) || 1, k = kind === 'machete' ? 0.7 : kind === 'shotgun' ? 0.35 : 0.2; tryMove(e, dx / L * k, dy / L * k) }
    emit({ type: 'hurt', id: e.id, dmg, kind, x: e.x, y: e.y })
    if (e.hp <= 0) { e.mode = 'dead'; e.deadT = 0; S.kills++; emit({ type: 'die', id: e.id, x: e.x, y: e.y, kind }) }
  }
  function tryMove(e, dx, dy) {
    const r = T.ahogado.radius
    const ok = (x, y) => walkable(grid, x, y) && walkable(grid, x + Math.sign(dx) * r, y) && walkable(grid, x, y + Math.sign(dy) * r)
    if (ok(e.x + dx, e.y + dy)) { e.x += dx; e.y += dy } else if (ok(e.x + dx, e.y)) e.x += dx; else if (ok(e.x, e.y + dy)) e.y += dy
  }

  function update(dt, { players: ps = [] } = {}) {
    events.length = 0
    const P = ps.map(p => Object.assign(player(p.id), { x: p.x, y: p.y, indoor: !!p.indoor, doors: p.doors }))
    // clock
    S.t += dt
    const ph = CLOCK[S.phase]
    if (S.t >= ph.secs) setPhase(PHASES[(PHASES.indexOf(S.phase) + 1) % 4])
    // players: regen, revive at dawn
    for (const p of P) { p.hurtT += dt; if (p.alive && p.hurtT > T.regenDelay && p.hp < T.playerHp) p.hp = Math.min(T.playerHp, p.hp + T.regen * dt) }
    // pickups
    if (S.phase === 'day' || S.phase === 'dusk') for (const it of S.items) if (!it.taken) for (const p of P) if (p.alive && Math.hypot(it.x - p.x, it.y - p.y) < 1.4) take(p, it)
    // flares
    for (const f of S.flares) {
      if (!f.landed) {
        f.vz -= 9.8 * dt; const nx = f.x + f.vx * dt, ny = f.y + f.vy * dt; f.z += f.vz * dt
        if (!walkable(grid, nx, ny) && f.z < 12) { f.vx *= -0.3; f.vy *= -0.3 } else { f.x = nx; f.y = ny }
        for (const e of S.enemies) if (e.mode !== 'dead' && e.mode !== 'fall' && Math.hypot(e.x - f.x, e.y - f.y) < 0.6 && f.z < 2) { hurtEnemy(e, 60, [f.x, f.y], 'flare'); e.burn = 6; f.vx *= 0.2; f.vy *= 0.2 }
        if (f.z <= 0.15) { f.z = 0.15; f.landed = true; emit({ type: 'flare-land', id: f.id, x: f.x, y: f.y }) }
      } else f.life -= dt
    }
    S.flares = S.flares.filter(f => f.life > 0)
    if (S.phase !== 'night') { // the drowned go back to the sea at first light
      for (const e of S.enemies) if (e.mode !== 'dead') { e.mode = 'dead'; e.deadT = 0; emit({ type: 'die', id: e.id, x: e.x, y: e.y, kind: 'dawn' }) }
    }
    const L = lights()
    fieldT -= dt
    if (S.phase === 'night' && (fieldT <= 0 || !toPlayers)) { fieldT = 0.45; refreshFields(P, L) }
    // arrivals
    if (S.phase === 'night') {
      S.spawnT -= dt
      const active = S.enemies.filter(e => e.mode !== 'dead').length, ramp = 1 - 0.45 * Math.min(1, S.t / CLOCK.night.secs)
      if (S.spawnT <= 0 && active < T.maxActive + (P.length - 1) * 6 && S.t < CLOCK.night.secs - 20) { spawn(P); S.spawnT = T.spawnEvery(S.night) * ramp / Math.sqrt(Math.max(1, P.length)) }
    }
    const A = T.ahogado
    for (const e of S.enemies) {
      if (e.mode === 'dead') { e.deadT += dt; continue }
      if (e.frozen) continue   // tests: a posed body
      e.hurt = Math.max(0, e.hurt - dt); e.cd = Math.max(0, e.cd - dt)
      if (e.mode === 'fall') {   // dropping off the wall top, inward (the sea is north), landing on the nearest street
        e.vz -= 14 * dt; e.z += e.vz * dt; e.y -= 1.4 * dt
        if (e.z <= 0) { e.z = 0; e.mode = 'hunt'; if (!walkable(grid, e.x, e.y)) { const c = nearestWalk(grid, e.x, e.y); if (c >= 0) { e.x = grid.x0 + (c % grid.nx + 0.5) * grid.cell; e.y = grid.y0 + (Math.floor(c / grid.nx) + 0.5) * grid.cell } } emit({ type: 'land', id: e.id, x: e.x, y: e.y }) }
        continue }
      const lv = lightAt(e.x, e.y, L)
      if (lv > 0.35 || e.burn > 0) { e.burn = Math.max(0, e.burn - dt); hurtEnemy(e, A.burn * dt * (lv > 0.35 ? lv : 1), null, 'light'); if (e.hp <= 0) continue }
      // target: the nearest living player it can reach, else the nearest light
      let target = null, best = Infinity
      for (const p of P) if (p.alive) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < best) { best = d; target = p } }
      const c = cellOf(grid, e.x, e.y), pd = toPlayers && c >= 0 ? toPlayers[c] : Infinity
      const hunting = target && (pd < 95 || best < 14)
      let dir = null; e.drowning = -1
      if (hunting) {
        if (best < 6 && !target.indoor && sight(grid, e.x, e.y, target.x, target.y)) dir = [(target.x - e.x) / best, (target.y - e.y) / best]
        else dir = descend(grid, toPlayers, e.x, e.y)
        if (best < A.reach && !target.indoor && e.cd <= 0) { e.cd = A.cooldown; e.attackT = 0.5; hurtPlayer(target, A.damage, e) }
      } else if (toLights) {
        // drown the nearest light
        const li = lanterns.reduce((bi, l, i) => S.lit[i] && Math.hypot(l.gx - e.x, l.gy - e.y) < (bi < 0 ? Infinity : Math.hypot(lanterns[bi].gx - e.x, lanterns[bi].gy - e.y)) ? i : bi, -1)
        if (li >= 0 && Math.hypot(lanterns[li].gx - e.x, lanterns[li].gy - e.y) < 1.3) {
          e.drowning = li; S.drown[li] += dt
          if (S.drown[li] >= T.drownSecs) { S.lit[li] = 0; S.drown[li] = 0; emit({ type: 'drowned', lantern: li, x: lanterns[li].x, y: lanterns[li].y }) }
        } else dir = descend(grid, toLights, e.x, e.y)
      }
      e.mode = hunting ? 'hunt' : e.drowning >= 0 ? 'drown' : 'seek'
      const speed = e.hurt > 0 ? 0.3 : lv > 0.35 ? A.lit : lv > 0.05 ? A.edge : A.dark * (hunting && best < 25 ? 1 : 0.6)
      e.speed = dir ? speed : 0
      if (dir) {
        // keep apart from the others
        let sx = 0, sy = 0; for (const o of S.enemies) if (o !== e && o.mode !== 'dead' && o.mode !== 'fall') { const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy); if (d < 0.9 && d > 1e-4) { sx += dx / d * (0.9 - d); sy += dy / d * (0.9 - d) } }
        tryMove(e, dir[0] * speed * dt + sx * dt * 3, dir[1] * speed * dt + sy * dt * 3)
        const want = Math.atan2(dir[1], dir[0]); let dy = want - e.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); e.yaw += dy * Math.min(1, dt * 6)
      }
    }
    S.enemies = S.enemies.filter(e => e.mode !== 'dead' || e.deadT < 4)
    for (let i = 0; i < S.drown.length; i++) if (S.drown[i] > 0 && !S.enemies.some(e => e.drowning === i)) S.drown[i] = Math.max(0, S.drown[i] - dt)
    return events.slice()
  }
  function hurtPlayer(p, dmg, e) {
    if (!p.alive) return
    p.hp -= dmg; p.hurtT = 0; emit({ type: 'player-hurt', id: p.id, dmg, from: e ? [e.x, e.y] : null })
    if (p.hp <= 0) { p.hp = 0; p.alive = false; emit({ type: 'player-down', id: p.id }) }
  }
  function take(p, it) {
    it.taken = true
    if (it.kind === 'kerosene') p.kerosene += 1; else if (it.kind === 'fuse') p.fuses += 1; else if (it.kind === 'shells') p.shells += 6; else if (it.kind === 'flares') p.flares += 2
    emit({ type: 'pickup', id: p.id, kind: it.kind, item: it.id })
  }
  function setPhase(ph) {
    const was = S.phase; S.phase = ph; S.t = 0
    if (ph === 'night') {   // the apagón: every electric light dies; only the faroles burn, and repaired transformers
      for (let i = 0; i < S.lit.length; i++) if (S.lit[i] === 2) S.lit[i] = 0
      transformers.forEach((tr, k) => { if (S.power[k]) lanterns.forEach((l, i) => { if (!S.lit[i] && Math.hypot(l.x - tr.x, l.y - tr.y) < T.transformerRadius) S.lit[i] = 2 }) })
      S.spawnT = 6; S.kills = 0
    }
    if (ph === 'dawn') { S.survived = Object.values(S.players).some(p => p.alive) }
    if (ph === 'day') {   // a new day: the dead wake at the curandera's, the night gets harder, the barrio restocks
      S.night++; for (const p of Object.values(S.players)) { if (!p.alive) { p.alive = true; p.hp = T.playerHp * 0.6; emit({ type: 'player-wake', id: p.id }) } }
      S.lit.fill(0); S.power.fill(0); S.items = []; emit({ type: 'restock' })
    }
    emit({ type: 'phase', phase: ph, was, night: S.night })
  }

  // ---------- commands (what a player may do; validated here so a co-op host can trust them) ----------
  function command(id, c) {
    const p = player(id); if (!p.alive) return { ok: false, text: 'You are with the drowned.' }
    if (c.type === 'light') {
      const l = lanterns[c.lantern]; if (!l) return { ok: false }
      if (Math.hypot(l.gx - p.x, l.gy - p.y) > 3.2) return { ok: false, text: 'Too far.' }
      if (S.lit[c.lantern]) return { ok: false, text: 'It is already burning.' }
      if (p.kerosene < 1) return { ok: false, text: 'No kerosene.' }
      p.kerosene--; S.lit[c.lantern] = 1; S.drown[c.lantern] = 0; emit({ type: 'lit', lantern: c.lantern, by: id }); return { ok: true }
    }
    if (c.type === 'fuse') {
      const tr = transformers[c.transformer]; if (!tr) return { ok: false }
      if (Math.hypot(tr.x - p.x, tr.y - p.y) > 3.5) return { ok: false, text: 'Too far.' }
      if (S.power[c.transformer]) return { ok: false, text: 'It already hums.' }
      if (p.fuses < 1) return { ok: false, text: 'No fuse.' }
      p.fuses--; S.power[c.transformer] = 1
      if (S.phase === 'night') lanterns.forEach((l, i) => { if (!S.lit[i] && Math.hypot(l.x - tr.x, l.y - tr.y) < T.transformerRadius) S.lit[i] = 2 })
      emit({ type: 'power', transformer: c.transformer, by: id }); return { ok: true }
    }
    if (c.type === 'hit') {   // c.hits: [[enemyId, damage]], c.kind, c.from [x, y]
      for (const [eid, dmg] of c.hits ?? []) { const e = S.enemies.find(e => e.id === eid); if (e && Math.hypot(e.x - p.x, e.y - p.y) < (c.kind === 'machete' ? 3.2 : 60)) hurtEnemy(e, Math.min(dmg, 400), c.from ?? [p.x, p.y], c.kind) }
      return { ok: true }
    }
    if (c.type === 'shoot') { if (p.shells < 1) return { ok: false, text: 'No shells.' }; p.shells--; return { ok: true } }
    if (c.type === 'flare') {
      if (p.flares < 1) return { ok: false, text: 'No flares.' }
      p.flares--; const f = { id: S.nextId++, x: c.x, y: c.y, z: c.z, vx: c.vx, vy: c.vy, vz: c.vz, landed: false, life: T.flareSecs, by: id }
      S.flares.push(f); emit({ type: 'flare', id: f.id, by: id }); return { ok: true }
    }
    if (c.type === 'skip') {   // skip ahead: day → dusk (with the day's pickups), night → dawn
      if (S.phase === 'day') { for (const it of S.items) if (!it.taken) take(p, it); setPhase('dusk') }
      else if (S.phase === 'night' || S.phase === 'dusk') setPhase(S.phase === 'dusk' ? 'night' : 'dawn')
      else setPhase('day')
      return { ok: true }
    }
    return { ok: false }
  }

  const hour = () => { const ph = CLOCK[S.phase]; return (ph.from + (ph.to - ph.from) * Math.min(1, S.t / ph.secs)) % 24 }
  const snapshot = () => ({ seed, night: S.night, phase: S.phase, t: S.t, lit: Array.from(S.lit), power: Array.from(S.power), kills: S.kills,
    enemies: S.enemies.map(e => [e.id, +e.x.toFixed(2), +e.y.toFixed(2), +e.z.toFixed(2), +e.yaw.toFixed(2), e.hp, e.mode, e.look, +e.speed.toFixed(2)]),
    flares: S.flares.map(f => [f.id, +f.x.toFixed(2), +f.y.toFixed(2), +f.z.toFixed(2), f.landed ? 1 : 0, +f.life.toFixed(1)]),
    items: S.items.filter(i => !i.taken).map(i => [i.id, i.kind, i.x, i.y]),
    players: Object.fromEntries(Object.values(S.players).map(p => [p.id, { hp: Math.round(p.hp), alive: p.alive, kerosene: p.kerosene, fuses: p.fuses, shells: p.shells, flares: p.flares }])) })
  return { state: S, update, command, stock, setPhase, hour, lights, lightAt, player, snapshot, isDark, lanterns, transformers, grid }
}

// attach: the warehouse's part shape. object is unused (the rules are pure); opts go to createWorld, plus input() → the
// players for each update.
export function attach(object, opts = {}) {
  const world = createWorld(opts)
  return { world, update: dt => world.update(dt, opts.input?.() ?? {}), dispose() {} }
}
