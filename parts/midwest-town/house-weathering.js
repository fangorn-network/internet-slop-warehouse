// SPDX-License-Identifier: MIT
import * as THREE from 'three';

function seededRandom(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}

function surfaceTile(kind) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const ctx = tile.getContext('2d');
  const random = seededRandom(189 + kind.length * 17);
  ctx.fillStyle = '#b8b7aa';
  ctx.fillRect(0, 0, 512, 512);
  if (kind === 'lap' || kind === 'wideLap') {
    const course = kind === 'wideLap' ? 64 : 43;
    for (let y = 0; y < 512; y += course) {
      const r = 173 + Math.round(random() * 27);
      const gradient = ctx.createLinearGradient(0, y, 0, y + course);
      for (const [stop, delta] of [[0,-34],[0.10,1],[0.76,9],[0.91,15],[0.97,-22],[1,-37]]) {
        const v = r + delta;
        gradient.addColorStop(stop, `rgb(${v},${v},${v-5})`);
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(0, y, 512, course);
      for (let k = 0; k < 130; k++) {
        ctx.fillStyle = k % 4 ? '#544d3125' : '#332f3060';
        ctx.fillRect(random() * 512, y + random() * course * 0.86, 1 + random() * 20, 0.6 + random() * 1.2);
      }
    }
  } else if (kind === 'block' || kind === 'brick' || kind === 'shingle') {
    const brick = kind === 'brick', roof = kind === 'shingle';
    const height = brick ? 32 : roof ? 48 : 96;
    const width = brick ? 94 : roof ? 126 : 192;
    ctx.fillStyle = roof ? '#464642' : '#8e8980';
    ctx.fillRect(0, 0, 512, 512);
    for (let j = 0; j * height < 512; j++) for (let i = -1; i * width <= 512; i++) {
      const x = i * width + (j % 2) * width * 0.48;
      const y = j * height;
      const v = (roof ? 133 : 161) + Math.round(random() * 21);
      ctx.fillStyle = `rgb(${v},${v-(brick?14:3)},${v-(brick?20:7)})`;
      ctx.fillRect(x + 2, y + 2, width - 4, height - 5);
      ctx.fillStyle = '#ddd8b74a';
      ctx.fillRect(x + 3, y + 2, width - 6, 2);
      if (roof) {
        ctx.fillStyle = '#34352c45';
        ctx.fillRect(x + 2, y + height - 11, width - 4, 7);
      }
    }
  } else if (kind === 'board' || kind === 'paint') {
    for (let i = 0; i < 2800; i++) {
      ctx.strokeStyle = i % 3 ? '#55452936' : '#e1d6b453';
      const x = random()*512, y = random()*512;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x + random()*85,y + random()*3,x + random()*210,y + (random()-0.5)*6);
      ctx.stroke();
    }
  }
  const image = ctx.getImageData(0,0,512,512);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = (random() - 0.5) * (kind === 'shingle' ? 57 : 25);
    for (let channel=0; channel<3; channel++) image.data[i+channel] += value;
  }
  ctx.putImageData(image,0,0);
  const map = new THREE.CanvasTexture(tile);
  map.colorSpace = THREE.SRGBColorSpace;
  const relief = new THREE.CanvasTexture(tile);
  for (const texture of [map, relief]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
  }
  return { map, relief };
}

function runoffTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const random = seededRandom(4315);
  for (let j = 0; j < 170; j++) {
    const x = (j%3===0 ? 12 : j%3===1 ? 84 : 44) + random() * 24;
    const y = 1 + random() * 13;
    const length = 15 + Math.pow(random(), 1.3) * 171;
    const gradient = ctx.createLinearGradient(0,y,0,y+length);
    gradient.addColorStop(0, 'rgba(52,45,32,0.075)');
    gradient.addColorStop(0.24, 'rgba(50,44,29,0.12)');
    gradient.addColorStop(1, 'rgba(38,36,25,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x,y,2 + random() * 9,length);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function contactShadow(wrap = material => material) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(64,64);
  for(let z=0;z<64;z++) for(let x=0;x<64;x++) {
    const u=Math.abs(x-31.5)/31.5, v=Math.abs(z-31.5)/31.5;
    const offset=(z*64+x)*4;
    pixels.data[offset]=36;
    pixels.data[offset+1]=32;
    pixels.data[offset+2]=26;
    pixels.data[offset+3]=138*(1-THREE.MathUtils.smoothstep(Math.max(u,v),0.74,0.99));
  }
  ctx.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return wrap(new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2}));
}

export function houseFinishes(wrap = material => material, scans = {}) {
  const tiles = Object.fromEntries(['lap','wideLap','brick','block','shingle','board','paint'].filter(kind=>!scans[kind]).map(kind => [kind,surfaceTile(kind)]));
  function make(color, kind, roughness = 0.83, options = {}) {
    const texture = tiles[kind], scan=scans[kind];
    const pbr = scan?.maps ?? (texture ? { map:texture.map, ...(kind==='shingle'?{}:{roughnessMap:texture.relief}), bumpMap:texture.relief, bumpScale: kind==='lap' ? 0.033 : 0.016 } : {});
    const material = new THREE.MeshStandardMaterial({ color, roughness, ...pbr, ...options });
    if (scan) {
      material.userData.tileSize=scan.tileSize;
      material.userData.facadeScan=true;
    }
    return wrap(material, `
      vec3 pWeather = vMistWorld;
      float weatherGrain = sin(pWeather.x*2.8+pWeather.z*5.6+pWeather.y*0.7) *
        sin(pWeather.z*3.2-pWeather.x*1.5+pWeather.y*2.9);
      float age = 0.91 + 0.10*weatherGrain + 0.08*sin(pWeather.y*1.7-pWeather.x*0.45+pWeather.z*0.61);
      diffuseColor.rgb *= age;
    `);
  }
  return {
    siding: [
      make(0xe5dfd0,'lap'), make(0xb2a48e,'wideLap'), make(0xa0aaa1,'lap'),
      make(0xbba183,'brick'), make(0x9c9891,'wideLap'), make(0xc4c2a8,'lap'),
    ],
    block: make(0xa29a87,'block'), brick: make(0x9e6752,'brick'),
    roof: [make(scans.shingle?0xb6aea3:0x6a6358,'shingle',0.92,{envMapIntensity:0.75}), make(scans.shingle?0x9ea7a5:0x656765,'shingle',0.92,{envMapIntensity:0.75}), make(scans.shingle?0xb0a398:0x766958,'shingle',0.92,{envMapIntensity:0.75})],
    trim: make(0xd5cbb3,'paint'), darkTrim: make(0x77736a,'paint'),
    plaster: make(0xaaa698,'stucco',.96),
    gutter: make(0x8b8374,'paint',0.62,{metalness:0.32}), rust: make(0x704832,'paint'),
    plywood: make(0xb09468,'board'), felt: make(0x464239,'board'), dark: make(0x252621,'paint'),
    glass: make(0x343d3d,null,0.27,{metalness:0.22}), shard: make(0x6e7971,null,0.19,{metalness:0.2}),
    clearGlass: make(0x737d77,null,.31,{transparent:true,opacity:.38,depthWrite:false}),
    stone: make(0xa7a08f,'block'),
    runoff: wrap(new THREE.MeshBasicMaterial({ map:runoffTexture(), transparent:true, depthWrite:false,
      polygonOffset:true, polygonOffsetFactor:-1, side:THREE.DoubleSide })),
  };
}

export function attach(_object, {wrap} = {}) {
  const finishes = houseFinishes(wrap);
  const contact = contactShadow(wrap);
  const materials = [contact, ...Object.values(finishes).flat()];
  return {
    finishes, contact, update() {},
    dispose() {
      const textures = new Set(materials.flatMap(mat => [mat.map, mat.bumpMap, mat.roughnessMap]).filter(Boolean));
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
