// SPDX-License-Identifier: CC0-1.0
// interior-view: three.js geometry, colliders and a floor-height function for a house-wfc plan.
// Works in the house's local frame (Z-up metres): x across the facade (-W/2 .. W/2, bay i starts at -W/2 + i*cellW),
// y inward from the back of the facade wall (-D/2 front .. D/2 back). Put the returned group at the house body's
// position and rotation. Inject THREE, a box-merging helper and materials.

/**
 * buildInterior(p, { THREE, boxGeo, mats, shell }) → { group, colliders, floorAt, lights }
 *   shell: thickness of the house's own side and back walls (default 0.2 m), or per side { start, end, back } (start
 *     is the -x side). Every floor slab, partition, stair and rail is trimmed to stay inside them, so no interior face
 *     ever lies on (or pokes through) an outside wall or into a window reveal.
 *   boxGeo(list) → BufferGeometry: list of [x, y, z, w, d, h] boxes (x, y centre; z base), metre UVs
 *   mats: { floor, wall, ceiling, patio, stair, rail, beam?, ...finish keys }
 *   finish(cell, L, i, j) → { floor, ceiling, beams } | null (optional): per room, the material key of its floor finish
 *     (a thin layer on the slab, UVs in local metres so patterns run on across cells), of its ceiling (the underside of
 *     the slab above, or a ceiling under the roof on the top floor) and whether timber beams (vigas) cross it.
 *     Without it every slab is one `floor` material top and bottom, and the top floor has no ceiling of its own.
 *   colliders: [{ x0, x1, y0, y1, z0, z1 }] in local metres
 *   floorAt(x, y, feet) → floor height under (x, y) for someone whose feet are at `feet`, or null outside the house
 *   lights: [[x, y, z, { L, type, radius }]] one per room, centred, under its ceiling; radius reaches its walls
 */
export function buildInterior(p, { THREE, boxGeo, mats, shell = 0.2, finish = null }) {
  const W = p.bays * p.cellW, D = p.rows * p.cellD, T = 0.24, SLAB = 0.25, DOOR_W = 1.25, DOOR_H = 2.6
  // walking surface of level L. The ground floor sits 8 cm above the sidewalk slab (0.16): level with it, the two
  // surfaces fought through each other (floors looked like they sank into the street)
  const top = L => (L === 0 ? T : L === p.levels && p.roof ? p.roof.z : p.floorZ[L])   // level `levels` is the azotea
  const ceil = L => (L + 1 < p.levels ? p.floorZ[L + 1] - SLAB : p.floorZ[p.levels - 1] + p.storey[p.levels - 1])
  const x0 = i => -W / 2 + i * p.cellW, y0 = j => -D / 2 + j * p.cellD
  const cell = (L, i, j) => p.cells[L]?.[j]?.[i]
  const lists = { floor: [], wall: [], ceiling: [], patio: [], stair: [], rail: [], beam: [] }
  const fin = (L, i, j) => { const c = cell(L, i, j); return finish && c && !['stair', 'patio', 'landing', 'gallery'].includes(c.type) ? finish(c, L, i, j) : null }
  const put = (k, b) => (lists[k] ??= []).push(b)
  const beams = (i, j, zTop) => { for (let x = x0(i) + 0.3; x < x0(i + 1) - 0.1; x += 0.6) lists.beam.push([x, y0(j) + p.cellD / 2, zTop - 0.17, 0.12, p.cellD, 0.17]) }   // vigas span front to back
  const colliders = [], lights = []
  const col = (ax, bx, ay, by, z0, z1) => colliders.push({ x0: Math.min(ax, bx), x1: Math.max(ax, bx), y0: Math.min(ay, by), y1: Math.max(ay, by), z0, z1 })
  const GAP = p.gap ?? 1.4 // gallery: walkway width round the patio's light well

  // the stair well: a masonry switchback stacked on every floor. Front landing (LF deep) at each floor's level; run 1 up
  // the left half to a half landing at the back (LB deep), run 2 back up the right half to the next floor's front landing.
  // A newel wall between the runs. The same well climbs to the azotea's hut.
  const wl = p.well, LF = 1.15, LB = 1.15
  const SX0 = wl ? x0(wl.col) : 0, SX1 = wl ? x0(wl.col + 1) : 0, SY0 = wl ? y0(wl.j0) : 0, SY1 = wl ? y0(wl.j0 + 2) : 0, SXM = (SX0 + SX1) / 2, NEWEL = 0.1
  const flights = p.roof ? [...p.stairs, p.roof] : p.stairs
  const inWell = (x, y) => wl && x >= SX0 && x <= SX1 && y >= SY0 && y <= SY1
  // a gallery cell's share of the light well: inset GAP from every side that isn't another gallery cell
  const isGal = (L, i, j) => cell(L, i, j)?.type === 'gallery'
  const hole = (L, i, j) => [x0(i) + (isGal(L, i - 1, j) ? 0 : GAP), x0(i + 1) - (isGal(L, i + 1, j) ? 0 : GAP), y0(j) + (isGal(L, i, j - 1) ? 0 : GAP), y0(j + 1) - (isGal(L, i, j + 1) ? 0 : GAP)]

  // floors and the slabs under them
  for (let L = 0; L < p.levels; L++) for (let j = 0; j < p.rows; j++) for (let i = 0; i < p.bays; i++) {
    const c = cell(L, i, j), cx = x0(i) + p.cellW / 2, cy = y0(j) + p.cellD / 2
    const z = L === 0 ? 0 : p.floorZ[L] - SLAB, h = L === 0 ? T : SLAB
    if (c.type === 'stair') {   // the well: only the front landing is floor on upper levels (plus a ceiling at the very top)
      if (L === 0) lists.floor.push([cx, cy, z, p.cellW, p.cellD, h])
      else if (j === wl.j0) lists.floor.push([cx, SY0 + LF / 2, z, p.cellW, LF, h])
      if (L + 1 === p.levels && !p.roof) put('ceiling', [cx, cy, ceil(L) - 0.07, p.cellW, p.cellD, 0.03])
      continue
    }
    if (c.type === 'gallery') {   // the walkway round the light well, with a rail along its edge
      const [hx0, hx1, hy0, hy1] = hole(L, i, j), X0 = x0(i), X1 = x0(i + 1), Y0 = y0(j), Y1 = y0(j + 1)
      for (const [ax, bx, ay, by] of [[X0, X1, Y0, hy0], [X0, X1, hy1, Y1], [X0, hx0, hy0, hy1], [hx1, X1, hy0, hy1]])
        if (bx - ax > 0.01 && by - ay > 0.01) lists.floor.push([(ax + bx) / 2, (ay + by) / 2, z, bx - ax, by - ay, h])
      if (!isGal(L, i, j - 1)) rail(hx0, hy0, hx1, hy0, top(L))
      if (!isGal(L, i, j + 1)) rail(hx0, hy1, hx1, hy1, top(L))
      if (!isGal(L, i - 1, j)) rail(hx0, hy0, hx0, hy1, top(L))
      if (!isGal(L, i + 1, j)) rail(hx1, hy0, hx1, hy1, top(L))
      if (L + 1 === p.levels) for (const [ax, bx, ay, by] of [[X0, X1, Y0, hy0], [X0, X1, hy1, Y1], [X0, hx0, hy0, hy1], [hx1, X1, hy0, hy1]])   // the covered walkway's ceiling
        if (bx - ax > 0.01 && by - ay > 0.01) put('ceiling', [(ax + bx) / 2, (ay + by) / 2, ceil(L) - 0.07, bx - ax, by - ay, 0.03])
      continue
    }
    const f = c.type === 'patio' ? null : fin(L, i, j), below = L > 0 ? fin(L - 1, i, j) : null
    if (c.type === 'patio') lists.patio.push([cx, cy, z, p.cellW, p.cellD, h])
    else if (!f && !below) lists.floor.push([cx, cy, z, p.cellW, p.cellD, h])
    else {   // the slab carries the ceiling of the room below; a thin finish on top is this room's floor
      put(below?.ceiling ?? 'floor', [cx, cy, z, p.cellW, p.cellD, h - 0.012]); put(f?.floor ?? 'floor', [cx, cy, z + h - 0.012, p.cellW, p.cellD, 0.012])
      if (below?.beams) beams(i, j, z)
    }
    if (L + 1 === p.levels && c.type !== 'patio') {   // the top floor's own ceiling, just under the roof shell (patio stays open to the sky)
      const zc = ceil(L) - 0.04; put(f?.ceiling ?? 'ceiling', [cx, cy, zc - 0.03, p.cellW, p.cellD, 0.03]); if (f?.beams) beams(i, j, zc - 0.03)
    }
  }
  // room lights, one per room at head height, centred on the room
  const roomCells = new Map()
  for (let L = 0; L < p.walkLevels; L++) for (let j = 0; j < p.rows; j++) for (let i = 0; i < p.bays; i++) {
    const c = cell(L, i, j); if (['stair', 'patio', 'gallery'].includes(c.type)) continue
    const k = L + ':' + c.room; if (!roomCells.has(k)) roomCells.set(k, { L, cells: [], type: c.type }); roomCells.get(k).cells.push([i, j])
  }
  for (const { L, cells, type } of roomCells.values()) {
    const cx = cells.reduce((a, [i]) => a + x0(i) + p.cellW / 2, 0) / cells.length, cy = cells.reduce((a, [, j]) => a + y0(j) + p.cellD / 2, 0) / cells.length
    const span = Math.max(...cells.map(([i]) => i)) - Math.min(...cells.map(([i]) => i)) + 1, depth = Math.max(...cells.map(([, j]) => j)) - Math.min(...cells.map(([, j]) => j)) + 1
    lights.push([cx, cy, Math.min(top(L) + 2.6, ceil(L) - 0.4), { L, type, radius: Math.hypot(span * p.cellW, depth * p.cellD) / 2 + 1.5 }])
  }

  // walls between cells
  function rail(ax, ay, bx, by, z) {
    const len = Math.hypot(bx - ax, by - ay), alongX = Math.abs(bx - ax) > Math.abs(by - ay), mx = (ax + bx) / 2, my = (ay + by) / 2
    if (len < 0.05) return
    lists.rail.push([mx, my, z + 0.95, alongX ? len : 0.07, alongX ? 0.07 : len, 0.07])
    const n = Math.max(2, Math.round(len / 0.16))
    for (let k = 0; k <= n; k++) { const t = k / n; lists.rail.push([ax + (bx - ax) * t, ay + (by - ay) * t, z, 0.035, 0.035, 0.95]) }
    col(ax, bx, ay, by, z, z + 1.0); const c = colliders[colliders.length - 1]; if (alongX) { c.y0 -= 0.06; c.y1 += 0.06 } else { c.x0 -= 0.06; c.x1 += 0.06 }
  }
  for (const w of p.walls) {
    const L = w.L, z = top(L)
    const ca = cell(L, w.i, w.j), cb = w.dir === 'e' ? cell(L, w.i + 1, w.j) : cell(L, w.i, w.j + 1)
    // the well has no slab between floors: its walls run on up to the next floor so no seam of daylight shows
    const h = (ca?.type === 'stair' || cb?.type === 'stair') && L + 1 < p.levels ? top(L + 1) - z : ceil(L) - z
    const alongX = w.dir === 'n'                          // a north wall runs along x
    const ax = w.dir === 'e' ? x0(w.i + 1) : x0(w.i), ay = w.dir === 'e' ? y0(w.j) : y0(w.j + 1)
    const len = alongX ? p.cellW : p.cellD, th = 0.16
    const piece = (from, to, zb, ht) => {           // a wall piece between `from` and `to` along the edge
      const m = (from + to) / 2, l = to - from
      const box = alongX ? [ax + m, ay, zb, l, th, ht] : [ax, ay + m, zb, th, l, ht]
      lists.wall.push(box)
      if (zb < z + 2) col(alongX ? ax + from : ax - th / 2 - 0.1, alongX ? ax + to : ax + th / 2 + 0.1, alongX ? ay - th / 2 - 0.1 : ay + from, alongX ? ay + th / 2 + 0.1 : ay + to, zb, zb + ht)
    }
    if (w.kind === 'solid') piece(0, len, z, h)
    else if (w.kind === 'door' || (w.kind === 'arcade' && L > 0)) {
      const a = (len - DOOR_W) / 2, dh = Math.min(DOOR_H, h - 0.3)
      piece(0, a, z, h); piece(len - a, len, z, h); lists.wall.push(alongX ? [ax + len / 2, ay, z + dh, DOOR_W, th, h - dh] : [ax, ay + len / 2, z + dh, th, DOOR_W, h - dh])
      // a door leaf for baños and alcobas: hinged at one jamb, standing open square into the room (clear of the swing zone
      // furnish-wfc keeps), so the doorway reads as a door and not a hole
      const into = ['bano', 'alcoba'].includes(cb?.type) && cb.type !== ca?.type ? 1 : ['bano', 'alcoba'].includes(ca?.type) && cb?.type !== ca.type ? -1 : 0
      if (into) { const hz = a + 0.04, reach = th / 2 + 0.5
        const leaf = alongX ? [ax + hz, ay + into * reach, z, 0.045, 1.0, dh - 0.03] : [ax + into * reach, ay + hz, z, 1.0, 0.045, dh - 0.03]
        put('door', leaf); col(leaf[0] - leaf[3] / 2, leaf[0] + leaf[3] / 2, leaf[1] - leaf[4] / 2, leaf[1] + leaf[4] / 2, z, z + dh) }
    } else if (w.kind === 'arcade') {                    // patio arcade: columns at the ends, a beam over
      const ch = Math.min(3.4, h - 0.5)
      for (const t of [0.12, len - 0.12]) lists.wall.push(alongX ? [ax + t, ay, z, 0.32, 0.32, ch] : [ax, ay + t, z, 0.32, 0.32, ch])
      lists.wall.push(alongX ? [ax + len / 2, ay, z + ch, len, 0.3, h - ch] : [ax, ay + len / 2, z + ch, 0.3, len, h - ch])
    } else if (w.kind === 'rail') rail(ax, ay, alongX ? ax + len : ax, alongX ? ay : ay + len, z)
  }

  // stair flights (see the well above). Treads are 15 cm thick blocks, so the flight above never fills the headroom of
  // the one below; the ground floor's run 2 is solid masonry to the floor (no crawling under it).
  const surf = []   // walking surfaces in the well: [ax, bx, ay, by, z(x, y)]
  for (const s of flights) {
    const zA = top(s.L), zB = top(s.L + 1), zM = (zA + zB) / 2, ya = SY0 + LF, yb = SY1 - LB, run = yb - ya
    const n = Math.max(2, Math.ceil((zM - zA) / 0.185)), dy = run / n, dz = (zM - zA) / n
    const lx0 = SX0, lx1 = SXM - NEWEL, rx0 = SXM + NEWEL, rx1 = SX1
    for (let k = 0; k < n; k++) {
      const t1 = zA + (k + 1) * dz, t2 = zM + (k + 1) * dz   // run 1 climbs toward the back, run 2 toward the front
      lists.stair.push([(lx0 + lx1) / 2, ya + (k + 0.5) * dy, t1 - 0.17, lx1 - lx0, dy + 0.01, 0.17])
      const yk = yb - (k + 0.5) * dy, b2 = s.L === 0 ? zA : t2 - 0.17
      lists.stair.push([(rx0 + rx1) / 2, yk, b2, rx1 - rx0, dy + 0.01, t2 - b2])
    }
    lists.stair.push([(lx0 + lx1) / 2, (ya + yb) / 2, zA, 0.04, 0.04, 0.01])   // (keeps the list non-empty on tiny wells)
    lists.stair.push([SXM, SY1 - LB / 2, zM - 0.2, SX1 - SX0, LB, 0.2])         // the half landing
    lists.wall.push([SXM, (ya + yb) / 2, zA, NEWEL * 2, run, zB - zA + 1.0])     // the newel wall between the runs
    col(SXM - NEWEL, SXM + NEWEL, ya, yb, zA, zB + 1.0)
    surf.push([lx0, lx1, ya, yb, (x, y) => zA + (zM - zA) * Math.ceil(Math.max(0.001, (y - ya) / dy)) / n])
    surf.push([rx0, rx1, ya, yb, (x, y) => zM + (zB - zM) * Math.ceil(Math.max(0.001, (yb - y) / dy)) / n])
    surf.push([SX0, SX1, yb, SY1, () => zM])
  }
  if (wl) for (let L = 0; L <= p.levels; L++) if (L < p.levels || p.roof) surf.push([SX0, SX1, SY0, SY0 + LF, () => top(L)])

  // trim to the inside of the shell (1 cm clear of it): sides x = ±W/2, back y = D/2. The front (y = -D/2) is the back
  // of the facade wall, which is thicker than any slab end, so it needs no trim.
  const sh = typeof shell === 'number' ? { start: shell, end: shell, back: shell } : { start: 0.2, end: 0.2, back: 0.2, ...shell }
  const X0 = -W / 2 + sh.start + 0.01, X1 = W / 2 - sh.end - 0.01, IY = D / 2 - sh.back - 0.01
  for (const list of Object.values(lists)) for (let k = list.length - 1; k >= 0; k--) {
    const b = list[k], xa = Math.max(X0, b[0] - b[3] / 2), xb = Math.min(X1, b[0] + b[3] / 2), yb = Math.min(IY, b[1] + b[4] / 2), ya = b[1] - b[4] / 2
    if (xb - xa < 0.005 || yb - ya < 0.005) { list.splice(k, 1); continue }
    b[0] = (xa + xb) / 2; b[3] = xb - xa; b[1] = (ya + yb) / 2; b[4] = yb - ya
  }
  const group = new THREE.Group()
  for (const [k, list] of Object.entries(lists)) if (list.length) {
    const g = boxGeo(list)
    if (k.startsWith('f_')) { const pos = g.attributes.position, uv = g.attributes.uv; for (let n = 0; n < pos.count; n++) uv.setXY(n, pos.getX(n), pos.getY(n)) }   // floor patterns in local metres
    const m = new THREE.Mesh(g, mats[k] ?? mats.floor); m.castShadow = !k.startsWith('f_') && k !== 'floor'; m.receiveShadow = true; group.add(m)
  }

  // floor height under a point, for someone whose feet are at `feet`: the highest surface no more than a step above them
  const lw = p.lightWell
  function floorAt(x, y, feet) {
    if (x < -W / 2 || x > W / 2 || y < -D / 2 || y > D / 2) return null
    if (inWell(x, y)) {
      let best = null
      for (const [ax, bx, ay, by, fz] of surf) if (x >= ax && x <= bx && y >= ay && y <= by) { const z = fz(x, y); if (z <= feet + 0.6 && (best === null || z > best)) best = z }
      return best ?? top(0)
    }
    const i = Math.min(p.bays - 1, Math.floor((x + W / 2) / p.cellW)), j = Math.min(p.rows - 1, Math.floor((y + D / 2) / p.cellD))
    // the azotea: walkable everywhere except over the patio's light well
    if (p.roof && feet + 0.6 >= p.roof.z - 0.05 && !(lw && x > lw[0] && x < lw[1] && y > lw[2] && y < lw[3])) return p.roof.z
    for (let L = p.levels - 1; L >= 0; L--) {            // the highest walkable floor at or just above the feet
      const c = cell(L, i, j); if (!c) continue
      if (c.type === 'gallery') { const [hx0, hx1, hy0, hy1] = hole(L, i, j); if (x > hx0 && x < hx1 && y > hy0 && y < hy1) continue }
      if (top(L) <= feet + 0.6) return top(L)
    }
    return top(0)
  }
  return { group, colliders, floorAt, lights }
}

/**
 * attach(object, { plan, THREE, boxGeo, mats, shell }) → { update(dt), dispose(), colliders, floorAt, lights }
 * Builds the interior of `plan` and adds it to `object` (place the object at the house body's position/rotation).
 */
export function attach(object, { plan, THREE, boxGeo, mats, shell, finish }) {
  const built = buildInterior(plan, { THREE, boxGeo, mats, shell, finish })
  object.add(built.group)
  return {
    ...built,
    update() {},
    dispose() { built.group.removeFromParent(); built.group.traverse(o => o.geometry?.dispose()) },
  }
}
