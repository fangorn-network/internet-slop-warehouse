import { collapse, hash, rng } from '../../parts/worldgen.js';

export const homeLotId = '0-1';
export const isHome = kind => ['cedar','cottage','duplex'].includes(kind);

export const banks = [29, 53];
export const bounds = { minX: -84, maxX: 95, minZ: -55, maxZ: 55 };

const sockets = {
  cedar: ['l', 'h', 'l', 'h'],
  cottage: ['l', 'h', 'l', 'h'],
  duplex: ['l', 'm', 'l', 'h'],
  clinic: ['l', 'm', 'l', 'h'],
  hardware: ['l', 'm', 'l', 'm'],
  tavern: ['l', 'm', 'l', 'm'],
  pharmacy: ['l', 'm', 'l', 'm'],
  market: ['l', 'm', 'l', 'm'],
  diner: ['l', 'm', 'l', 'm'],
  post: ['l', 'm', 'l', 'm'],
  garage: ['l', 'w', 'l', 'w'],
  mill: ['l', 'w', 'l', 'w'],
  utility: ['l', 'w', 'l', 'w'],
};

const names = {
  cedar: ['Cedar House', 'Andersen House', 'Berg House'],
  cottage: ['Birch Cottage', 'Juniper Cottage', 'Carpenter House'],
  duplex: ['Grand Avenue House','Wagner House','Knoll House'],
  clinic: ['County Clinic'],
  market: ['Greywater Grocery'],
  hardware: ['Krause Hardware'],
  tavern: ['Tamarack Tap'],
  pharmacy: ['Riverview Pharmacy'],
  diner: ['River Lunch'],
  post: ['Greywater Post Office'],
  garage: ['North Bank Motor Service', 'Mill Fleet Garage'],
  mill: ['Greywater Paper Dispatch', 'Greywater Paper Stockroom'],
  utility: ['Municipal Water Works', 'Greywater Electric'],
};

export const strokes = [
  { id: 'grand', cls: 'collector', x: -90, y: 0, heading: 0, length: 191 },
  { id: 'birch', cls: 'residential', x: -48, y: -54, heading: Math.PI / 2, length: 108 },
  { id: 'mill', cls: 'residential', x: 76, y: -53, heading: Math.PI / 2, length: 106 },
  { id: 'alder', cls: 'residential', x: -88, y: -34, heading: 0, length: 110 },
];

const rows = [
  { x: [-76, -62, -34, -19, -4, 12], front: 9, side: 1, west: 'h', east: 'm',
    kinds: ['cedar','cottage','duplex','clinic','market','diner','post','hardware','tavern'], fixed: [[0,'cedar'],[1,'cottage'],[2,'duplex'],[3,'hardware'],[4,'diner'],[5,'tavern']] },
  { x: [-76, -62, -34, -19, -4, 12], front: -9, side: -1, west: 'h', east: 'm',
    kinds: ['cedar','cottage','duplex','clinic','market','diner','post','pharmacy'], fixed: [[1,'cedar'],[3,'pharmacy'],[4,'market'],[5,'post']] },
  { x: [-78, -64, -34, -20, -6, 8], front: 42, side: 1, west: 'h', east: 'h',
    kinds: ['cedar','cottage'], fixed: [] },
  { x: [62, 90], front: 9, side: 1, west: 'w', east: 'w',
    kinds: ['garage','mill','utility'], fixed: [[0,'mill']] },
  { x: [62, 90], front: -9, side: -1, west: 'w', east: 'w',
    kinds: ['garage','mill','utility'], fixed: [[1,'garage']] },
];

export const footprint = {
  cedar: [9.6, 8], cottage: [9.6, 8.2], duplex: [11.5, 9.4], clinic: [12.5, 11],
  hardware: [12.4, 11.6], tavern: [11.3, 10.4], pharmacy: [12.2, 10.8],
  market: [13.1, 11.5], diner: [12.7, 10.4], post: [12.3, 10.1], garage: [12, 11.2],
  mill: [13, 12.3], utility: [10.4, 10.5],
};

export const streetNames = { grand: 'GRAND AVE', birch: 'BIRCH ST', mill: 'MILL RD', alder: 'ALDER ST' };

export const parking = [
  { x: -25.2, z: -4.05, style: 'sedan' },
  { x: -10.6, z: 4.05, style: 'station-wagon' },
  { x: 10.7, z: -4.05, style: 'hatchback' },
  { x: 61.3, z: 4.05, style: 'pickup-truck' },
];

export function townPlan(seed) {
  const counts = {};
  return rows.flatMap((row, block) => {
    const tiles = row.kinds.map(id => ({ id, sockets: sockets[id], weight: id === 'cedar' ? .62 : 1 }));
    const pick = collapse({
      width: row.x.length, height: 1, tiles, seed: hash(seed, block),
      edge: ['l', row.east, 'l', row.west],
      fixed: row.fixed.map(([x, id]) => ({ x, y: 0, id })),
    }).cells;
    return row.x.map((x, i) => {
      const kind = pick[i];
      if (!kind) throw new Error('No building at lot ' + i);
      const count = counts[kind] = (counts[kind] ?? 0) + 1;
      const id = `${block}-${i}`;
      const modelHome = id === homeLotId;
      const residential = isHome(kind);
      const architecture = {cedar:'ranch',cottage:'cottage',duplex:'colonial'}[kind];
      const name = modelHome ? 'Birch House' : names[kind][(count - 1) % names[kind].length];
      const [width, depth] = residential ? [11.8, 11.2] : footprint[kind];
      const visualSeed = hash(seed, block, i);
      const random = rng(visualSeed);
      return {
        id, modelHome, residential, architecture, name, address: `${101 + 2*i + (row.side < 0 ? 1 : 0)} ${block === 2 ? 'Alder' : block > 2 ? 'Mill' : 'Grand'}`,
        kind, width, depth, x, z: row.front + row.side * depth / 2, side: row.side, seed: visualSeed, tint: random(),
      };
    });
  });
}
