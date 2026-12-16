import { build } from 'rolldown';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { readdir, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { IMPORTMAP, external } from '../roadside-inn/imports.mjs';
import { exportsOf } from '../../part.js';

const root=resolve(import.meta.dirname,'../..');
const output=resolve(process.argv[2]??'/tmp/greywater-warehouse-release');
const name='greywater-outskirts';
const runtime='greywater-runtime';
const mime={'.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ogg':'audio/wav','.json':'application/json','.animal':'application/json'};
const license='CC0-1.0 AND MIT AND Apache-2.0';
const author='the internet slop warehouse';
await mkdir(output,{recursive:true});
execFileSync(process.execPath,[join(import.meta.dirname,'package-outskirts.mjs'),output],{stdio:'inherit'});
const stage=join(output,'public');
const files=async dir=>(await readdir(dir,{recursive:true,withFileTypes:true})).filter(x=>x.isFile()).map(x=>join(x.parentPath,x.name)).sort();

const inventories=(await Promise.all(['parts','projects','ingestion'].map(dir=>files(join(root,dir))))).flat()
  .filter(file=>file.endsWith('.parts.json')||file===join(root,'parts/parts.json'));
const metadata=new Map();
for (const inventory of inventories) {
  const entries=JSON.parse(await readFile(inventory,'utf8'));
  if (!Array.isArray(entries)) continue;
  for (const entry of entries) {
    if (entry.type==='asset' && entry.file) metadata.set(relative(root,resolve(root,'parts',entry.file)),entry);
  }
}

const newAssetDetails={
  'crossing-map': ['Siltbank crossing survey', 'OpenStreetMap contributors and USGS', 'Adapted OpenStreetMap roads, trails and building footprints with USGS 3DEP elevation. OpenStreetMap data under ODbL 1.0, https://opendatacommons.org/licenses/odbl/1-0/.'],
  'ruth-water-operator': ['Morgan · Siltbank water operator', author, 'Original workwear and gear. Face, eyes and hair adapted from MakeHuman’s CC0 system assets.'],
  'kennel-dog': ['Kennel dog · rigged', 'Quaternius', 'Subdivided Husky rig with coat colors and walk, run, eating and reaction clips.'],
  'county-wolf': ['County wolf · rigged', 'Quaternius', 'Subdivided Wolf rig with coat colors and movement, charge and reaction animation.'],
  'trail-dog': ['Trail dog · original rig input', 'Quaternius', 'Original Quaternius Husky GLB used as the Blender refinement input.'],
  'feral-hound': ['Wolf · original rig input', 'Quaternius', 'Original Quaternius Wolf GLB used as the Blender refinement input.'],
  'heartland-lobby': ['Heartland Inn lobby loop', '식료품groceries', 'Radio-filtered excerpt from the Warehouse lobby loop assembled from Ascension.'],
  'streetlamp': ['Cast-iron streetlamp · Greywater LOD', 'Josh Dean', 'Decimated Poly Haven Street Lamp 01 with its original PBR textures.'],
  'municipal-water-tower': ['Riveted municipal water tower', author, 'Blender model of a 22.7 m elevated riveted steel tank with catwalk, ladder, tie rods and caisson footings.'],
  'millrace-drum': ['Poly Haven · Barrel 03', 'Serhii Khromov', 'CC0 scan of a worn industrial drum, packed as a GLB with its original 1K maps.'],
};
const aliases={
  'projects/greywater/fog-walk/capture/wet-walk.webp':'parts/haven/ph-hotel-concrete-color.jpg',
  'projects/greywater/fog-walk/capture/bridge-parapet.webp':'projects/greywater/assets/facades/concrete-slab-wall-color.jpg',
  'projects/greywater/fog-walk/capture/trail-fence.webp':'projects/greywater/assets/facades/weathered-plank-siding-color.jpg',
};
const streetKit='parts/midwest-town/fixtures/street-infrastructure.glb';
const streetIO=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const street=await streetIO.read(join(stage,streetKit));
await street.transform(quantize({quantizePosition:16,quantizeNormal:12,quantizeTexcoord:16,
  quantizeGeneric:12,pattern:/^(POSITION|NORMAL|TEXCOORD|TANGENT)/}));
await streetIO.write(join(stage,streetKit),street);
const paths=(await files(stage)).map(file=>relative(stage,file)).filter(path=>
  !Object.hasOwn(aliases,path) &&
  Object.hasOwn(mime,extname(path)) && !path.startsWith('node_modules/'));
const sourceInputs=['projects/greywater/assets/trail-dog.glb','projects/greywater/assets/feral-hound.glb'];
for (const path of sourceInputs) paths.push(path);
const facadeAuthors={
  'weathered-plank-siding':'Dimitrios Savva',
  'brick-wall-09':'Matterfield and Rob Tuytel',
  'concrete-slab-wall':'Dimitrios Savva',
  'roof-slates-03':'Rob Tuytel',
};
const assets=[];
for (const path of paths.sort()) {
  const ext=extname(path), stem=basename(path,ext), meta=metadata.get(path);
  const local=path.startsWith('projects/greywater/');
  const surveySource=path.startsWith('projects/greywater/fog-walk/capture/')||stem==='crossing-map';
  const facade=Object.keys(facadeAuthors).find(name=>stem.startsWith(name+'-'));
  const detail=ext==='.animal'?[
    `Greywater · ${stem.replaceAll('-',' ')}`,'Majid Manzarpour and procedural-animals contributors',
    'Baked individual from the MIT-licensed Three.js Procedural Animals library.',
  ]:stem.startsWith('worn-asphalt-')?[
    `Poly Haven · ${stem.replaceAll('-',' ')}`,'Amal Kumar','Original CC0 map from Poly Haven’s Worn Asphalt material.',
  ]:stem.startsWith('blue-metal-plate-')?[
    `Poly Haven · ${stem.replaceAll('-',' ')}`,'Rob Tuytel','Original CC0 map from https://polyhaven.com/a/blue_metal_plate.',
  ]:facade?[
    `Poly Haven · ${stem.replaceAll('-',' ')}`,facadeAuthors[facade],
    `Original CC0 map from https://polyhaven.com/a/${facade.replaceAll('-','_')}.`,
  ]:newAssetDetails[stem];
  const descriptive=stem.replace(/^ph-/,'').replaceAll('-',' ');
  let file=join(stage,path);
  if (sourceInputs.includes(path)) file=join(root,path);
  let previewPath=sourceInputs.includes(path)?null:`public/${path}`;
  if (ext==='.animal') {
    previewPath=`animals/${stem}.json`;
    await mkdir(join(output,'animals'),{recursive:true});
    const wrapped=join(output,previewPath);
    await writeFile(wrapped,JSON.stringify({format:'greywater-animal/gzip',data:gzipSync(await readFile(file)).toString('base64')}));
    file=wrapped;
  }
  if (ext==='.ogg') {
    await mkdir(join(output,'audio'),{recursive:true});
    previewPath=`audio/${stem}.wav`;
    const wav=join(output,previewPath);
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',file,'-c:a','pcm_s16le',wav]);
    file=wav;
  }
  const bytes=await readFile(file);
  const id=local?`greywater-${stem}`:(meta?.id??stem);
  const hash=createHash('sha256').update(bytes).digest('hex');
  const fallbackLicense=stem==='crossing-map'?'ODbL-1.0':ext==='.animal'?'MIT':local&&stem.startsWith('base-four-')?'BSD-4-Clause':path.includes('town-materials')?'CC0-1.0':null;
  assets.push({
    path,file,previewPath,hash,size:bytes.length,id,local,license:meta?.license??fallbackLicense??(local&&!surveySource?'CC0-1.0':null),
    title:detail?.[0]??meta?.title??(local?`Greywater · ${descriptive}`:descriptive),
    author:detail?.[1]??meta?.author??(local&&stem.startsWith('dog-')?'USC Cinema and Sunset Editorial':author),
    description:detail?.[2]??meta?.description??(local&&stem.startsWith('dog-')?
      'A cleaned field recording from the CC0 Red Library Animals Dogs collection.':'A reusable game asset used in Greywater: The Outskirts.'),
    tags:[...new Set([...(meta?.tags??[]),'greywater',ext==='.glb'||ext==='.animal'?'model':ext==='.ogg'?'audio':ext==='.json'?'data':'texture'])],
    mime:mime[ext],
  });
}

const parseAssets={
  name:'warehouse-files',
  resolveId(id,importer) {
    const version=id.indexOf('?v=');
    if (importer && id.startsWith('./') && version!==-1) {
      return resolve(dirname(importer),id.slice(0,version));
    }
  },
  transform(code,id) {
    if (!id.startsWith(root+'/')||id.includes('/node_modules/')) return;
    const base=JSON.stringify(relative(root,id));
    const url=(_match,arg)=>`globalThis.__greywaterAsset(${arg},${base})`;
    const transformed=code.replace(/new URL\(\s*([^,]+?),\s*import\.meta\.url\)/gs,url)
      .replace(/\b(loadAsync|fetch)\(\s*(['"])(\.\.?\/[^'"]+\.(?:glb|jpg|png|ogg|json))\2/g,
        (_match,fn,_quote,path)=>`${fn}(globalThis.__greywaterAsset(${JSON.stringify(path)},${base}).href`);
    return transformed===code?null:transformed;
  },
};
async function bundle(input,plugin) {
  const result=await build({input,write:false,external,plugins:[...(plugin?[plugin]:[]),parseAssets],
    output:{format:'esm',codeSplitting:false,minify:false}});
  return result.output.find(item=>item.type==='chunk').code;
}
const parts=[];
async function logic(id,title,kind,description,entry,labels) {
  const plugin={name:'greywater-logic-entry',resolveId(id){return id==='greywater-entry'?'\0greywater-entry':null;},
    load(id){return id==='\0greywater-entry'?entry:null;}};
  const js=await bundle('greywater-entry',plugin);
  if (/\bimport\.meta\.url\b/.test(js)) throw Error(`Unresolved relative URL in ${id}`);
  const file=join(output,`${id}.js`);
  await writeFile(file,js);
  await writeFile(join(output,`${id}.json`),JSON.stringify({js}));
  const found=exportsOf(js);
  if (labels.some(e=>!found.includes(e.name))) throw Error(`Missing exports for ${id}`);
  parts.push({id,file,title,kind,description,type:'logic',author,license,
    tags:['greywater','three.js',kind],exports:labels});
}
const spec=(name,signature,does)=>({name,signature,does});
const project=path=>JSON.stringify(join(import.meta.dirname,path));
await logic(runtime,'Greywater · complete game runtime','controller','The full Greywater browser engine and authored game logic with the current Heartland integration. Loads path-keyed, pinned assets. Intended for the Greywater shell and preservable as an ES module.',
  `import {startup} from ${project('infinite.js')}; export {startup}; export async function attach(){await startup;}`,
  [spec('attach','attach() → Promise<void>','Start the assembled game in its HTML shell.'),spec('startup','Promise<void>','Ready when the Greywater runtime initializes.')]);
await logic('greywater-terrain','Greywater · terrain and district planning','rule','Infinite seeded terrain, washes and crossings, grading, settlement placement and socket-constrained district generation.',
  `export * from ${project('outskirts-land.js')}; export {planDistrict,blockDepth} from ${project('infinite-plan.js')}; export {createLandscape as attach} from ${project('outskirts-land.js')};`,
  [spec('attach','attach(seed, options) → Landscape','Create a seeded landscape.'),spec('createLandscape','createLandscape(seed, options) → Landscape','Get the terrain and settlement sampler.'),spec('planDistrict','planDistrict(seed, cx, cz, profile, ...) → District','Resolve the lots and paths in a chunk.')]);
await logic('greywater-survival-rules','Greywater · survival and inventory','rule','Survival meters, supplies, quick slots, portable inventory, campfires, rest, sleeping and checkpoint data.',
  `export * from ${project('outskirts-survival.js')}; export * from ${project('survival-loop.js')}; export {survivalState as attach} from ${project('outskirts-survival.js')};`,
  [spec('attach','attach(saved) → Survival','Restore the meters and item claims.'),spec('updateSurvival','updateSurvival(state, dt, context)','Apply exposure, exertion, thirst and radiation.'),spec('restAtCamp','restAtCamp(journey, state, options)','Advance time and rest by a lit fire.')]);
await logic('greywater-utility-network','Greywater · connected utilities','rule','Branch and grid simulation with breakable pipes, cumulative leaks, cross-feeds, isolating valves, switchboards and a manual reserve.',
  `export * from ${project('outskirts-utilities.js')}; export {createUtilities as attach} from ${project('outskirts-utilities.js')};`,
  [spec('attach','attach(plan, saved) → Utilities','Build or restore the network simulation.'),spec('utilityPlan','utilityPlan(land) → Plan','Lay out pipe fixtures and feeder edges.')]);
await logic('greywater-wagon-controller','Greywater · station wagon controller','controller','First-person wagon simulation with a four-wheel contact check, terrain grade, reverse, steering and fuel depletion.',
  `export * from ${project('outskirts-car.js')}; export {parkedCar as attach} from ${project('outskirts-car.js')};`,
  [spec('attach','attach(spawn, saved) → Wagon','Create or restore a parked wagon.'),spec('advanceCar','advanceCar(car, dt, throttle, steer, surface)','Step the vehicle and sample wheel contact.')]);
await logic('greywater-radio-logic','Greywater · portable VHF radio','effect','Original handheld radio model with working telescoping antenna, tuning knob, LCD frequency display and a range-dependent signal model.',
  `export * from ${project('outskirts-radio.js')}; export {radioModel as attach} from ${project('outskirts-radio.js')};`,
  [spec('attach','attach({ display }) → { root, set }','Build the radio model.'),spec('radioSignal','radioSignal(player, radio, source) → number','Read received signal strength.')]);
await logic('greywater-distant-buildings','Greywater · distance scenery','effect','Batched building and municipal water-tower silhouettes for matching procedural layouts before their detailed assets arrive.',
  `export {districtSilhouettes, districtSilhouettes as attach} from ${project('outskirts-silhouettes.js')};`,
  [spec('attach','attach(districtPlan) → THREE.Group','Build the lightweight district silhouettes.')]);

const sourceArchive=join(output,'greywater-source.json');
const sourceExt=new Set(['.js','.mjs','.css','.html','.json','.py','.md']);
const archiveFiles=new Map();
for (const file of await files(stage)) {
  const path=relative(stage,file);
  if (sourceExt.has(extname(path))&&!path.startsWith('node_modules/')) archiveFiles.set(path,file);
}
for (const file of await files(import.meta.dirname)) {
  if (sourceExt.has(extname(file)) && basename(file)!=='warehouse-release.lock.json' &&
      !relative(import.meta.dirname,file).startsWith('fog-walk/capture/')) archiveFiles.set(relative(root,file),file);
}
for (const path of ['package.json','package-lock.json']) archiveFiles.set(path,join(root,path));
const sourceEntries=await Promise.all([...archiveFiles].sort(([a],[b])=>a.localeCompare(b)).map(async ([path,file])=>[
  path,await readFile(file,'utf8'),
]));
await writeFile(sourceArchive,JSON.stringify({format:'greywater-source-kit/1',files:Object.fromEntries(sourceEntries)}));
parts.push({id:'greywater-source-kit',type:'asset',file:sourceArchive,title:'Greywater · source and Blender kit',
  description:'Versioned game and dependency source, Blender model build scripts, road data, credits and regression checks. The Warehouse runtime pins the corresponding assets.',
  mime:'application/json',license,author,tags:['greywater','source','archive','blender','asset-pack']});
const credits=await readFile(join(import.meta.dirname,'ASSET-CREDITS.md'),'utf8');
let html=await readFile(join(import.meta.dirname,'infinite.html'),'utf8');
const css=await readFile(join(import.meta.dirname,'outskirts-hud.css'),'utf8');
const localStartup=/const \{ startup \} = await import\('\.\/infinite\.js(?:\?v=[^']+)?'\);/;
if (!localStartup.test(html)) throw Error('Greywater shell is missing its local runtime import.');
html=html.replace('<link rel="stylesheet" href="./outskirts-hud.css">',()=>`<style>${css}</style>`)
  .replace(/<script type="importmap">[\s\S]*?<\/script>/,()=>IMPORTMAP)
  .replace('<body>',()=>`<!-- ${credits.replaceAll('--','—')} -->\n<script>
const manifest=/*GREYWATER_ASSET_URLS*/;
globalThis.__greywaterFiles=manifest.files;
globalThis.__greywaterRuntime=manifest.runtime;
globalThis.__greywaterAsset=(path, owner)=>{
  const key=new URL(path,'https://assets.greywater.invalid/'+owner).pathname.slice(1);
  const url=globalThis.__greywaterFiles[key];
  if (!url) throw Error('Greywater asset missing from the release: '+key);
  return new URL(url,document.baseURI);
};
</script><body>`)
  .replace(localStartup,`const runtimeFile=await fetch(globalThis.__greywaterRuntime);
    if (!runtimeFile.ok) throw Error('Greywater runtime unavailable ('+runtimeFile.status+')');
    const {js}=await runtimeFile.json();
    const { startup } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(js));`);
const game={id:name,type:'game',title:'Greywater · The Outskirts',
  description:'A first-person wasteland survival game in an infinite Midwestern county. Scavenge real supplies, shelter and sleep at a fire, rescue a dog, tune the field radio, and reconnect the water towers. Move between ruined homes, schools, the washed-out river crossing, a relay annex and a surprisingly bright roadside inn. Features seeded districts, a drivable wagon, directional audio, two utility networks and checkpoint saves.',
  parent:{id:'heartland-inn'},author,license,tags:['survival','first-person','procedural','exploration','open-world','driving','radio','utilities','three.js']};
const manifest={runtime,assets,aliases,parts,game};
await writeFile(join(output,'release.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(join(output,'game-template.html'),html);
const localManifest={runtime:`./${runtime}.json`,files:Object.fromEntries(assets.filter(row=>row.previewPath).map(row=>[row.path,`./${row.previewPath}`]))};
for (const [path,target] of Object.entries(aliases)) {
  if (!localManifest.files[target]) throw Error(`Missing release material: ${target}`);
  localManifest.files[path]=localManifest.files[target];
}
await writeFile(join(output,`${name}.html`),html.replace('/*GREYWATER_ASSET_URLS*/',()=>JSON.stringify(localManifest)));
console.log(`Prepared ${assets.length} referenced media files, ${parts.length-1} logic parts, the source archive, and the portable game.`);
