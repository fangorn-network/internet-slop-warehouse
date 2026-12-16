import { WORLD, BOUNDS } from './roads.mjs';

const limit = (value, min, max) => Math.min(max, Math.max(min, value));
export const inside = ({ x, z }) => ({
  x: limit(x, BOUNDS.left, BOUNDS.right),
  z: limit(z, BOUNDS.top, BOUNDS.bottom)
});

export function createCamera() {
  let width = 1;
  let height = 1;
  let zoom = 1;
  let center = { x: WORLD.width / 2, z: WORLD.height / 2 };
  const scale = () => Math.min(width / (WORLD.width + 54), height / WORLD.height) * zoom;

  const worldAt = point => ({
    x: center.x + (point.x - width / 2) / scale(),
    z: center.z + (point.z - height / 2) / scale()
  });
  function anchor(zoomLevel, world, screen) {
    zoom = limit(zoomLevel, 1, 5);
    const s = scale();
    center = inside({
      x: world.x - (screen.x - width / 2) / s,
      z: world.z - (screen.z - height / 2) / s
    });
  }
  function zoomBy(factor, point = { x: width / 2, z: height / 2 }) {
    anchor(zoom * factor, worldAt(point), point);
  }
  return {
    size(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
    },
    reset() {
      zoom = 1;
      center = { x: WORLD.width / 2, z: WORLD.height / 2 };
    },
    worldAt,
    anchor,
    zoomBy,
    get zoom() { return zoom; },
    get scale() { return scale(); },
    get offset() { return { x: width / 2 - center.x * scale(), z: height / 2 - center.z * scale() }; }
  };
}
