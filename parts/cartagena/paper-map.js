// SPDX-License-Identifier: CC0-1.0
// paper-map: the town as a papercraft diorama, for an in-game map. Built from the same town data as the 3D world:
// every house a folded card box in its paint colour with a terracotta or lime roof, the plazas green card with
// crossed-card trees (palms green, flamboyanes orange), the city wall a kraft strip, the sea blue card with a wavy cut
// edge, street names on little paper tabs at the corners, and a red pin for you. Paper look from xikhar's papercraft
// kit (MIT): matte wrap-lit paper material, a warm shadow leak, key/fill/sky paper lights.
// buildPaperMap({ THREE, paperkit, town, placements, blockMap, names, atlas }) → { scene, camera, pin, orbit(dx, dy), zoom(k), resize(w, h), dispose() }

export function buildPaperMap({ THREE, paperkit, town, placements, blockMap, names, atlas, renderer, merge: mergeFn }) {
  const { paperTextures, paperMaterial, paperLights } = paperkit
  const [W, H] = town.size, scene = new THREE.Scene(), plan = new THREE.Group()
  plan.rotation.x = -Math.PI / 2; scene.add(plan)
  scene.background = new THREE.Color('#e9dcc2')
  const sheet = paperTextures(renderer, { color: '#f4ecdc', unitsPerTile: 24, seed: town.seed })
  const card = (color, vertexColors = false) => paperMaterial({ color, map: sheet.map, normalMap: sheet.normalMap, vertexColors, side: THREE.DoubleSide })
  const disposables = []
  const add = (geo, mat, { shadow = true } = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; plan.add(m); disposables.push(geo); return m }
  const uvWorld = (g, s = 1) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i) * s; uv[2 * i + 1] = (p.getY(i) + p.getZ(i)) * s } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g }
  const merge = (geos) => { const g = mergeFn ? mergeFn(geos) : mergeGeos(THREE, geos); geos.forEach(x => x.dispose()); return g }

  // the ground sheet and the sea (a blue card with a wavy cut edge)
  add(uvWorld(new THREE.PlaneGeometry(W + 160, H + 160).translate(W / 2, H / 2, 0)), card('#f4ecdc'), { shadow: false })
  const [sx, sy, sw] = town.sea, sea = new THREE.Shape()
  sea.moveTo(sx, sy + 400); sea.lineTo(sx, sy)
  for (let x = sx; x <= sx + sw; x += 6) sea.lineTo(x, sy + Math.sin(x * 0.07) * 2.2 + Math.sin(x * 0.19) * 0.9)
  sea.lineTo(sx + sw, sy + 400)
  add(uvWorld(new THREE.ExtrudeGeometry(sea, { depth: 0.6, bevelEnabled: false })), card('#86b9cc'), { shadow: false })

  // plazas: green card on the bent plan; the wall: a kraft ring
  const ring = (rect, map, step = 4) => {
    const [x, y, w, h] = rect, c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], pts = []
    c.forEach((a, i) => { const b = c[(i + 1) % 4], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) pts.push(map(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) })
    return pts.map(([px, py]) => new THREE.Vector2(px, py))
  }
  const plazas = town.blocks.filter(b => b.kind === 'plaza').map(b => new THREE.ExtrudeGeometry(new THREE.Shape(ring(b.rect, blockMap(town, b.rect))), { depth: 0.35, bevelEnabled: false }))
  if (plazas.length) add(uvWorld(merge(plazas)), card('#c9dca6'), { shadow: false })
  const [wx, wy, ww, wh] = town.wall.rect, t = town.wall.thick, id = (x, y) => [x, y]
  const wall = new THREE.Shape(ring([wx, wy, ww, wh], id, 20)); wall.holes.push(new THREE.Path(ring([wx + t, wy + t, ww - 2 * t, wh - 2 * t], id, 20).reverse()))
  add(uvWorld(new THREE.ExtrudeGeometry(wall, { depth: town.wall.height * 0.6, bevelEnabled: false })), card('#cdb68c'))

  // houses: folded card boxes, sides in their paint, roofs terracotta or lime-white (per-face vertex colours)
  const C = new THREE.Color(), roofs = ['#c45a3b', '#c45a3b', '#b8553a', '#efe7d6']
  const houses = placements.bodies.map((b, k) => {
    const g = new THREE.BoxGeometry(b.w0 ?? b.w, b.d, b.h * 0.7)
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3)
    const wallC = new THREE.Color(b.paint).lerp(new THREE.Color('#f4ecdc'), 0.18), roofC = new THREE.Color(roofs[k % roofs.length])
    for (let i = 0; i < pos.count; i++) { const c = i >= 16 && i < 20 ? roofC : wallC; col.set([c.r, c.g, c.b], i * 3) }   // face 4 (+z) is the roof
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    // the house's affine frame on the bent plan: (ax, ay) along the front, (bx, by) inward
    const m = new THREE.Matrix4().set(b.ax ?? Math.cos(b.rot), b.bx ?? -Math.sin(b.rot), 0, b.x, b.ay ?? Math.sin(b.rot), b.by ?? Math.cos(b.rot), 0, b.y, 0, 0, 1, b.h * 0.35, 0, 0, 0, 1)
    return g.applyMatrix4(m)
  })
  const houseGeo = uvWorld(merge(houses), 0.5)
  add(houseGeo, card('#ffffff', true))
  const ink = new THREE.LineSegments(new THREE.EdgesGeometry(houseGeo, 30), new THREE.LineBasicMaterial({ color: '#3a291c', transparent: true, opacity: 0.45 }))
  plan.add(ink); disposables.push(ink.geometry)

  // trees: two crossed triangle cards each, palms green, flamboyanes orange
  const TREES = { s_palm_real: [11, '#5f8f3a'], s_palm_coco: [8, '#6c9a3c'], s_almendro: [6.5, '#4f7f35'], s_flamboyan: [6, '#e0562a'] }
  const treeGeos = []
  for (const it of placements.street ?? []) {
    const spec = TREES[it.mesh]; if (!spec) continue
    const [h, col] = spec, w = h * 0.45, c = new THREE.Color(col)
    for (const r of [0, Math.PI / 2]) {
      const g = new THREE.BufferGeometry(), v = [-w / 2, 0, 0, w / 2, 0, 0, 0, 0, h]
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([c.r, c.g, c.b, c.r, c.g, c.b, c.r * 1.1, c.g * 1.1, c.b * 1.1], 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, -1, 0, 0, -1, 0, 0, -1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
      g.rotateZ((it.rot ?? 0) + r).translate(it.x, it.y, 0.35); treeGeos.push(g)
    }
  }
  if (treeGeos.length) add(merge(treeGeos), card('#ffffff', true))

  // street names: paper tabs lying in the street at each corner plaque, text from the plaque atlas
  if (placements.plaques?.length && atlas) {
    const pos = [], uv = [], nor = [], idx = []
    placements.plaques.forEach((q, k) => {
      const n = names.indexOf(q.name), u0 = (n % atlas.cols) / atlas.cols, v0 = 1 - (Math.floor(n / atlas.cols) + 1) / atlas.rows
      const al = Math.hypot(q.ax, q.ay), ax = q.ax / al, ay = q.ay / al, bl = Math.hypot(q.bx, q.by), ox = -q.bx / bl, oy = -q.by / bl
      const cx = q.x + ox * 3.2, cy = q.y + oy * 3.2, Wt = 9, Ht = 3.2
      for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(cx + ax * du * Wt / 2 + ox * dv * Ht / 2, cy + ay * du * Wt / 2 + oy * dv * Ht / 2, 0.9); nor.push(0, 0, 1)
        uv.push(u0 + (du + 1) / 2 / atlas.cols, v0 + (dv + 1) / 2 / atlas.rows)
      }
      const o = k * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
    const m = add(g, paperMaterial({ map: atlas.texture, side: THREE.DoubleSide }), { shadow: false }); m.renderOrder = 2
  }

  // you: a red paper pin
  const pin = new THREE.Group()
  const pinMat = paperMaterial({ color: '#c8322b' })
  pin.add(new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 12).rotateX(-Math.PI / 2).translate(0, 0, 3.5), pinMat), new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 12).translate(0, 0, 8.5), pinMat))
  pin.children.forEach(c => { c.castShadow = true }); plan.add(pin)

  // light: paperkit's key / fill / sky rig, soft shadows over the whole sheet
  const center = new THREE.Vector3(W / 2, 0, -H / 2)
  paperLights(scene, { target: center, distance: 420, shadowExtent: Math.max(W, H) * 0.7, mapSize: 4096 })

  // camera: looking down into the diorama; drag to turn it, wheel to zoom
  const camera = new THREE.PerspectiveCamera(30, 1, 5, 4000)
  let yaw = 0.35, tilt = 0.95, dist = Math.max(W, H) * 1.9
  const place = () => { camera.position.set(center.x + Math.sin(yaw) * Math.cos(tilt) * dist, Math.sin(tilt) * dist, center.z + Math.cos(yaw) * Math.cos(tilt) * dist); camera.lookAt(center) }
  place()
  return {
    scene, camera, pin,
    setPin(px, py) { pin.position.set(px, py, 0) },
    orbit(dx, dy) { yaw -= dx * 0.005; tilt = Math.max(0.45, Math.min(1.45, tilt + dy * 0.004)); place() },
    zoom(k) { dist = Math.max(80, Math.min(1400, dist * k)); place() },
    resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix() },
    dispose() { disposables.forEach(g => g.dispose()) },
  }
}

function mergeGeos(THREE, geos) {   // minimal merge for non-indexed + indexed geometries sharing position/normal/uv/color
  const parts = geos.map(g => g.index ? g.toNonIndexed() : g), out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv', 'color']) {
    if (!parts.every(g => g.attributes[name])) continue
    const size = parts[0].attributes[name].itemSize, total = parts.reduce((a, g) => a + g.attributes[name].count, 0), arr = new Float32Array(total * size)
    let o = 0; for (const g of parts) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size))
  }
  return out
}

/** attach(object, opts) → { …map, update(), dispose() }: build the diorama (opts as buildPaperMap); object is unused (it has its own scene). */
export function attach(object, opts) { const m = buildPaperMap(opts); return { ...m, update() {} } }
