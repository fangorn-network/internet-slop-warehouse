// Browser check for Ciudad Amurallada: renders views chosen from the town data (a block corner, a facade straight
// on, a corner roofline from above, a side wall exposed where a taller house stands beside a shorter one) and fails on
// any console error. Screenshots go to artifacts/cartagena/.
//   node projects/cartagena/check.mjs [seed]        (VIEWS=corner,night for a subset)
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { extname, resolve, relative } from 'node:path'
import * as worldgen from './src/worldgen.js'
import { generate, placements, warp } from './src/cartagena-town.js'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs', import.meta.url).href)
const here = import.meta.dirname, repo = resolve(here, '../..'), out = resolve(repo, 'artifacts/cartagena')
await mkdir(out, { recursive: true })
const seed = +(process.argv[2] ?? 1)
const kit = JSON.parse(await readFile(resolve(here, 'out/cartagena-tiles.json'), 'utf8'))
const town = generate({ seed, kit, worldgen }), { p: wp } = warp(town), P0 = placements(town, kit), { bodies, poles, fountains } = P0, almendro = (P0.street ?? []).find(m => m.mesh === 's_almendro')

// cam = plan x, y, eye height, yaw (deg, 0 = north, forward = (-sin, cos)), pitch (deg)
// camAt: from/at already on the bent plan
const camAt = ([x, y], [tx, ty], h, pitch = 0) => [x, y, h, Math.atan2(-(tx - x), ty - y) * 180 / Math.PI, pitch].map(v => +v.toFixed(2)).join(',')
const look = (from, at, h, pitch = 0) => { const [x, y] = wp(...from), [tx, ty] = wp(...at); return [x, y, h, Math.atan2(-(tx - x), ty - y) * 180 / Math.PI, pitch].map(v => +v.toFixed(2)).join(',') }
const mid = town.blocks.filter(b => b.kind === 'houses')[Math.floor(town.blocks.filter(b => b.kind === 'houses').length / 2)]
const [x0, y0, w] = mid.rect, sw = town.sidewalk, corner = [x0 + w - sw, y0 + sw]   // the block's south-east corner
const facadeB = town.buildings.find(b => b.normal[1] === -1 && b.uppers >= 2 && b.origin[1] === y0 + sw && b.origin[0] > x0 + 10) ?? town.buildings[0]
const fm = [facadeB.origin[0] + facadeB.bays * kit.bay / 2, facadeB.origin[1]]
// exposed side wall: a house at least one storey taller than the next one along the same side
let step = null
for (let k = 1; k < town.buildings.length && !step; k++) {
  const a = town.buildings[k - 1], b = town.buildings[k]
  if (a.dir + '' === b.dir + '' && a.uppers >= b.uppers + 1 && a.normal[1] === -1) step = [b.origin[0], b.origin[1], kit.heights.ground + b.uppers * kit.heights.upper + kit.heights.top]
}
// corner houses that turn with a tiled eave, and with a wooden balcony run (corner pieces)
const endCorner = b => { const w = b.bays * kit.bay; return [b.origin[0] + b.dir[0] * w, b.origin[1] + b.dir[1] * w] }
const out1 = (c, b, d) => [c[0] + (b.dir[0] + b.normal[0]) * d, c[1] + (b.dir[1] + b.normal[1]) * d]   // diagonally out from the corner
const eaveB = town.buildings.find(b => b.open.end && b.roof === 't_eave')
const balB = town.buildings.find(b => b.open.end && b.styles[0] === 'run')
const views = {
  corner: look([corner[0] + sw + 3, corner[1] - sw - 3], corner, 1.7, 14),   // from the middle of the crossing
  facade: look([fm[0], fm[1] - 6.5], fm, 1.7, 22),
  roofline: look([corner[0] + 14, corner[1] - 14], [corner[0] - 2, corner[1] + 2], 22, -30),
  eave: eaveB ? look(out1(endCorner(eaveB), eaveB, 4), endCorner(eaveB), 1.7, 42) : null,
  balcony: balB ? look(out1(endCorner(balB), balB, 4.2), endCorner(balB), 1.7, 30) : null,
  // the utility network: a fountain plaza, a junction pole, a street at night (lit rooms only where the grid reaches)
  tree: almendro ? camAt([almendro.x - 7, almendro.y - 6], [almendro.x, almendro.y], 1.7, 18) : null,
  fountain: fountains[0] ? camAt([fountains[0].x - 7, fountains[0].y - 7], [fountains[0].x, fountains[0].y], 1.7, -4) : null,
  pole: poles[0] ? camAt([poles[0].x + 6, poles[0].y - 6], [poles[0].x, poles[0].y], 1.7, 28) : null,
  night: look([fm[0], fm[1] - 6.5], [fm[0] + 25, fm[1] - 1], 1.7, 10) + '&t=3',
  // interiors: the debug ?room=N,type camera stands in a room's corner looking across it
  patio: '?room=2,patio', patio2: '?room=9,patio', sala: '?room=3,sala', alcoba: '?room=4,alcoba', cocina: '?room=2,cocina', tienda: '?room=1,tienda', estudio: '?room=0,estudio', resto: '?room=0,restaurante', servicio: '?room=1,servicio,cut', restopatio: '?room=0,patio&prog=restaurante', hammock: '?room=0,alcoba&find=hammock', roofstair: '?roofcam=3,stair', roof: '?roofcam=3', wallwalk: '?wallcam=1', kitchen: '?room=0,cocina&find=f_stove', bano: '?room=0,bano&find=f_toilet', comedor: '?room=0,comedor&find=f_table', estudio2: '?room=0,estudio&find=f_bookcase',
  shelf: '?room=0,tienda&find=f_shelf', corredor: '?room=0,corredor', stair: '?roofcam=1,stair', azotea: '?roofcam=2',
  pico: (() => { const pc = (P0.street ?? []).find(m => /^s_pico/.test(m.mesh)); return pc ? camAt([pc.x + Math.cos(pc.rot - Math.PI / 2) * 5.5, pc.y + Math.sin(pc.rot - Math.PI / 2) * 5.5], [pc.x, pc.y], 1.7, 8) : null })(),
  sidewall: step ? look([step[0] + 3, step[1] - 3], [step[0] - 0.5, step[1] + 5], step[2] + 1.5, 8) : null,   // just above the shorter roof
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg' }
const server = createServer(async (req, res) => {
  if (req.url.startsWith('/favicon')) return res.writeHead(204).end()
  const file = resolve(here, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname))
  if (relative(here, file).startsWith('..')) return res.writeHead(403).end()
  let body; try { body = await readFile(file) } catch { return res.writeHead(404).end() }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = [], shots = {}
try {
  const only = process.env.VIEWS?.split(',')   // VIEWS=corner,night to render a subset
  for (const [name, cam] of Object.entries(views)) {
    if (!cam || only && !only.includes(name)) continue
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } })
    page.on('pageerror', e => errors.push(`${name}: ${e.message}`))
    page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`) })
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html${cam.startsWith('?') ? cam + '&ao=0&t=1&seed=' + seed : `?seed=${seed}&cam=${cam}${cam.includes('&t=') ? '' : '&t=1'}`}`)
    await page.waitForFunction(() => !document.getElementById('load'), null, { timeout: +(process.env.LOAD_MS ?? 300000), polling: 500 })
    await page.waitForTimeout(cam.startsWith('?') ? 25000 : 6000)   // textures and interiors stream in (rooms: wait for their house)
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 400000 }); shots[name] = cam
    await page.close()
  }
} catch (e) { console.log("ERRORS", errors.slice(0, 8)); throw e } finally { await browser.close(); server.close() }
await writeFile(`${out}/check.json`, JSON.stringify({ seed, views: shots, errors, bodies: bodies.length }, null, 1))
console.log(JSON.stringify({ seed, shots, errors }, null, 1))
if (errors.length) process.exit(1)
