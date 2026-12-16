// SPDX-License-Identifier: CC0-1.0
// A 6 second teaser: up the Market Gate street, through the arch into the lamplit square, a lamp gutters out and
// something steps out of the dark. Rendered frame by frame (a scripted camera, game logic paused), then encoded:
//   node projects/lamplighter/teaser.mjs   -> artifacts/lamplighter/teaser/lamplighter.gif, .mp4
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, resolve, relative } from 'node:path';
const { chromium } = await import(new URL('../roadside-inn/.validation/node_modules/playwright-core/index.mjs', import.meta.url).href);
const repo = resolve(import.meta.dirname, '../..'), out = resolve(repo, 'artifacts/lamplighter/teaser'), frames = resolve(out, 'frames');
await rm(frames, { recursive: true, force: true }); await mkdir(frames, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const file = resolve(repo, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (relative(repo, file).startsWith('..')) return res.writeHead(403).end();
  let body; try { body = await readFile(file); } catch { return res.writeHead(404).end(); }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const W = 960, H = 540, FPS = 15, SECONDS = 6;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/projects/lamplighter/index.html?seed=7`);
await page.waitForFunction(() => globalThis.lamplighter && !document.getElementById('go').disabled, null, { timeout: 600000, polling: 500 });
await page.click('#go');
await page.evaluate(() => lamplighter.waitFrames(3));
// set the stage: the shades put away, the lamps full, then capture mode
await page.evaluate(() => {
  const g = lamplighter;
  for (const s of g.shades) s.mesh.visible = false;
  g.W.square.lamps.forEach((l) => g.setLamp(l, 300));
  g.capture();
  const near = (x, z) => g.W.square.lamps.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
  g.__teaser = { dieA: near(9, 2), dieB: near(-9, 4), shade: g.spawnShade('square', { x: -4, z: 2 }) };
  g.__teaser.shade.mesh.visible = false;
});
const ease = (t) => t * t * (3 - 2 * t);
const n = FPS * SECONDS;
for (let f = 0; f < n; f++) {
  const t = f / FPS;
  await page.evaluate(({ t, ease }) => {
    const g = lamplighter, cam = g.camera, T = g.__teaser, U = g.W.square.town.uniforms, sp = g.SQ.spawn;
    const e = new Function('t', `return (${ease})(t)`);
    // the walk: 0-4.2 s up the street and through the gate, then settle, looking a touch left towards the fountain
    const k = e(Math.min(1, t / 4.4));
    const z = sp.z - 2 - k * 25, x = sp.x + Math.sin(t * 0.9) * 0.12 + k * 0.4;
    const floor = g.W.square.town.floorAt(x, z, 3) ?? 0;
    cam.position.set(x, floor + 1.62 + Math.sin(t * 7) * 0.015 * (1 - k * 0.7), z);
    cam.rotation.set(0.02 + k * 0.03, 0.05 * Math.sin(t * 0.6) + k * 0.12, 0, 'YXZ');
    U.uNight.value = 0.15 + t * 0.03;
    U.uLantern.value.set(x, floor + 1.3, z, 1);
    // a lamp gutters: flicker, then out; a second one follows
    const gutter = (l, t0) => { if (t < t0) return; const on = t < t0 + 0.5 ? (Math.sin(t * 60) > 0 ? 300 : 0) : 0; if ((l.oil > 0) !== (on > 0)) g.setLamp(l, on); };
    gutter(T.dieA, 3.7); gutter(T.dieB, 4.6);
    // and something steps out of the dark where the light was
    const s = T.shade, m = s.mesh;
    if (t > 4.5) {
      m.visible = true;
      const u = Math.min(1, (t - 4.5) / 1.5);
      s.position.x = -4 + u * 1.2; s.position.z = z - 7 + u * 1.6;
      const fl = g.W.square.town.floorAt(s.position.x, s.position.z, 3) ?? 0;
      m.position.set(s.position.x, fl + 0.05 + Math.sin(t * 2) * 0.05, s.position.z);
      m.rotation.y = Math.atan2(x - s.position.x, z - s.position.z);
      for (const eye of [m.userData.eyeL, m.userData.eyeR]) { eye.material.opacity = Math.min(1, u * 3); eye.material.color.set(0xff9a7a); }
    }
  }, { t, ease: ease.toString() });
  await page.evaluate(() => lamplighter.waitFrames(2));
  await page.screenshot({ path: `${frames}/f${String(f).padStart(3, '0')}.png` });
  if (f % 15 === 0) console.log(`frame ${f}/${n}`);
}
await browser.close(); server.close();
// encode: an MP4 for the socials that prefer video, and a GIF (two-pass palette)
const font = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf';
const caption = `drawtext=fontfile=${font}:text='LAMPLIGHTER':fontcolor=0xf3e3c2:fontsize=34:x=(w-text_w)/2:y=h-92:alpha='if(lt(t,4.4),0,min(1,(t-4.4)/0.6))':shadowcolor=black@0.7:shadowx=2:shadowy=2,`
  + `drawtext=fontfile=${font}:text='get out before the last lamp dies':fontcolor=0xd8c7a4:fontsize=18:x=(w-text_w)/2:y=h-50:alpha='if(lt(t,4.7),0,min(1,(t-4.7)/0.6))':shadowcolor=black@0.7:shadowx=1:shadowy=1`;
const ff = (...a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
ff('-framerate', String(FPS), '-i', `${frames}/f%03d.png`, '-vf', `${caption},format=yuv420p`, '-c:v', 'libx264', '-crf', '18', '-movflags', '+faststart', `${out}/lamplighter.mp4`);
ff('-framerate', String(FPS), '-i', `${frames}/f%03d.png`, '-vf', `${caption},scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a`, '-loop', '0', `${out}/lamplighter.gif`);
console.log('wrote', `${out}/lamplighter.gif`, `${out}/lamplighter.mp4`);
