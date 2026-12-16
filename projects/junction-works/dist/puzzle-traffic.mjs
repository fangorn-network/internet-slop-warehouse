import { pose } from './roads.mjs';
import { recordArrival } from './traffic.mjs';

export function createPuzzleTraffic(city) {
  let clock = 0;
  let cars = [];
  let routes = [];

  return {
    use(flow) {
      routes = flow?.routes ?? [];
      cars = [];
      clock = 0;
    },
    step(dt) {
      if (!routes.length) return 0;
      clock -= dt;
      if (clock <= 0 && !cars.length) {
        cars = routes.map((route, i) => ({
          path: route.path, route, distance: 0, position: pose(route.path, 0),
          delay: i * .16
        }));
      }
      let arrived = 0;
      cars = cars.filter(car => {
        car.delay -= dt;
        if (car.delay > 0) return true;
        car.distance += dt * (car.route.type === 'freight' ? 122 : 171);
        if (car.distance >= car.path.length) {
          recordArrival(city, car.route);
          arrived++;
          return false;
        }
        car.position = pose(car.path, car.distance);
        return true;
      });
      if (!cars.length) clock = .75;
      return arrived;
    },
    get cars() { return cars.filter(car => car.delay <= 0); },
    get waiting() { return 0; }
  };
}
