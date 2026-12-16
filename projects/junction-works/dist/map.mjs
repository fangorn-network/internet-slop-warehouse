import { WORLD, gates, nearest } from './roads.mjs';
import { hash, noise2 } from './vendor/worldgen.mjs';

const sprite = new Image();
sprite.src = new URL('./sedan.png', import.meta.url).href;
const { width, height } = WORLD;
const random = (...args) => hash(...args) / 4294967296;

function fill(ctx, x, z, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, z, w, h);
}
function ellipse(ctx, x, z, w, h, color) {
  ctx.beginPath();
  ctx.ellipse(x, z, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}
function polygon(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x, z], i) => i ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function line(ctx, points, size, color, dash = []) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].z);
  points.slice(1).forEach(p => ctx.lineTo(p.x, p.z));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size;
  ctx.strokeStyle = color;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}
function tree(ctx, x, z, radius, shade = '#4c7842') {
  ellipse(ctx, x + 4, z + 4, radius + 2, radius * .8, '#405d3460');
  ellipse(ctx, x, z, radius, radius * .9, shade);
  ellipse(ctx, x - radius * .26, z - radius * .35, radius * .67, radius * .56, '#e0e5a541');
  ellipse(ctx, x + radius * .22, z + radius * .2, radius * .48, radius * .43, '#2e633753');
}
function ground() {
  const bitmap = document.createElement('canvas');
  bitmap.width = width;
  bitmap.height = height;
  const ctx = bitmap.getContext('2d');
  const noise = document.createElement('canvas');
  noise.width = 80;
  noise.height = 68;
  const n = noise.getContext('2d');
  for (let z = 0; z < noise.height; z++) {
    for (let x = 0; x < noise.width; x++) {
      const value = noise2(x * .067, z * .067, 11) * .75 + noise2(x * .31, z * .31, 27) * .25;
      const tint = Math.round(value * 30);
      fill(n, x, z, 1, 1, `rgb(${107 + tint},${150 + tint},${67 + tint})`);
    }
  }
  ctx.drawImage(noise, 0, 0, width, height);
  const light = ctx.createLinearGradient(0, 0, width, height);
  light.addColorStop(0, '#f6ec933e');
  light.addColorStop(.52, '#e9f2ac00');
  light.addColorStop(1, '#34592a23');
  fill(ctx, 0, 0, width, height, light);
  for (let i = 0; i < 2400; i++) {
    const x = random(i, 1) * width;
    const z = random(i, 2) * height;
    fill(ctx, x, z, 1 + random(i, 3) * 2.4, 1 + random(i, 4), i % 3 ? '#416b3418' : '#eff5ae32');
  }
  for (let i = 0; i < 48; i++) {
    const x = random(i, 7) * width;
    const z = random(i, 8) * height;
    if (z > height * .26 && z < height * .74) continue;
    fill(ctx, x, z, 2, 1.5, '#e7d39e9c');
    fill(ctx, x + 3, z + 1, 1, 1, '#e7d39e88');
  }
  return bitmap;
}
function building(ctx, x, z, w, h, roof, wall, kind) {
  polygon(ctx, [[x - 1, z + 3], [x + w + 1, z + 2], [x + w + 10, z + h + 6], [x + 6, z + h + 8]], '#314e365f');
  fill(ctx, x, z + 2, w, h + 4, wall);
  fill(ctx, x + w - 3, z - 2, 5, h + 5, '#3e544675');
  fill(ctx, x, z - 3, w, h, roof);
  fill(ctx, x, z - 3, w, 1.7, '#ffefcf86');
  if (kind === 'home') {
    polygon(ctx, [[x, z + h - 3], [x + w * .49, z + h * .37 - 3], [x + w, z + h - 3]], '#684f4145');
    fill(ctx, x + w * .45, z + h - 1, 4, 5, '#3d5047');
    fill(ctx, x + 3, z + h - 1, 3, 2, '#d9e1c1');
  } else {
    fill(ctx, x + 4, z + 1, w - 8, h - 8, '#405b573e');
    fill(ctx, x + 7, z + 4, 5, 3, '#dce1c4');
    for (let i = 4; i < w - 2; i += 6) fill(ctx, x + i, z + h - .5, 3.2, 2.6, '#c0d9d0');
  }
}
function lot(ctx, plot) {
  const { x, z, kind, seed } = plot;
  const w = 15 + random(seed, 72) * 11;
  const h = 12 + random(seed, 19) * 7;
  const styles = [
    ['#dcb388','#a88b6d'],['#c28869','#957563'],['#d6c28c','#a59678'],['#859d96','#697c76']
  ];
  const colors = styles[Math.floor(random(seed, 10) * styles.length)];
  if (kind === 'park') {
    ellipse(ctx, x, z, 14, 12, '#68a156aa');
    tree(ctx, x - 3, z + 2, 8);
    tree(ctx, x + 8, z - 5, 6);
    return;
  }
  fill(ctx, x - w / 2 - 4, z - h / 2 - 4, w + 8, h + 9, '#ccc49a64');
  building(ctx, x - w / 2, z - h / 2, w, h, colors[0], colors[1], kind);
}
function landmark(ctx, id, point, labelScale, placed, markers) {
  const { x, z, name, color } = point;
  if (id !== 'west' && id !== 'east') {
    const isMarket = id === 'market';
    const top = point.tail.z < z ? z - 56 : z + 21;
    fill(ctx, x - 34, top - 6, 68, 36, '#d9c6a3aa');
    building(ctx, x - 25, top, 49, 23, isMarket ? '#cf8462' : '#7e9c97', '#927f68', 'shop');
    for (const side of [-1, 1]) tree(ctx, x + side * 35, top + 17, 7);
  }
  const radius = 11.5 * Math.min(1.55, labelScale);
  ellipse(ctx, x + 2, z + 3, radius + .5, radius + .5, '#2b4939aa');
  ellipse(ctx, x, z, radius, radius, color);
  ellipse(ctx, x, z, radius * .35, radius * .35, '#3d5244');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${14 * labelScale}px system-ui`;
  const length = ctx.measureText(name).width + 12 * labelScale;
  const center = Math.min(width - length / 2 - 5, Math.max(length / 2 + 5, x));
  const height = 21 * labelScale;
  const left = center - length / 2;
  const right = center + length / 2;
  let labelTop = z + radius + 5;
  const blocked = [...placed, ...markers.filter(marker => marker !== point).map(marker => ({
    left:marker.x - radius, right:marker.x + radius, top:marker.z - radius, bottom:marker.z + radius
  }))];
  for (let i=0;i<blocked.length;i++) {
    const hit = blocked.find(box => left < box.right + 4 && right > box.left - 4 &&
      labelTop < box.bottom + 4 && labelTop + height > box.top - 4);
    if (!hit) break;
    labelTop = hit.bottom + 5;
  }
  if (labelTop - z > radius + 9) line(ctx,[{x,z:z+radius},{x:center,z:labelTop}],1.5,'#274f3abf');
  placed.push({left,right,top:labelTop,bottom:labelTop+height});
  ctx.fillStyle = '#233c30';
  ctx.beginPath();
  ctx.roundRect(left, labelTop, length, height, 8);
  ctx.fill();
  ctx.fillStyle = '#fff2d4';
  ctx.fillText(name, center, labelTop + 10.5 * labelScale);
}
const groves = [[72,96,7],[140,151,4],[863,101,8],[814,148,4],[84,710,6],[178,760,5],[882,711,8],[818,750,5],[490,74,3],[532,751,3]];
const trees = groves.flatMap(([x, z, count], g) => Array.from({ length: count }, (_, n) => ({
  x: x + (random(g,n,14) - .5) * 97,
  z: z + (random(g,n,19) - .5) * 78,
  radius: 5 + random(g,n,33) * 8
})));

function districtTerrain(ctx, plots, roads, buildings) {
  // Joined water tiles share a shoreline instead of showing every WFC cell boundary.
  for (const plot of plots) {
    const { x,z,kind } = plot;
    if (kind === 'water-west' || kind === 'water-mid') {
      line(ctx,[plot,{x:x+64,z}],32,'#6b9f90');
    }
  }
  for (const plot of plots) {
    const { x,z,radius,kind,seed } = plot;
    if (kind === 'woodland') {
      if (nearest(plot, roads, 35) || buildings.some(building => Math.hypot(x-building.x,z-building.z)<33)) continue;
      ellipse(ctx,x+3,z,29,23,'#467d3530');
      for (let i=0;i<4;i++) {
        tree(ctx,x+(random(seed,i,9)-.5)*42,z+(random(seed,i,20)-.5)*37,6+random(seed,i,30)*8);
      }
      continue;
    }
    const water = kind.startsWith('water-');
    const rim = Array.from({length:12},(_,i)=>{
      const angle=i*Math.PI/6;
      const variation=.78+random(seed,i,38)*.21;
      return [x+Math.cos(angle)*radius*variation,z+Math.sin(angle)*radius*variation];
    });
    polygon(ctx,rim,water ? '#73a598' : '#739c7f');
    for (let i=0;i<5;i++) {
      const px=x+(random(seed,i,43)-.5)*29;
      const pz=z+(random(seed,i,54)-.5)*26;
      line(ctx,[{x:px,z:pz},{x:px+3+random(seed,i,66)*5,z:pz-1}],1.1,water ? '#adccc1a8' : '#c5cd8dad');
    }
    for (const edge of [-1,1]) {
      line(ctx,[{x:x+edge*13,z:z+10},{x:x+edge*16,z:z+3}],1.4,'#5b774c');
      line(ctx,[{x:x+edge*10,z:z+11},{x:x+edge*11,z:z+5}],1.1,'#74905d');
    }
  }
}

export function createMap(canvas) {
  const ctx = canvas.getContext('2d');
  const plain = ground();
  const terrain = document.createElement('canvas');
  terrain.width = width * 2;
  terrain.height = height * 2;
  const tile = terrain.getContext('2d');
  for (const flipX of [false, true]) for (const flipZ of [false, true]) {
    tile.setTransform(flipX ? -1 : 1, 0, 0, flipZ ? -1 : 1, flipX ? width * 2 : 0, flipZ ? height * 2 : 0);
    tile.drawImage(plain, 0, 0);
  }
  const backdrop = document.createElement('canvas');

  let transform = [1, 0, 0, 1, 0, 0];

  function prepare(city, network, camera) {
    const r = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * r));
    const h = Math.max(1, Math.round(canvas.clientHeight * r));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = backdrop.width = w;
      canvas.height = backdrop.height = h;
    }
    const base = backdrop.getContext('2d');
    const offset = camera.offset;
    const xScale = w / Math.max(1, canvas.clientWidth);
    const zScale = h / Math.max(1, canvas.clientHeight);
    const sx = camera.scale * xScale;
    const sz = camera.scale * zScale;
    transform = [sx, 0, 0, sz, offset.x * xScale, offset.z * zScale];
    base.setTransform(...transform);
    base.fillStyle = base.createPattern(terrain, 'repeat');
    base.fillRect(-offset.x / camera.scale - 1, -offset.z / camera.scale - 1, w / sx + 2, h / sz + 2);
    const streets = [...gates(city.stage,network.district), ...city.roads];
    if (network.district) districtTerrain(base,network.district.plots,streets,city.buildings);
    else for (const p of trees) {
      if (!nearest(p, streets, p.radius + 20) && !city.buildings.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 24)) tree(base, p.x, p.z, p.radius);
    }
    for (const plot of [...city.buildings].sort((a,b) => a.z - b.z)) lot(base, plot);
    for (const road of streets) line(base, road.points, road.wide ? 51 : 36, '#455b3b62');
    for (const road of streets) line(base, road.points, road.wide ? 48 : 33, '#d0c9a6');
    for (const road of streets) line(base, road.points, road.wide ? 42 : 27, '#454f48');
    for (const road of streets) line(base, road.points, 1.6, '#f3e3af9f', [10, 10]);
    if (city.stage === 3 && !network.relief) {
      const road = city.roads.find(r => r.id === network.bottleneck);
      if (road) line(base, road.points, 4, '#f6b275cf', [4, 14]);
    }
    const labelScale = Math.min(2.35, Math.max(.65, .76 / camera.scale));
    const labels = [];
    const markers = Object.values(network.locations);
    for (const [id,point] of Object.entries(network.locations)) landmark(base,id,point,labelScale,labels,markers);
  }

  function paint(cars, start, cursor, reduced) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(...transform);
    if (!reduced) for (const car of cars) {
      const p = car.position;
      ctx.save();
      ctx.translate(p.x, p.z);
      ctx.rotate(Math.atan2(p.dz, p.dx) + Math.PI / 2);
      const truck = car.route.type === 'freight';
      ctx.fillStyle = '#21352c91';
      ctx.beginPath();
      ctx.roundRect(-5.2, truck ? -13 : -9, 11.5, truck ? 29 : 20, 3);
      ctx.fill();
      ctx.fillStyle = car.route.color;
      ctx.beginPath();
      ctx.roundRect(-5.2, truck ? -13 : -9, 10.5, truck ? 27 : 18, 2);
      ctx.fill();
      if (truck) {
        fill(ctx, -3.4, 0, 6.8, 10, '#dbe2cd');
        fill(ctx, -3.4, -7, 6.8, 3, '#426270');
      } else if (sprite.complete && sprite.naturalWidth) {
        ctx.globalAlpha = .55;
        ctx.drawImage(sprite, -8, -8, 16, 16);
      } else {
        fill(ctx, -3, -4, 6, 3, '#35544f');
      }
      ctx.restore();
    }
    if (start && cursor) {
      line(ctx, [start, cursor], 27, '#304d3d9c');
      line(ctx, [start, cursor], 2, '#eef4c4', [7, 6]);
    }
    for (const point of [start, cursor]) {
      if (!point) continue;
      ellipse(ctx, point.x, point.z, 11, 11, point.linked ? '#ffdfa2' : '#e8f4ca');
      ellipse(ctx, point.x, point.z, 5, 5, '#304d3d');
    }
  }
  return { prepare, paint };
}
