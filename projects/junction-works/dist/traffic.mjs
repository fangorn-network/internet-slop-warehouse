import { pose } from './roads.mjs';
import { marketArrival } from './market.mjs';

const gap = 33;
const maxCars = 115;

function interval(route, city) {
  if (route.type === 'freight') return 1.23;
  if (route.type === 'market') return city.stage >= 3 ? .63 : 1.30;
  if (city.stage === 3) return .18;
  if (city.stage >= 4) return .34;
  return Math.max(.54, 1.45 - city.buildings.length * .065);
}
const signature = path => path.segments.map(s => `${s.a.x.toFixed(2)},${s.a.z.toFixed(2)}`).join(';');

export function recordArrival(city, route, rushRelief = false) {
  city.trips[route.type]++;
  city.trips.total++;
  marketArrival(city.market, route);
  if (city.stage === 3 && rushRelief) city.trips.rush++;
  if (city.stage === 5) city.trips.growth++;
}

export function createTraffic(city) {
  let groups = [];
  let cars = [];
  let serial = 0;
  let rushRelief = false;

  function use(network) {
    rushRelief = network.relief;
    const prior = new Map(groups.map(group => [group.route.id, group]));
    groups = network.routes.filter(route => route.path).map((route, i) => {
      const was = prior.get(route.id);
      return {
        route,
        paths: [route.path, route.alternate].filter(Boolean),
        pending: was?.pending ?? 1,
        clock: was?.clock ?? -i * .26,
        lastDispatch: was?.lastDispatch ?? -1
      };
    });
    cars = cars.filter(car => {
      const group = groups.find(g => g.route.id === car.route.id);
      const path = group?.paths.find(path => signature(path) === car.signature);
      if (!path) return false;
      car.path = path;
      return true;
    });
  }

  function step(dt) {
    for (const group of groups) {
      group.clock += dt;
      const cadence = interval(group.route, city);
      if (group.clock >= cadence) {
        group.pending = Math.min(16, group.pending + 1);
        group.clock -= cadence;
      }
    }
    const ready = groups.filter(group => group.pending).sort((a, b) => a.lastDispatch - b.lastDispatch);
    for (const group of ready) {
      if (cars.length >= maxCars) break;
      const paths = group.paths.length > 1 && serial % 2 ? [...group.paths].reverse() : group.paths;
      let found = null;
      for (const path of paths) {
        const first = pose(path, 0);
        const lanes = first.wide ? [serial % 2, 1 - serial % 2] : [0];
        for (const lane of lanes) {
          const start = pose(path, 0, lane);
          const occupied = cars.some(car => {
            const other = car.position;
            const dx = other.x - start.x;
            const dz = other.z - start.z;
            const front = dx * start.dx + dz * start.dz;
            const side = dz * start.dx - dx * start.dz;
            return Math.abs(side) < 7 && front >= -5 && front < gap;
          });
          if (!occupied) {
            found = { path, lane, start };
            break;
          }
        }
        if (found) break;
      }
      if (found) {
        const { path, lane, start } = found;
        cars.push({ route: group.route, path, lane, distance: 0, position: start, signature: signature(path), wait: 0 });
        group.lastDispatch = serial++;
        group.pending--;
      }
    }

    const positions = cars.map(car => car.position);
    cars.forEach((car, i) => {
      const p = positions[i];
      const speed = car.route.type === 'freight' ? 122 : 171;
      let move = speed * dt;
      for (const [j, q] of positions.entries()) {
        if (i === j || Math.abs(p.x - q.x) > 45 || Math.abs(p.z - q.z) > 45) continue;
        if (p.dx * q.dx + p.dz * q.dz < .78) continue;
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const front = dx * p.dx + dz * p.dz;
        const side = dz * p.dx - dx * p.dz;
        if (front > .02 && front < gap + move && Math.abs(side) < 7) move = Math.min(move, Math.max(0, front - gap));
      }
      car.distance += move;
      car.position = pose(car.path, car.distance, car.lane);
      car.wait = move < speed * dt * .2 ? car.wait + dt : 0;
    });

    let arrived = 0;
    cars = cars.filter(car => {
      if (car.distance < car.path.length) return true;
      recordArrival(city, car.route, rushRelief);
      arrived++;
      return false;
    });
    return arrived;
  }
  return {
    use, step,
    get cars() { return cars; },
    get waiting() { return groups.reduce((sum, g) => sum + g.pending, 0) + cars.filter(c => c.wait > .6).length; }
  };
}
