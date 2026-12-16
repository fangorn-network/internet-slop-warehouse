import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';
import * as raw from 'multiformats/codecs/raw';
import * as dagPB from '@ipld/dag-pb';
import { UnixFS } from 'ipfs-unixfs';
import { commitParts,preparePart,REPO } from '../../part.js';

const directory=resolve(process.argv[2]??'/tmp/greywater-warehouse-release');
const catalogFile=process.argv[3]??'/tmp/greywater-warehouse-view.json';
const action=process.argv[4]??'plan';
const readJSON=async file=>JSON.parse(await readFile(file,'utf8'));
const release=await readJSON(join(directory,'release.json'));
const catalog=await readJSON(catalogFile);
const gateway=catalog.gateway??'https://ipfs-test.fangorn.network';
const byID=new Map(), bySrc=new Map();
for (const row of catalog.records.filter(row=>row.type==='asset')) {
  byID.set(row.id,row);
  bySrc.set(row.payload.src,row);
}
const chunksize=262144;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const rawCID=async bytes=>CID.createV1(raw.code,await sha256.digest(bytes));
const url=src=>`${gateway}/ipfs/${src}`;
async function identify(asset) {
  const data=await readFile(asset.file);
  if (digest(data)!==asset.hash) throw Error(`File changed after packaging: ${asset.path}`);
  const candidates=[(await rawCID(data)).toString()];
  if (data.length>chunksize) {
    const links=[], file=new UnixFS({type:'file'});
    for (let offset=0;offset<data.length;offset+=chunksize) {
      const leaf=data.subarray(offset,offset+chunksize);
      file.addBlockSize(BigInt(leaf.length));
      links.push({Hash:await rawCID(leaf),Name:'',Tsize:leaf.length});
    }
    const encoded=dagPB.encode({Data:file.marshal(),Links:links});
    candidates.push(CID.createV1(dagPB.code,await sha256.digest(encoded)).toString());
  }
  const rightId=byID.get(asset.id);
  let reuse=rightId&&candidates.includes(rightId.payload.src)?rightId:
    candidates.map(src=>bySrc.get(src)).find(Boolean);
  if (!reuse && action==='resolve' && rightId) {
    const response=await fetch(url(rightId.payload.src),{signal:AbortSignal.timeout(25000)}).catch(()=>null);
    if (response?.ok && digest(new Uint8Array(await response.arrayBuffer()))===asset.hash) reuse=rightId;
  }
  const kind=asset.path.startsWith('projects/cartagena/textures/')?'MIT':null;
  return {...asset,reuse,license:asset.license??rightId?.payload.license??kind,
    id:asset.local?asset.id:`greywater-${asset.id}`};
}
async function parallel(items,limit,fn) {
  let index=0;
  const out=[];
  await Promise.all(Array.from({length:limit},async()=>{
    while (index<items.length) {const work=index++;out[work]=await fn(items[work]);}
  }));
  return out;
}
const planPath=join(directory,'publish-plan.json');
if (action==='plan'||action==='resolve') {
  const assets=await parallel(release.assets,6,identify);
  const missing=assets.filter(asset=>!asset.reuse);
  console.log(JSON.stringify({media:assets.length,reuse:assets.length-missing.length,newAssets:missing.map(a=>[a.id,a.path,a.size,a.license]),
    logic:release.parts.filter(x=>x.type==='logic').map(x=>x.id),game:release.game.id},null,2));
  await writeFile(planPath,JSON.stringify(assets,null,2)+'\n');
  process.exit(0);
}
if (!['parts','game','preview'].includes(action)) throw Error('Action must be plan, resolve, parts, game or preview.');
const assets=await readJSON(planPath);
const credits=catalog.records.filter(row=>['heartland-inn','heartland-hotel','night-audit-lobby-music','physics-world','worldgen'].includes(row.id));
const recordsById=new Map();
for (const row of credits) if (!recordsById.has(row.id)) recordsById.set(row.id,row);
const pending=assets.filter(asset=>!asset.reuse);
for (const asset of pending) if (!asset.license) throw Error(`Verify the license of ${asset.path} first`);
const receiptsPath=join(directory,'receipts.json');
const receipts=await readJSON(receiptsPath).catch(()=>[]);
const byPublishedID=new Map(receipts.map(row=>[row.id,row]));
const unique=rows=>[...new Map(rows.map(row=>[`${row.publisher}/${row.id}`,row])).values()];
const ref=row=>({id:row.id,cid:row.cid,publisher:row.publisher.toLowerCase(),repo:row.repo??REPO,type:row.type});
const resolveAsset=asset=>asset.reuse??byPublishedID.get(asset.id);
const withAliases=paths=>Object.assign(paths,Object.fromEntries(Object.entries(release.aliases??{}).map(([path,target])=>{
  if (!paths[target]) throw Error(`Missing release material: ${target}`);
  return [path,paths[target]];
})));
const releaseHTML=(template,manifest)=>template.replace('/*GREYWATER_ASSET_URLS*/',()=>JSON.stringify(manifest));

if (action==='preview') {
  const template=await readFile(join(directory,'game-template.html'),'utf8');
  const paths=Object.fromEntries(assets.flatMap(asset=>{
    const location=asset.reuse?url(asset.reuse.payload.src):asset.previewPath&&`./${asset.previewPath}`;
    return location?[[asset.path,location]]:[];
  }));
  await writeFile(join(directory,'greywater-mixed-preview.html'),releaseHTML(template,{files:withAliases(paths),runtime:`./${release.runtime}.json`}));
  process.exit(0);
}

const {me}=await import('../../me.js');
const {fangorn,network}=me();
if (network!=='baseSepolia') throw Error('Use NETWORK=baseSepolia for the public Warehouse');
const publisher=fangorn.getAddress();
async function send(rows) {
  const previous=await fangorn.engine.resolveHeadCommit(publisher,REPO);
  const state=(await fangorn.engine.stateAt(previous)).state;
  const items=rows.filter(row=>{
    const prior=byPublishedID.get(row.id)?.payload;
    return !prior || row.type==='asset' && prior.mime!==row.mime ||
      row.pins && JSON.stringify(prior.uses)!==JSON.stringify(unique(row.pins).map(ref));
  });
  if (!items.length) return;
  const newRecords=await parallel(items,3,async row=>{
    const bytes=await readFile(row.file);
    if (row.hash && digest(bytes)!==row.hash) throw Error(`Asset changed since planning: ${row.path}`);
    const body=row.type==='asset'?{bytes}:{content:bytes.toString()};
    const record=await preparePart(fangorn,{...row,...body,uses:[],parent:undefined});
    if (row.pins?.length) record.payload.uses=unique(row.pins).map(ref);
    if (row.parent) record.payload.parent=ref(row.parent);
    const existing=state.get(row.id);
    if (existing) {
      const old=await fangorn.engine.decodeRecord(row.id,existing,previous);
      if (old?.payload?.src===record.payload.src && JSON.stringify(old.payload.uses)===JSON.stringify(record.payload.uses)) return {record,cid:old.cid};
    }
    return {record};
  });
  const changed=newRecords.filter(row=>!row.cid);
  const result=changed.length?await commitParts(fangorn,changed.map(row=>row.record)):null;
  for (const {record,cid} of newRecords) {
    const receipt={...record,publisher,repo:REPO,cid:cid??result.recordCids[record.id],
      src:record.payload.src,url:url(record.payload.src),...(cid?{}:{txHash:result.txHash})};
    const prior=receipts.findIndex(row=>row.id===receipt.id);
    if (prior<0) receipts.push(receipt);
    else receipts[prior]=receipt;
    byPublishedID.set(receipt.id,receipt);
  }
  await writeFile(receiptsPath,JSON.stringify(receipts,null,2)+'\n');
  console.log(JSON.stringify({published:newRecords.map(row=>row.record.id),txHash:result?.txHash}));
}
if (action==='parts') {
  for (const asset of pending) if (asset.size>5000000) throw Error(`Unresolved large asset ${asset.path}`);
  const uploads=pending.map(asset=>({...asset,type:'asset'}));
  for (let i=0;i<uploads.length;i+=16) await send(uploads.slice(i,i+16));
  const support=release.parts.filter(row=>row.id!==release.runtime);
  await send(support);
  const media=assets.map(resolveAsset);
  if (media.some(row=>!row)) throw Error('Some media files did not publish');
  await send(release.parts.filter(row=>row.id===release.runtime).map(row=>({...row,
    pins:[...media,...support.map(row=>byPublishedID.get(row.id)),...credits.filter(c=>c.type!=='game')]})));
} else {
  const runtime=byPublishedID.get(release.runtime);
  const media=assets.map(resolveAsset);
  if (!runtime || media.some(row=>!row)) throw Error('Publish the runtime and asset parts first');
  const template=await readFile(join(directory,'game-template.html'),'utf8');
  const path=join(directory,'greywater-outskirts-published.html');
  await writeFile(path,releaseHTML(template,{runtime:runtime.url,files:withAliases(Object.fromEntries(assets.map((asset,index)=>[asset.path,url(media[index].payload.src)])))}));
  const original=catalog.records.find(row=>row.id===release.game.id && row.type==='game' &&
    row.publisher.toLowerCase()!==publisher.toLowerCase() && row.payload?.parent?.id==='heartland-inn');
  await send([{...release.game,file:path,parent:original??recordsById.get('heartland-inn'),
    pins:[...release.parts.map(part=>byPublishedID.get(part.id)),...media.filter((row,index)=>assets[index].local),...credits.filter(c=>c.type!=='game')]}]);
  const files=Object.fromEntries(assets.map((asset,index)=>{
    const row=media[index];
    return [asset.path,{...ref(row),src:row.payload.src}];
  }));
  const records=receipts.map(({id,type,publisher,cid,src,url,txHash})=>({id,type,publisher,cid,src,url,txHash}));
  await writeFile(join(import.meta.dirname,'warehouse-release.lock.json'),JSON.stringify({network,records,media:withAliases(files)},null,2)+'\n');
}
