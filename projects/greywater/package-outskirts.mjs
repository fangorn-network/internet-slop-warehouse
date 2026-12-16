import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { init, parse } from 'es-module-lexer';
import { LITE, MOBILE_LOD, PART_IDS, url as innAsset } from '../roadside-inn/assets.js';

const repo=fileURLToPath(new URL('../../',import.meta.url));
const release=resolve(process.argv[2] ?? '/tmp/greywater-release');
const project=join(repo,'projects/greywater');
const inn=join(repo,'projects/roadside-inn');
const staged=join(release,'public');
const files=new Set();
const bare={
  three:'node_modules/three/build/three.module.js',
  'three/addons/':'node_modules/three/examples/jsm/',
  '@dimforge/rapier3d-compat':'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs',
};
await init;
function include(path) {
  const file=relative(repo,path);
  if (file.startsWith('../') || isAbsolute(file)) throw Error(`Release path escapes the repository: ${file}`);
  if (files.has(file)) return;
  if (!existsSync(path)) throw Error(`Missing runtime dependency: ${file}`);
  files.add(file);
  const destination=join(staged,file);
  mkdirSync(dirname(destination),{recursive:true});
  copyFileSync(path,destination);
  if (!['.js','.mjs'].includes(extname(path))) return;
  const source=readFileSync(path,'utf8');
  for (const record of parse(source)[0]) {
    const name=record.n;
    if (!name) continue;
    if (name.startsWith('.')) include(fileURLToPath(new URL(name,pathToFileURL(path))));
    else if (bare[name]) include(join(repo,bare[name]));
    else if (name.startsWith('three/addons/')) include(join(repo,bare['three/addons/'],name.slice(13)));
    else throw Error(`Unmapped import ${name} in ${file}`);
  }
  if (!file.startsWith('projects/greywater/') || file.endsWith('/interiors.js')) return;
  for (const [,asset] of source.matchAll(/['"](\.\.?\/[^'"\n]*?\.(?:glb|hdr|jpg|png|json|ogg|animal))['"]/g)) {
    include(resolve(dirname(path),asset));
  }
}
const atProject=name=>include(join(project,name));
atProject('infinite.html');
atProject('outskirts-hud.css');
atProject('infinite.js');
atProject('YEAR-TEN.md');
atProject('ASSET-CREDITS.md');
atProject('README.md');
for (const file of ['wet-walk','bridge-parapet','trail-fence']) {
  atProject(`fog-walk/capture/${file}.webp`);
}
for (const kit of ['dry-ground','bark']) for (const channel of ['diff','nor_gl','rough']) {
  include(join(repo,'parts/midwest-town',kit,`${channel}.jpg`));
}
for (const file of ['roadway-luminaire','roadway-debris','dead-log-lod','street-infrastructure','dead-hardwoods','dead-hardwoods-far']) {
  include(join(repo,'parts/midwest-town/fixtures',`${file}.glb`));
}
for (const channel of ['normal','roughness']) include(join(repo,'parts/haven',`ph-hotel-concrete-${channel}.jpg`));
include(join(repo,'node_modules/three/LICENSE'));
include(join(repo,'parts/upstream/threejs-procedural-animals/LICENSE'));
include(join(repo,'parts/upstream/threejs-procedural-animals/README.md'));
include(join(inn,'licenses/rocketbox-NOTICE.md'));
const rapierLicense=join(repo,'node_modules/@dimforge/rapier3d-compat/LICENSE');
if (existsSync(rapierLicense)) include(rapierLicense);

const furnishings=readFileSync(join(project,'interiors.js'),'utf8');
for (const [,asset] of furnishings.matchAll(/'([^'\n]+\.glb)'/g)) include(resolve(repo,'parts',asset));
const hotelList=furnishings.slice(furnishings.indexOf('const hotelFiles'),furnishings.indexOf('export function loadFurnishings'));
for (const [,id] of hotelList.matchAll(/'([a-z0-9-]+)'/g)) include(join(inn,'assets',`hotel-${id}.glb`));
for (const basename of ['ph-hotel-oak','ph-store-floor']) for (const role of ['color','normal','roughness']) {
  include(join(repo,'parts/haven',`${basename}-${role}.jpg`));
}
for (const role of ['color','normal','orm']) include(join(repo,'parts/haven/cartagena',`ph-wood-peeling-paint-weathered-${role}.jpg`));
for (const name of ['plaster-rough','roof-tile-clay','cobble-granite']) {
  include(join(repo,'projects/cartagena/textures',`${name}-albedo.jpg`));
}
const hotelIds=new Set([...PART_IDS,...[...MOBILE_LOD].map(id=>LITE.has(id)?`${id}-lite`:id)]);
for (const id of hotelIds) {
  if (id.startsWith('rb-') || id.endsWith('-sky') || id==='kenney-thrift-foley') continue;
  const extension=/(?:-color|-normal|-roughness)$/.test(id)?'jpg':'glb';
  include(resolve(inn,innAsset(id,extension)));
}
const bytes=[...files].reduce((sum,path)=>sum+statSync(join(repo,path)).size,0);
console.log(`Staged ${files.size} runtime and reference files (${Math.round(bytes/1048576)} MiB) in ${staged}`);
