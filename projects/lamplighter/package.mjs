// SPDX-License-Identifier: CC0-1.0
// Package Lamplighter as one portable HTML page plus its release manifest: the game, every model and material it
// loads (built from zalo's LanternTown generators, MIT, crediting the mirrored generator they came from), and the
// warehouse logic parts it uses.
//   node projects/lamplighter/package.mjs
//   node publish-batch.js projects/lamplighter/release.parts.json --network baseSepolia
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'rolldown';

const here = import.meta.dirname, repo = resolve(here, '../..');
const read = async (p) => JSON.parse(await readFile(resolve(repo, p), 'utf8'));
const built = await read('projects/lamplighter/assets/built.json');
const mats = await read('projects/lamplighter/assets/materials.json');
const { MODELS: ALL } = await import('./models.js');
const USED = ['lt-table-lantern', 'lt-luggage-stack', 'lt-crate-stack', 'lt-barrel', 'lt-cafe-chair'];
const MODELS = ALL.filter((m) => USED.includes(m.id));
const HOTEL_MATS = ['wood_planks', 'wood_oak', 'wood_painted'];
const receipts = await read('parts/upstream/lanterntown.parts.receipts.json');
const LT = receipts[0].publisher;
const mirrored = new Set((await read('parts/upstream/lanterntown.parts.json')).map((p) => p.id));
const lt = (path) => {
  const id = `lanterntown-${path}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!mirrored.has(id)) throw Error(`no mirrored part for ${path}`);
  return `${LT}/${id}`;
};
const LICENSE = lt('LICENSE'), NOTICES = lt('THIRD_PARTY_NOTICES.md'), README = lt('README.md');
const AUTHOR = 'Johnathon Selstad (zalo)';
const TOOL = 'Blender 4.0.2 (headless) running the generator unchanged via tools/tsq; meshopt-compressed by build-assets.mjs';
const credit = (what) => `${what} MIT © 2026 Johnathon Selstad (github.com/zalo); LanternTown: https://github.com/zalo/LanternTown at 35caee9, mirrored in the warehouse as the lanterntown-* parts. Built for Lamplighter.`;

const manifest = [];
// 1. models: one asset per built model, crediting its generator and the toolkit it ran on
for (const m of MODELS) {
  const b = built[m.id];
  if (!b) throw Error(`${m.id} isn't built: node projects/lamplighter/build-assets.mjs`);
  const name = m.asset.replaceAll('_', ' ');
  manifest.push({
    id: m.id, type: 'asset', mime: 'model/gltf-binary', file: `../projects/lamplighter/assets/${m.id}.glb`,
    title: `LanternTown ${name} (${m.variant.replaceAll('_', ' ')})`,
    description: credit(`The "${m.variant}" variant of LanternTown's ${name} generator (${b.generator}), ${b.lod ? `its level of detail ${b.lod}` : 'full detail'}, metres, +z front, light sockets as sock:light:* nodes. Materials are named by LanternTown library (extras.tsq_lib, tsq_tint, tsq_params; uv in metres); the lt-mat-* parts are their baked maps.`),
    tags: ['lanterntown', 'zalo', m.dir, 'parametric', 'town', 'night', 'glb', 'meshopt'],
    license: 'MIT', author: AUTHOR, made: { method: 'procedural', ai: 'code', tool: TOOL, detail: `${b.generator} variant ${b.variant}, lod ${b.lod}` },
    uses: [lt(b.generator), lt('tk/__init__.py'), LICENSE],
  });
}
// 2. materials: the baked maps of each LanternTown material library the models and the game use
const usedMats = new Set([...HOTEL_MATS, ...MODELS.flatMap((m) => built[m.id].libs)]);
for (const [name, info] of Object.entries(mats)) {
  if (!info.maps?.length || !usedMats.has(name)) continue;
  for (const map of info.maps) manifest.push({
    id: `lt-mat-${name.replaceAll('_', '-')}-${map}`, type: 'asset', mime: 'image/jpeg', file: `../projects/lamplighter/assets/mat/${name}-${map}.jpg`,
    title: `LanternTown material: ${name.replaceAll('_', ' ')} (${map})`,
    description: credit(`The ${map} map of LanternTown's procedural ${name} material (${info.generator}), baked at 1024 px and saved as a 512 px JPEG. Tiles every ${info.tile.join(' × ')} m${map === 'orm' ? '; R occlusion, G roughness, B metalness' : ''}.`),
    tags: ['lanterntown', 'zalo', 'material', 'texture', 'tileable', map],
    license: 'MIT', author: AUTHOR, made: { method: 'procedural', ai: 'code', tool: 'Blender 4.0.2 baking the material generator via tools/tsq mat; resized with sharp' },
    uses: [lt(info.generator), LICENSE],
  });
}
// 2b. LanternTown's baked town, the square itself: a mirror (origin.url), from the lanterntown manifest
const ltParts = await read('parts/upstream/lanterntown.parts.json');
for (const id of ['best', 'near', 'mid', 'lo'].map((l) => `lanterntown-out-web-nextglb-town-${l}-glb`).concat('lanterntown-web-glbtown-bvhwalk-js')) { // the town at each level, and zalo's walker
  const p = ltParts.find((x) => x.id === id);
  manifest.push({ ...p, notices: p.notices.map((n) => `${LT}/${n}`) });
}
// the sound of the town: a Christmas market recording, CC0
manifest.push({
  id: 'lamplighter-market-night', type: 'asset', mime: 'audio/mpeg', file: '../projects/lamplighter/assets/market-night.mp3',
  title: 'Christmas market, Birmingham (3 min loop)',
  description: 'A crowd at a Christmas market: voices, footsteps, a fairground organ far off. A seamless 180 s loop (3 s crossfade at the seam) cut from 55-250 s of "Christmas Market Birmingham" by JonLakeMusic, recorded 2015 (https://freesound.org/s/267400/, CC0 1.0), loudness-normalised to -20 LUFS, 80 kbps stereo MP3. Taken from the Pixabay re-host of the same recording. Lamplighter fades it as the lamps die.',
  tags: ['ambience', 'crowd', 'market', 'christmas', 'town', 'night', 'loop', 'mp3'],
  license: 'CC0-1.0', author: 'JonLakeMusic (freesound)', made: { method: 'mixed', ai: 'none', tool: 'ffmpeg: trim, crossfade loop, loudnorm' },
});
// 3. the hotel's generator parts ride along (unchanged ones are skipped), so the page gets their pins
const procgen = await read('parts/procgen.parts.json');
for (const id of ['worldgen', 'hotel-wfc', 'socket-mesher']) manifest.push(procgen.find((p) => p.id === id));

// 4. the game page
const out = await build({ write: false, input: resolve(here, 'main.js'), external: (id) => id === 'three' || id.startsWith('three/') || id === 'three-mesh-bvh', output: { format: 'esm', codeSplitting: false, minify: true } });
const js = out.output.find((x) => x.type === 'chunk').code;
let html = await readFile(resolve(here, 'index.html'), 'utf8');
const note = 'Lamplighter. Game code CC0-1.0. Every model and material is built from Johnathon Selstad\'s LanternTown generators (MIT, github.com/zalo/LanternTown); see Credits on the page and the lt-* parts. Three.js MIT.';
html = html.replace('<script type="module" src="main.js"></script>', () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script>`)
  .replace('</head>', () => `<!-- ${note} -->\n</head>`);
await mkdir(resolve(repo, 'artifacts/lamplighter'), { recursive: true });
await writeFile(resolve(repo, 'artifacts/lamplighter/lamplighter.html'), html);
const LOGIC = ['worldgen', 'hotel-wfc', 'socket-mesher', 'fps-controls', 'touch-controls', 'perception-brain', 'grid-navigation', 'resource-inventory', 'health', 'phase-cycle', 'trigger-zones', 'save-codec', 'seeded-random'];
manifest.push({
  id: 'lamplighter', type: 'game', file: '../artifacts/lamplighter/lamplighter.html',
  title: 'Lamplighter · get out before the last lamp dies',
  description: 'An extraction raid through zalo\'s LanternTown at night, played in his own baked town: the square, the Market Gate, the canal and the Hôtel de Ville, lit as he baked them in Cycles. The lamps go out one by one after midnight and the things that live in the dark come up out of the cellars. Lamplight is safe ground; a flask of oil relights a lamp; your own lantern keeps them off you but shows you to the whole square. When a lamp runs dry its corner of the bake goes dark, and the night closes in away from living light. Pick through what\'s been left by the doorsteps (running is loud), and go into the Hôtel de Ville, a different building inside every raid (wave function collapse), for the best of it: the register on the front desk in its deepest room. Get out through the Market Gate or by rowboat down the canal, or lose what you carry. Your stash keeps between raids. First person, desktop and touch.',
  tags: ['extraction', 'raid', 'night', 'lanterns', 'town', 'hotel', 'procedural', 'wfc', 'stealth', 'first-person', 'remix', 'lanterntown', 'mobile'],
  author: 'the internet slop warehouse', license: 'CC0-1.0 AND MIT', made: { method: 'hand', ai: 'code', tool: 'Claude Code' },
  parent: { publisher: LT, id: README.split('/')[1] },
  uses: [...LOGIC, 'lanterntown-web-glbtown-bvhwalk-js', ...manifest.filter((p) => p.type === 'asset').map((p) => p.id), README, LICENSE, NOTICES, lt('prompt.md'), `${LT}/parametric-environment`],
});
await writeFile(resolve(here, 'release.parts.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`lamplighter: ${html.length} characters; ${manifest.filter((p) => p.type === 'asset').length} assets; uses ${manifest.at(-1).uses.length} parts`);
