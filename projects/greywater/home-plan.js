// Birch House, 103 Grand Avenue. Metres, Y up, the street is negative Z.
export const envelope = { floor: .28, ceiling: 2.94, front: -5.6, back: 5.6 };
export const rooms = [
  { name:'Living room', bounds:[-5.7,-5.42,1.06,-.55], finish:'oak', purpose:'Seating around a rug, clear passage from the entry.' },
  { name:'Dining room', bounds:[-5.7,-.55,-1.31,1.62], finish:'oak', purpose:'Table and chairs on the route from the living room to the kitchen.' },
  { name:'Kitchen', bounds:[-5.7,1.62,-1.31,5.42], finish:'vinyl', purpose:'Prepare and wash along the window wall, cook at the west wall, store food near the hall.' },
  { name:'Hall', bounds:[-1.31,-.55,1.06,5.42], finish:'oak', purpose:'Unfurnished route to private and service rooms.' },
  { name:'Bedroom', bounds:[1.06,-5.42,5.7,-.45], finish:'carpet', purpose:'Headboard against exterior wall, standing room on both sides.' },
  { name:'Bathroom', bounds:[1.06,-.45,5.7,2.45], finish:'tile', purpose:'Vanity and toilet on the plumbing wall, tub at the outside edge.' },
  { name:'Utility room', bounds:[1.06,2.45,5.7,5.42], finish:'vinyl', purpose:'Household storage, with shelves and cabinet opening onto the center aisle.' },
];

// Each imported fixture reserves a floor footprint. For wall-side pieces the yaw is
// chosen for the authored asset's front, and the room and role describe its placement.
export const furniture = {
  rug: { model:'rug', room:'Living room', role:'Anchor seating', at:[-3.15,-2.50], fit:[3.30,2.39], y:.287, collision:false },
  sofa: { model:'sofa', room:'Living room', role:'Face the seating group from the west wall', at:[-4.99,-2.47], fit:[.98,2.45], yaw:Math.PI/2 },
  armchair: { model:'armchair', room:'Living room', role:'Separate seat off the entry route', at:[-2.45,-4.27], fit:[.86,.91] },
  coffee: { model:'coffeeTable', room:'Living room', role:'Support the paperback and leave a walkable aisle', at:[-3.56,-2.36], fit:[1.02,.63] },
  side: { model:'sideTable', room:'Living room', role:'Support a lamp within reach of the outlet', at:[-4.77,-4.18], fit:[.67,.51] },
  entry: { model:'cabinet', room:'Living room', role:'Entry storage clear of the door swing', at:[-1.25,-4.93], fit:[1.27,.58] },
  bed: { model:'bed', room:'Bedroom', role:'Pillows at the exterior wall, open foot aisle', at:[3.65,-4.24], fit:[1.72,2.32] },
  westStand: { model:'sideTable', room:'Bedroom', role:'West bedside lamp support', at:[2.36,-4.94], fit:[.55,.56] },
  eastStand: { model:'sideTable', room:'Bedroom', role:'East bedside lamp support', at:[4.89,-4.94], fit:[.55,.56] },
  dresser: { model:'cabinet', room:'Bedroom', role:'Drawers open toward the foot aisle', at:[4.79,-1.02], fit:[1.34,.57], yaw:Math.PI },
  vanity: { model:'vanity', room:'Bathroom', role:'Sink and mirror face the room from the plumbing wall', at:[2.54,2.111], fit:[1.07,.55], yaw:Math.PI },
  toilet: { model:'toilet', room:'Bathroom', role:'Clear approach from the front', at:[4.02,1.88], fit:[.56,.81], yaw:Math.PI },
  tub: { model:'tub', room:'Bathroom', role:'Bath along the exterior wall', at:[4.99,.54], fit:[.88,1.71], yaw:Math.PI/2 },
  cupStand: { model:'sideTable', room:'Bathroom', role:'Support the rinse cup beside the vanity', at:[1.86,1.78], fit:[.37,.42] },
  utilityCabinet: { model:'cabinet', room:'Utility room', role:'Household storage opens toward aisle', at:[2.68,4.94], fit:[1.24,.57], yaw:Math.PI },
};

export const kitchen = {
  backRun: { z:5.05, bases:[-5.28,-4.61,-3.27,-2.60], sink:[-3.94,5.05], fridge:[-1.95,4.94] },
  westRun: { x:-5.28, pantryZ:2.02, rangeZ:3.19, landingZ:4.02 },
  counterHeight:.908,
  minimumAisle:.92,
};

export const circuits = {
  'Living room': { light:[-3.34,2.64,-2.73], switch:[.81,1.48,-5.455], face:[0,1] },
  Kitchen: { light:[-3.26,2.62,3.02], switch:[-1.386,1.48,3.74], face:[-1,0] },
  Bedroom: { light:[3.64,2.64,-2.98], switch:[1.144,1.48,-2.27], face:[1,0] },
  Bathroom: { light:[2.91,2.66,1.18], switch:[1.144,1.48,1.51], face:[1,0] },
  'Utility room': { light:[3.08,2.67,4.03], switch:[1.144,1.48,4.38], face:[1,0] },
  Hall: { light:[.16,2.65,1.36], switch:[.981,1.48,2.22], face:[-1,0] },
};

// Equipment uses a named surface. Cords descend behind that support, then run to the outlet along the wall.
export const lamps = [
  { room:'Living room', support:'side', at:[-4.74,-4.17], fit:[.33,.31], outlet:[-5.75,-4.09], wall:'west' },
  { room:'Bedroom', support:'westStand', at:[2.36,-4.96], fit:[.31,.27], outlet:[2.36,-5.45], wall:'north' },
  { room:'Bedroom', support:'eastStand', at:[4.89,-4.96], fit:[.31,.27], outlet:[4.89,-5.45], wall:'north' },
];

export const pickups = {
  coffee: { id:'living-book', model:'book', name:'Paperback', at:[-3.54,-2.38], fit:[.22,.17], mass:.28 },
  dining: { id:'dining-mug', model:'mug', name:'Ceramic mug', at:[-3.70,.37], fit:[.11,.11], mass:.33 },
  kitchen: { id:'kitchen-kettle', model:'kettle', name:'Electric kettle', at:[-4.68,5.034], fit:[.21,.22], mass:1.1 },
  cupStand: { id:'bath-mug', model:'mug', name:'Rinse cup', at:[1.86,1.78], fit:[.085,.09], mass:.18 },
};
