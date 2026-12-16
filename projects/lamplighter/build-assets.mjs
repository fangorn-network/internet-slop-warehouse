// SPDX-License-Identifier: CC0-1.0
// Build Lamplighter's models and materials from zalo's LanternTown generators (MIT © Johnathon Selstad), as mirrored
// in parts/upstream/zalo-LanternTown at the commit in ingestion/github/lanterntown.provenance.json.
//
//   node projects/lamplighter/build-assets.mjs            build what's missing (Blender on the PATH, or TSQ_BLENDER)
//   node projects/lamplighter/build-assets.mjs --force    rebuild everything
//
// The generators run unchanged in a scratch copy of the mirror (Blender writes beside them). Each model's chosen level
// of detail is quantized and meshopt-compressed into assets/lt-<asset>[-<variant>].glb; each baked material's albedo,
// normal and ORM maps go to assets/mat/<name>-{albedo,normal,orm}.jpg with its tile size in assets/materials.json.
// assets/built.json records, for every output, the generator file it came from, so release.mjs can credit it.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, weld, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { MODELS } from './models.js';

const here = import.meta.dirname, repo = resolve(here, '../..');
const mirror = resolve(repo, 'parts/upstream/zalo-LanternTown');
const work = process.env.LT_WORK ?? join(tmpdir(), 'lamplighter-lt');
const out = resolve(here, 'assets'), matOut = join(out, 'mat');
const force = process.argv.includes('--force');
mkdirSync(matOut, { recursive: true });
if (!existsSync(join(work, 'tools/tsq'))) cpSync(mirror, work, { recursive: true });

const tsq = (...a) => execFileSync('python3', ['-I', 'tools/tsq', ...a], { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const builtPath = join(out, 'built.json');
const built = existsSync(builtPath) ? JSON.parse(readFileSync(builtPath, 'utf8')) : {};
const save = () => writeFileSync(builtPath, JSON.stringify(Object.fromEntries(Object.entries(built).sort()), null, 2) + '\n');

// 1. Models.
for (const m of MODELS) {
  const file = join(out, `${m.id}.glb`);
  if (existsSync(file) && !force) continue;
  const dir = join(work, 'out/lamplighter', m.id);
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const src = join(dir, m.asset, m.lod ? `${m.variant}.lod${m.lod}.glb` : `${m.variant}.glb`);
  if (!existsSync(src) || force) try {
    const log = tsq('build', m.asset, '--variants', m.variant, ...(m.lod ? ['--lods'] : []), '--out', dir);
    const line = log.split('\n').find((l) => l.includes(`${m.asset}/${m.variant}`)) ?? '';
    if (!line.startsWith('OK')) { console.log(`FAIL ${m.id}: ${line || log.slice(-400)}`); continue; }
  } catch (e) { console.log(`FAIL ${m.id}: ${String(e.stderr ?? e).slice(-400)}`); continue; }
  if (!existsSync(src)) { console.log(`FAIL ${m.id}: no ${src}`); continue; }
  const doc = await io.read(src);
  await doc.transform(weld(), dedup(), prune({ keepAttributes: true, keepExtras: true }), reorder({ encoder: MeshoptEncoder }), quantize());
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(file, doc);
  const libs = [...new Set(doc.getRoot().listMaterials().map((x) => x.getExtras()?.tsq_lib).filter(Boolean))];
  built[m.id] = { generator: `assets/${m.dir}/${m.asset}.py`, variant: m.variant, lod: m.lod ?? 0, libs };
  save();
  console.log(`OK   ${m.id} (${Math.round((Date.now() - t0) / 1000)} s)`);
}

// 2. Materials: every baked library the models use (glass, emissive, neon and the like are shader-only).
// plus what the game paves and panels with: the square's cobbles, the hotel's floors and wainscot
const EXTRA = ['cobble_granite', 'wood_planks', 'wood_oak', 'wood_painted'];
const libs = [...new Set([...EXTRA, ...Object.values(built).flatMap((b) => b.libs)])].sort();
const matsPath = join(out, 'materials.json');
const mats = existsSync(matsPath) ? JSON.parse(readFileSync(matsPath, 'utf8')) : {};
for (const name of libs) {
  if (mats[name] && !force) continue;
  if (!existsSync(join(work, 'materials', `${name}.py`))) { mats[name] = { kind: 'shader' }; continue; }
  try { tsq('mat', name, '--res', '1024'); } catch (e) { console.log(`FAIL mat ${name}: ${String(e.stderr ?? e).slice(-300)}`); continue; }
  const d = join(work, 'out/mat', name), info = JSON.parse(readFileSync(join(d, 'mat.json'), 'utf8'));
  for (const map of ['albedo', 'normal', 'orm']) {
    if (!existsSync(join(d, `${map}.png`))) continue;
    await sharp(join(d, `${map}.png`)).resize(512, 512).jpeg({ quality: map === 'normal' ? 92 : 85, mozjpeg: true }).toFile(join(matOut, `${name}-${map}.jpg`));
  }
  const ma = info.mean_albedo ?? info.preview;
  const albedo = Array.isArray(ma) ? Math.round((0.2126 * ma[0] + 0.7152 * ma[1] + 0.0722 * ma[2]) * 1000) / 1000 : undefined;
  mats[name] = { kind: info.kind, tile: info.tile, albedo, tintable: info.tintable, family: info.family, generator: `materials/${name}.py`,
    maps: ['albedo', 'normal', 'orm'].filter((m) => existsSync(join(matOut, `${name}-${m}.jpg`))) };
  writeFileSync(matsPath, JSON.stringify(Object.fromEntries(Object.entries(mats).sort()), null, 2) + '\n');
  console.log(`OK   mat ${name}`);
}
writeFileSync(matsPath, JSON.stringify(Object.fromEntries(Object.entries(mats).sort()), null, 2) + '\n');
console.log(`${Object.keys(built).length}/${MODELS.length} models, ${Object.keys(mats).length} materials in ${out}`);
const missing = MODELS.filter((m) => !built[m.id]).map((m) => m.id);
if (missing.length) console.log('missing:', missing.join(' '));
void readdirSync;
