import { collapse, hash, rng } from './vendor/worldgen.mjs';
import { buildCost, dist, network, projection } from './roads.mjs';

const terrainTiles = [
  { id: 'meadow', weight: 8, sockets: ['g','g','g','g'] },
  { id: 'woodland', weight: 4, sockets: ['g','g','g','g'] },
  { id: 'fen', weight: 1.7, sockets: ['g','g','g','g'] },
  { id: 'water-west', weight: 1.25, sockets: ['g','w','g','g'] },
  { id: 'water-east', weight: 2, sockets: ['g','g','g','w'] },
  { id: 'water-mid', weight: 1.5, sockets: ['g','w','g','w'] }
];
const districts = ['Alder Basin','Willow Flats','Reed Meadow','Pine Fen','Moss Valley','Cedar Reach','Birch Marsh','Heron Plain'];
const names = ['Freight', 'Clinic', 'Orchard', 'Station', 'Mill', 'School', 'Foundry', 'Harbor'];
const colors = ['#a6e3d6','#f2c5dd','#f5db9c','#bcd6ef','#e9b59b','#d5c7f4','#ffe4ad','#9fe3d9'];
const tileSize = 64;
const radius = 22;
const reach = (point, a, b) => dist(point, projection(point, a, b));
const clearance = wide => wide ? 24 : 17;
const pick = (list, random) => list[Math.floor(random() * list.length)];

export function blockedByTerrain(district, road) {
  if (!district) return false;
  return district.reserves.some(reserve => road.points.slice(1).some((end, i) =>
    reach(reserve, road.points[i], end) < reserve.radius + clearance(road.wide)));
}

function terrain(seed, witness, locations) {
  const width = 17;
  const height = 19;
  const fields = Array.from({ length: width * height }, (_, id) => ({
    x: -64 + (id % width + .5) * tileSize, z: -192 + (Math.floor(id / width) + .5) * tileSize
  }));
  const segments = witness.flatMap(road => road.points.slice(1).map((end, i) => [road.points[i], end]));
  const fixed = fields.flatMap((point, id) =>
    segments.some(([a,b]) => reach(point,a,b) < radius + clearance(true) + 5) ||
    Object.values(locations).some(site => dist(site, point) < 54) ?
      [{ x:id % width, y:Math.floor(id / width), id:'meadow' }] : []);
  const terrainType = seed % 3;
  const tiles = terrainTiles.map(tile => ({
    ...tile,
    weight: tile.weight * (tile.id === 'woodland' && terrainType === 0 ? 1.7 :
      tile.id.startsWith('water-') && terrainType === 1 ? 1.65 :
        tile.id === 'fen' && terrainType === 2 ? 1.6 : 1)
  }));
  const result = collapse({ width, height, seed, tiles, edge: 'g', fixed });
  const plots = fields.flatMap((point, id) => result.cells[id] === 'meadow' ? [] : [{
    ...point, kind: result.cells[id], radius, seed: hash(seed,id)
  }]);
  return { plots, reserves: plots.filter(plot => plot.kind === 'fen' || plot.kind.startsWith('water-')) };
}

const site = (name, x, z, color, dx = 0, dz = -23) => ({ name, x, z, color, tail: { x:x + dx, z:z + dz } });

export function generateDistrict(round) {
  const seed = hash(104393, round);
  const random = rng(seed);
  const west = site('West', 48, 416, '#ffe1a1', -60, 0);
  const east = site('East', 912, 416, '#ffe1a1', 60, 0);
  const market = site('Market', pick([432,480,528], random), 416, '#ffcf9b', 0, 23);
  const locations = { west, east, market };
  const targetFlow = Math.min(5, 3 + Math.floor((round - 1) / 3));
  const upper = pick([224,240,256,272,288], random);
  const lower = pick([544,560,576,592,608], random);
  // Both spines touch the edge terminals. A middle connector gives each service stop a short path.
  const witness = [];
  const add = (wide, ...points) => witness.push({ id:witness.length + 1, wide, points });
  add(true, west, east);
  add(targetFlow >= 4, west, {x:144,z:upper}, {x:816,z:upper}, east);
  add(false, market, {x:market.x,z:upper});
  if (targetFlow >= 5) {
    add(false, west, {x:144,z:lower}, {x:816,z:lower}, east);
    add(false, market, {x:market.x,z:lower});
  }

  const slots = [];
  for (const x of [160,256,352,608,704,800]) for (const north of [false,true]) slots.push({x,north});
  const stopCount = Math.min(names.length, 3 + Math.floor((round - 1) / 2));
  const backupCount = Math.min(3, 1 + Math.floor((round - 1) / 4));
  const stops = [];
  for (let index = 0; index < stopCount; index++) {
    const { x,north } = slots.splice(Math.floor(random() * slots.length),1)[0];
    const z = north ? pick([80,96,112,128], random) : pick([688,704,720,736], random);
    const id = index === 0 ? 'freight' : `stop-${index}`;
    const entry = { ...site(names[index],x,z,colors[index],0,north ? -24 : 24), id, backup:index < backupCount };
    const spine = north ? upper : targetFlow >= 5 ? lower : 416;
    add(false, entry, {x,z:spine});
    if (entry.backup) {
      const partnerX = x < market.x ? x + 80 : x - 80;
      add(false, entry, {x:partnerX,z:spine});
    }
    locations[id] = entry;
    stops.push(entry);
  }

  const district = {
    round, name:pick(districts, random), locations, stops, targetFlow,
    budget:Math.ceil(buildCost(witness) * (1 + Math.max(.055,.16 - round * .008)) / 20) * 20,
    ...terrain(seed,witness,locations)
  };
  const routing = network(witness, 6, { district });
  const slack = Math.max(.07,.24 - round * .014);
  for (const stop of stops) {
    stop.limit = Math.ceil(routing.routes.find(route => route.id === `${stop.id}-market`).path.length * (1 + slack) / 10) * 10;
  }
  return { district, witness };
}
