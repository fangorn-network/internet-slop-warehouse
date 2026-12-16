// Browser check for Noche de Ahogados (index.html?game): loads the game, runs scripted moments and screenshots them,
// fails on any console error. Screenshots go to artifacts/noche/.
//   node projects/cartagena/check-game.mjs [seed]     (SHOTS=day,night for a subset)
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { extname, resolve, relative } from 'node:path'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs', import.meta.url).href)
const here = import.meta.dirname, out = resolve(here, '../../artifacts/noche'); await mkdir(out, { recursive: true })
const seed = +(process.argv[2] ?? 1)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' }
const server = createServer(async (req, res) => {
  if (req.url.startsWith('/favicon')) return res.writeHead(204).end()
    const file = resolve(here, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (relative(here, file).startsWith('..')) return res.writeHead(403).end()
  let body; try { body = await readFile(file) } catch { console.log('404', req.url); return res.writeHead(404).end() }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const errors = [], logs = []
const only = process.env.SHOTS?.split(',')
const want = n => !only || only.includes(n)
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } })
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); else if (/^(BONES|NOCHE)/.test(m.text())) logs.push(m.text()) })
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?game&seed=${seed}&ao=0${process.env.Q ?? ''}`)
  page.on('console', m => { if (m.type() === 'warning' || /^LOAD/.test(m.text())) console.log('PAGE', m.text().slice(0, 300)) })
  await page.waitForFunction(() => !document.getElementById('load'), null, { timeout: +(process.env.LOAD_MS ?? 300000), polling: 500 }).catch(e => { console.log('ERRORS', errors); throw e })
  await page.waitForTimeout(8000)
  const info = await page.evaluate(() => { const n = window.__noche; return { spawns: n.spawns.length, items: n.world.state.items.length, street: n.streetPts.length, start: n.start, walk: n.grid.walk.reduce((a, v) => a + v, 0), cells: n.grid.walk.length, lamps: n.world.lanterns.length } })
  console.log('NOCHE', JSON.stringify(info))
  if (want('day')) await page.screenshot({ path: `${out}/day.png`, timeout: 400000 })
  // dusk: skip the day (pickups granted), light the three nearest faroles by walking to them
  await page.evaluate(() => { const n = window.__noche; n.skip() })
  await page.evaluate(() => { const n = window.__noche, w = n.world, p = w.player('me'), [sx, sy] = n.start
    const ls = w.lanterns.map((l, i) => [i, Math.hypot(l.gx - sx, l.gy - sy)]).sort((a, b) => a[1] - b[1]).slice(0, 4)
    for (const [i] of ls) { const l = w.lanterns[i]; p.x = l.gx; p.y = l.gy; w.command('me', { type: 'light', lantern: i }) } })
  await page.waitForTimeout(3000); if (want('dusk')) await page.screenshot({ path: `${out}/dusk.png`, timeout: 400000 })
  await page.evaluate(() => window.__noche.skip())   // → night
  await page.evaluate(() => window.__noche.advance(50))   // fifty seconds of night, simulated (swiftshader frames are slow)
  await page.waitForTimeout(8000)
  const night = await page.evaluate(() => { const w = window.__noche.world; return { phase: w.state.phase, enemies: w.state.enemies.map(e => [e.mode, Math.round(e.x), Math.round(e.y), Math.round(e.hp)]), lit: w.state.lit.reduce((a, v) => a + (v ? 1 : 0), 0), hp: w.player('me').hp, pool: window.__noche.pool.size } })
  console.log('NIGHT', JSON.stringify(night))
  if (want('night')) await page.screenshot({ path: `${out}/night.png`, timeout: 400000 })
  // look at the nearest ahogado
  await page.evaluate(() => { const n = window.__noche, w = n.world, es = w.state.enemies.filter(e => e.mode !== 'dead' && e.mode !== 'fall'); if (!es.length) return
    const p = w.player('me'); const e = es.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; window.__lookAt = [e.x, e.y] })
  await page.evaluate(() => { if (window.__lookAt) window.__noche.face(...window.__lookAt, -0.05); window.__noche.torch(true) })
  await page.waitForTimeout(3000); if (want('torch')) await page.screenshot({ path: `${out}/torch.png`, timeout: 400000 })
} finally { await browser.close(); server.close() }
console.log(logs.join('\n'))
console.log(JSON.stringify({ errors: errors.slice(0, 10) }, null, 1))
if (errors.length) process.exit(1)
