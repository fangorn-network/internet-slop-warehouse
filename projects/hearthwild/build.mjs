#!/usr/bin/env node
// Build Hearthwild for the warehouse: one self-contained game HTML (three from the import map) and a stand-alone
// ES module per reusable part. Output goes to parts/hearthwild/. Run from the repo root: node projects/hearthwild/build.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const here = 'projects/hearthwild', out = 'parts/hearthwild';
mkdirSync(out, { recursive: true });
const bundle = (entry, file, minify) => {
  execFileSync('npx', ['-y', 'esbuild@0.24.2', join(here, entry), '--bundle', '--format=esm', '--external:three', '--external:three/*', '--legal-comments=inline', '--target=es2022', ...(minify ? ['--minify'] : []), `--outfile=${file}`], { stdio: 'inherit' });
  return readFileSync(file, 'utf8');
};

// The game: inline the bundle in place of the module script tag.
const js = bundle('main.js', join(process.env.TMPDIR ?? '/tmp', 'hearthwild.main.js'), true);
const html = readFileSync(join(here, 'index.html'), 'utf8');
const tag = '<script type="module" src="./main.js"></script>';
if (!html.includes(tag)) throw Error('index.html: module tag not found');
const banner = '/* Hearthwild: original code CC0-1.0. Bundles the Trystero 0.27 transport (MIT, see the trystero-027-license part). */\n';
writeFileSync(join(out, 'hearthwild.html'), html.replace(tag, () => `<script type="module">${banner}${js.replaceAll('</script', '<\\/script')}</script>`));

// The parts: each module with its own dependencies inlined, readable (not minified).
for (const [src, id] of [['world.js', 'meadow-world'], ['land.js', 'meadow-land'], ['trees.js', 'broadleaf-trees'], ['fauna.js', 'meadow-fauna'], ['props.js', 'meadow-camp'], ['sim.js', 'hearthwild-rules'], ['hamlet.js', 'meadow-hamlet'], ['map.js', 'parchment-map']]) bundle(src, join(out, `${id}.js`), false);
console.log('built', out);
