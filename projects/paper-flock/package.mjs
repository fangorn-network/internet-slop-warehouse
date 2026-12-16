// SPDX-License-Identifier: CC0-1.0
// Package Paper Flock as one portable HTML page plus its release manifest. The papercraft kit is NOT bundled: the page
// loads xikhar's papercraft files at runtime from their published warehouse parts (the papercraft mirror), so its
// credits say what it really uses.
//   node projects/paper-flock/package.mjs
//   node publish-batch.js projects/paper-flock/release.parts.json --network baseSepolia
import { build } from 'rolldown';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const here = import.meta.dirname, repo = resolve(here, '../..');
// kit file (as the game imports it, papercraft/<path>) -> its warehouse part
const KIT = {
  'lib/paper-motion.js': 'papercraft-assets-lib-paper-motion-js',
  'lib/paper-sound.js': 'papercraft-assets-lib-paper-sound-js',
  'lib/paperkit-2d.js': 'papercraft-assets-lib-paperkit-2d-js',
  'lib/paperkit-3d.js': 'papercraft-assets-lib-paperkit-3d-js',
  'lib/paper-life.js': 'papercraft-assets-lib-paper-life-js',
  'examples/countryside.js': 'papercraft-assets-examples-countryside-js',
  'examples/built-ground.js': 'papercraft-assets-examples-built-ground-js',
};

const bundle = await build({ input: resolve(here, 'scene.js'), external: (id) => id === 'three' || id.startsWith('papercraft/'), write: false, output: { format: 'esm' } });
const js = bundle.output[0].code;

// The loader: fetch each kit part ({ code }), point its relative imports at the parts it needs, import it as a data:
// module (the page's import map still resolves `three`), then run the game with papercraft/<path> pointed the same way.
const LOADER = `
const KIT = ${JSON.stringify(KIT)}, P = window.WAREHOUSE_PARTS, urls = {};
const join = (from, rel) => { const d = from.split('/').slice(0, -1); for (const s of rel.split('/')) { if (s === '..') d.pop(); else if (s !== '.') d.push(s); } return d.join('/'); };
const rewrite = async (code, from) => {
  const specs = [...new Set([...code.matchAll(/from\\s*['"]([^'"]+)['"]/g)].map((m) => m[1]))];
  for (const s of specs) {
    const path = s.startsWith('papercraft/') ? s.slice(11) : s.startsWith('.') && from ? join(from, s) : null;
    if (path && KIT[path]) { const u = await load(path); code = code.split("'" + s + "'").join(JSON.stringify(u)).split('"' + s + '"').join(JSON.stringify(u)); }
  }
  return code;
};
const load = (path) => urls[path] ??= fetch(P[KIT[path]]).then((r) => r.json()).then((j) => rewrite(j.code, path)).then((c) => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(c));
(async () => {
  try { await import(await rewrite(document.getElementById('pf-game').textContent, null).then((c) => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(c))); }
  catch (e) { document.getElementById('loading').textContent = 'The papercraft parts did not load: ' + e.message; console.error(e); }
})();
`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Paper Flock</title>
<link rel="icon" href="data:,">
<!-- Paper Flock: herd paper sheep into the fold before sundown. Original game code CC0-1.0 (the internet slop warehouse).
     Built on Papercraft by Shikhar (xikhar), https://github.com/xikhar/papercraft at 5eea4eb, MIT: its harness and worked
     countryside scene are adapted here, and its lib/ and examples/ files load unchanged from their warehouse parts.
     three.js MIT. -->
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #c9b27e; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }
  .hint { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); font: italic 13px/1.3 Georgia, 'Times New Roman', serif;
          color: #fff6e4; opacity: .6; letter-spacing: .03em; pointer-events: none; text-shadow: 0 1px 3px #5a3a20; white-space: nowrap; }
  #loading { position: fixed; inset: 0; display: grid; place-items: center; font: italic 20px Georgia, serif; color: #5a3a20; pointer-events: none; text-align: center; padding: 0 20px; }
</style>
<script type="importmap">${JSON.stringify({ imports: { three: 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js' } })}</script>
<script>window.WAREHOUSE_PARTS={/*PARTS*/};</script>
</head>
<body>
<div id="loading">folding the meadow…</div>
<div class="hint">papercraft by Shikhar (xikhar), MIT · Paper Flock</div>
<script type="text/plain" id="pf-game">${js.replaceAll('</script', '<\\/script')}</script>
<script type="module">${LOADER}</script>
<script>const __pf = setInterval(() => { if (window.__flock) { document.getElementById('loading').remove(); clearInterval(__pf); } }, 300);</script>
</body>
</html>
`;
const out = resolve(repo, 'artifacts/paper-flock/paper-flock.html');
await mkdir(resolve(out, '..'), { recursive: true });
await writeFile(out, html);

// The papercraft mirror rides along in the manifest (publish-batch checks every use against it; unchanged parts are skipped).
const mirror = JSON.parse(await readFile(resolve(repo, 'parts/upstream/papercraft.parts.json'), 'utf8'));
const game = {
  id: 'paper-flock', type: 'game', title: 'Paper Flock · herd the paper sheep home before sundown',
  description: 'A pop-up papercraft countryside, printed cardstock folding up on hinges, and a flock of paper sheep scattered all over the page. Walk behind them to drive them through the gate into the fold before the daylight runs out; they shy away from you, drift together, graze and amble off. Space whistles and scatters every sheep near you, so use it sparingly. Each day brings more sheep (6 to 14); between days the whole world folds flat and pops back up. WASD / arrows. Built on Papercraft by Shikhar (xikhar), MIT, loaded from its warehouse parts.',
  tags: ['herding', 'papercraft', 'pop-up', 'casual', 'arcade', 'threejs', 'sheep', 'countryside'],
  file: '../artifacts/paper-flock/paper-flock.html', author: 'the internet slop warehouse', license: 'CC0-1.0 AND MIT',
  made: { method: 'hand', ai: 'code', tool: 'Claude Code' },
  uses: ['papercraft', 'papercraft-license', ...Object.values(KIT)].sort(),
};
await writeFile(resolve(here, 'release.parts.json'), JSON.stringify([...mirror, game], null, 2) + '\n');
console.log(`paper-flock: ${html.length} characters; uses ${game.uses.length} papercraft parts`);
