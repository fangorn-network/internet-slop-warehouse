import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const radius = .26;
const base = new URL('../../parts/cedar-house/', import.meta.url);

function distanceToDoor(x, z, door, angle) {
  const dx = x - door.pivot[0];
  const dz = z - door.pivot[1];
  const along = Math.cos(angle);
  const across = -Math.sin(angle);
  const t = Math.max(0, Math.min(door.width, dx * along + dz * across));
  return Math.hypot(dx - t * along, dz - t * across);
}

export async function loadHouse() {
  const [gltf, geometry] = await Promise.all([
    new GLTFLoader().loadAsync(new URL('cedar-house.glb', base).href),
    fetch(new URL('house-collision.json', base)).then(response => {
      if (!response.ok) throw new Error('Could not load house collision geometry');
      return response.json();
    }),
  ]);
  const root = gltf.scene;
  const doors = geometry.doors.map(door => {
    const mesh = root.getObjectByName(door.id);
    if (!mesh) throw new Error(`Missing door mesh ${door.id}`);
    return { ...door, mesh, angle: 0 };
  });

  function heightAt(x, z) {
    let height = 0;
    for (const [x0, z0, x1, z1, y] of geometry.walkable) {
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) height = Math.max(height, y);
    }
    return height;
  }

  function blocked(x, z) {
    return geometry.colliders.some(([x0, z0, x1, z1]) =>
      Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < radius,
    ) || doors.some(door => distanceToDoor(x, z, door, door.angle) < radius + .025);
  }

  function move(position, dx, dz) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .09));
    const canStep = (x, z) => Math.abs(x) < 15 && Math.abs(z) < 16 &&
      Math.abs(heightAt(x, z) - heightAt(position.x, position.z)) <= .17 && !blocked(x, z);
    for (let i = 0; i < steps; i++) {
      const x = position.x + dx / steps;
      if (canStep(x, position.z)) position.x = x;
      const z = position.z + dz / steps;
      if (canStep(position.x, z)) position.z = z;
    }
  }

  function nearbyDoor(position) {
    return doors.find(door => distanceToDoor(position.x, position.z, door, 0) < 1.3);
  }

  function interact(position) {
    const door = nearbyDoor(position);
    if (!door) return false;
    const next = door.angle ? 0 : door.openAngle;
    for (let step = 0; step <= 16; step++) {
      const angle = door.angle + (next - door.angle) * step / 16;
      if (distanceToDoor(position.x, position.z, door, angle) < radius + .06) return false;
    }
    door.mesh.rotation.y = next;
    door.angle = next;
    return true;
  }

  return { root, heightAt, move, blocked, interact, nearbyDoor };
}
