import { attach as streetNavigation } from './vendor/street-navigation.mjs';
import { collapse, hash } from './vendor/worldgen.mjs';
import { newMarket } from './market.mjs';

export const WORLD = { width: 960, height: 820 };
export const BOUNDS = { left: -1400, right: 2360, top: -1400, bottom: 2220 };
export const LOCATIONS = {
  west: { x: 48, z: 410, name: 'West', color: '#ffe1a1', tail: { x: -12, z: 410 } },
  east: { x: 912, z: 410, name: 'East', color: '#ffe1a1', tail: { x: 972, z: 410 } },
  market: { x: 665, z: 187, name: 'Market', color: '#ffcf9b', tail: { x: 665, z: 159 } },
  freight: { x: 292, z: 655, name: 'Freight', color: '#a6e3d6', tail: { x: 292, z: 681 } }
};
export const STAGES = [
  { name: 'Open field', task: 'Connect West and East', hint: 'Tap West, then East. Or drag between them.' },
  { name: 'First homes', task: 'Let the town take root', hint: 'Homes grow alongside roads in use.' },
  { name: 'Market day', task: 'Bring shoppers to the market', hint: 'Snap a new road from the main street to Market.' },
  { name: 'Rush hour', task: 'Make room for the rush', hint: 'Widen the highlighted road or draw a separate bypass.' },
  { name: 'Freight service', task: 'Connect the freight yard', hint: 'Link Freight to town so trucks can restock Market.' },
  { name: 'Growing town', task: 'Keep the whole town moving', hint: 'Grow the town while serving both Market and Freight.' },
  { name: 'Open city', task: 'Keep building your city', hint: 'Traffic keeps running. Extend, connect, or rebuild your streets.' }
];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
export const roadLength = road => road.points.slice(1).reduce((sum, end, i) => sum + dist(road.points[i], end), 0);
export const buildCost = roads => roads.reduce((sum, road) => sum + roadLength(road) * (road.wide ? 1.45 : 1), 0);

export const activeLocations = stage => ['west', 'east', ...(stage >= 2 ? ['market'] : []), ...(stage >= 4 ? ['freight'] : [])];
export const locationsFor = (stage, district) => district?.locations ??
  Object.fromEntries(activeLocations(stage).map(id => [id, LOCATIONS[id]]));
export const gates = (stage, district) => Object.entries(locationsFor(stage, district)).map(([id, site]) => ({
  id: 'gate-' + id, wide: true, points: [site.tail, site]
}));

export function projection(point, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return lerp(a, b, t);
}
export function nearest(point, roads, max = Infinity) {
  let match = null;
  let min = max;
  for (const road of roads) {
    for (let i = 1; i < road.points.length; i++) {
      const projected = projection(point, road.points[i - 1], road.points[i]);
      const gap = dist(point, projected);
      if (gap < min) {
        min = gap;
        match = { road, index: i, point: projected };
      }
    }
  }
  return match;
}
export function snap(point, roads, stage, radius = 27, district) {
  const anchor = Object.values(locationsFor(stage, district))
    .filter(gate => dist(gate, point) < radius + 7)
    .sort((a, b) => dist(a, point) - dist(b, point))[0];
  if (anchor) return { x: anchor.x, z: anchor.z, linked: true };
  const street = nearest(point, roads, radius);
  if (street) return { ...street.point, linked: true };
  return {
    x: Math.max(BOUNDS.left, Math.min(BOUNDS.right, Math.round(point.x / 16) * 16)),
    z: Math.max(BOUNDS.top, Math.min(BOUNDS.bottom, Math.round(point.z / 16) * 16)),
    linked: false
  };
}

export function pathOf(points, roads) {
  const segments = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const size = dist(a, b);
    if (size < .01) continue;
    const road = nearest(lerp(a, b, .5), roads)?.road;
    segments.push({ a, b, size, start: length, road, dx: (b.x - a.x) / size, dz: (b.z - a.z) / size });
    length += size;
  }
  return length > 0 ? { segments, length } : null;
}
export function pose(path, distance, lane = 0) {
  const segment = path.segments.find(part => distance < part.start + part.size) || path.segments.at(-1);
  const { a, b, size, start, dx, dz, road } = segment;
  const t = Math.max(0, Math.min(1, (distance - start) / size));
  const point = lerp(a, b, t);
  const offset = road?.wide ? 6 + (segment.flowLane ?? lane) * 10 : 7;
  return { x: point.x - dz * offset, z: point.z + dx * offset, dx, dz, wide: road?.wide, lane, road: road?.id };
}
export function network(roads, stage, { graph = false, district } = {}) {
  const locations = locationsFor(stage, district);
  const allRoads = [...roads, ...gates(stage, district)];
  const nav = streetNavigation({ roads: allRoads });
  const between = (from, to) => pathOf(nav.route(locations[from], locations[to]), allRoads);
  const routes = [
    { id: 'west-east', path: between('west', 'east'), type: 'through', color: '#f2b66b' },
    { id: 'east-west', path: between('east', 'west'), type: 'through', color: '#a9e3d3' }
  ];
  if (district) {
    for (const site of district.stops) {
      routes.push({ id: site.id + '-market', path: between(site.id, 'market'), type: site.id === 'freight' ? 'freight' : 'market', color: site.color });
    }
  } else if (stage >= 2) {
    routes.push({ id: 'west-market', path: between('west', 'market'), type: 'market', color: '#f9d8a0' });
    routes.push({ id: 'east-market', path: between('east', 'market'), type: 'market', color: '#ffe2ac' });
  }
  if (!district && stage >= 4) {
    routes.push({ id: 'freight-east', path: between('freight', 'east'), type: 'freight', color: '#d5e5fb' });
    routes.push({ id: 'freight-market', path: between('freight', 'market'), type: 'freight', color: '#b8cfef' });
  }
  const snapshot = graph ? nav.graph() : null;
  nav.dispose();
  if (snapshot) {
    for (const edge of snapshot.edges) {
      const midpoint = lerp(snapshot.nodes[edge.a], snapshot.nodes[edge.b], .5);
      edge.lanes = nearest(midpoint, allRoads)?.road.wide ? 2 : 1;
    }
  }

  const through = routes[0].path;
  const lengths = new Map();
  let wideLength = 0;
  for (const segment of through?.segments || []) {
    const road = segment.road;
    if (!road || typeof road.id !== 'number') continue;
    lengths.set(road.id, (lengths.get(road.id) || 0) + segment.size);
    if (road.wide) wideLength += segment.size;
  }
  const total = [...lengths.values()].reduce((sum, length) => sum + length, 0);
  const bottleneck = [...lengths.entries()].filter(([id]) => !roads.find(road => road.id === id)?.wide)
    .sort((a, b) => b[1] - a[1])[0]?.[0];
  let bypass = false;
  if (stage >= 3 && through && bottleneck !== undefined) {
    const others = allRoads.filter(road => road.id !== bottleneck);
    const alternative = streetNavigation({ roads: others });
    const alternatePath = pathOf(alternative.route(locations.west, locations.east), others);
    if (alternatePath && alternatePath.length < through.length * 1.8) {
      routes[0].alternate = alternatePath;
      routes[1].alternate = pathOf(alternative.route(locations.east, locations.west), others);
      bypass = true;
    }
    alternative.dispose();
  }
  return { routes, locations, district, graph: snapshot, connected: Boolean(through), bottleneck, relief: bypass || (total > 0 && wideLength / total >= .45) };
}

export const buildingCount = city => city.buildings.filter(plot => plot.kind !== 'park').length;

export function challenge(stage, city, map) {
  const { trips } = city;
  const connected = type => map.routes.some(route => route.type === type && route.path);
  switch (stage) {
    case 0: return { label: map.connected ? 'Connected' : 'Waiting for a road', complete: map.connected };
    case 1: return { label: `${Math.min(city.buildings.length, 4)}/4 homes · ${Math.min(trips.through, 6)}/6 trips`, complete: city.buildings.length >= 4 && trips.through >= 6 };
    case 2: return { label: `${Math.min(trips.market, 5)}/5 shoppers arrived`, complete: trips.market >= 5 && connected('market') };
    case 3: return { label: map.relief ? `${Math.min(trips.rush, 12)}/12 rush-hour trips` : 'Add capacity to the main road', complete: map.relief && trips.rush >= 12 };
    case 4: return { label: `${Math.min(trips.freight, 8)}/8 deliveries`, complete: trips.freight >= 8 && connected('freight') };
    case 5: {
      const buildings = buildingCount(city);
      return { label: `${Math.min(buildings, 18)}/18 buildings · ${Math.min(trips.growth, 30)}/30 trips`, complete: buildings >= 18 && trips.growth >= 30 && connected('market') && connected('freight') };
    }
    default: return { label: `${trips.total} trips completed`, complete: false };
  }
}

const tiles = [
  { id: 'home', weight: 7, sockets: ['g','g','g','g'] },
  { id: 'shop', weight: 3, sockets: ['g','g','g','g'] },
  { id: 'west', weight: 2, sockets: ['g','b','g','g'] },
  { id: 'east', weight: 3, sockets: ['g','g','g','b'] },
  { id: 'park', weight: 2, sockets: ['g','g','g','g'] }
];
const neighborhoods = collapse({ width: 16, height: 14, seed: 1129, tiles, edge: 'g' }).cells;
const random = (...args) => hash(...args) / 4294967296;
export const newCity = () => ({
  roads: [], buildings: [], stage: 0, nextRoad: 1, lotSeed: 0, speed: .5, market: newMarket(),
  trips: { through: 0, market: 0, freight: 0, rush: 0, growth: 0, total: 0 }
});
export function grow(city, map) {
  if (!map.connected || city.buildings.length >= Math.min(55, 7 + city.stage * 8)) return false;
  const paths = map.routes.filter(route => route.path).map(route => route.path);
  for (let attempt = 0; attempt < 28; attempt++) {
    const seed = ++city.lotSeed;
    const path = paths[Math.floor(random(seed, 24) * paths.length)];
    const location = pose(path, path.length * (.1 + random(seed, 11) * .8));
    const side = random(seed, 52) < .5 ? -1 : 1;
    const distance = 35 + random(seed, 88) * (12 + city.stage * 3);
    const point = { x: location.x - location.dz * distance * side, z: location.z + location.dx * distance * side };
    if (point.x < BOUNDS.left + 32 || point.x > BOUNDS.right - 32 || point.z < BOUNDS.top + 32 || point.z > BOUNDS.bottom - 32) continue;
    if (nearest(point, city.roads, 28) || city.buildings.some(other => dist(point, other) < 37)) continue;
    if (Object.values(map.locations).some(gate => dist(point, gate) < 51)) continue;
    if (map.district?.reserves.some(reserve => dist(point, reserve) < reserve.radius + 15)) continue;
    const column = (Math.floor(point.x / WORLD.width * 16) % 16 + 16) % 16;
    const row = (Math.floor(point.z / WORLD.height * 14) % 14 + 14) % 14;
    const index = row * 16 + column;
    const kind = city.stage === 1 ? 'home' : neighborhoods[index];
    city.buildings.push({ ...point, kind, seed });
    return true;
  }
  return false;
}
