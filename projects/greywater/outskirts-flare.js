import * as T from 'three';

// A flare pistol: the cartridge climbs, a small parachute opens at the top, and it burns red for about
// half a minute while it drifts down. It lights the ground around it and stains the whole fog bank red,
// so it works as a beacon, a way to read terrain at night, and a thing other eyes can see.
// The light stays in the scene at zero intensity so firing never forces a shader recompile.
const BURN = 30, GRAVITY = 9.8, LAUNCH = 34, CANDELA = 700, IGNITE = 1.4;
const ember = new T.Color('#ff3a1c');
const stain = new T.Color('#5a0d06');

export function flarePistol(scene, { ground = () => -Infinity } = {}) {
  const light = new T.PointLight(ember, 0, 150, 1.55);
  const shell = new T.Mesh(new T.SphereGeometry(.09, 10, 8), new T.MeshBasicMaterial({ color: '#ffd2b8', fog: false }));
  const glow = new T.Sprite(new T.SpriteMaterial({
    map: glowTexture(), color: ember, blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true,
  }));
  glow.scale.setScalar(5);
  shell.add(glow);
  shell.visible = false;
  scene.add(light, shell);
  const smoke = [];
  let flare = null;

  function fire(origin, direction) {
    if (flare) return false;
    const aim = direction.clone().normalize();
    aim.y = Math.max(aim.y, .55);
    aim.normalize();
    flare = { position: origin.clone().addScaledVector(aim, .6), velocity: aim.multiplyScalar(LAUNCH), age: 0, chute: false };
    shell.visible = true;
    return true;
  }

  function step(dt, now) {
    if (!flare) { light.intensity = 0; return; }
    flare.age += dt;
    const v = flare.velocity;
    if (!flare.chute) {
      v.y -= GRAVITY * dt;
      if (v.y < 0) flare.chute = true;
    } else {
      v.x = T.MathUtils.damp(v.x, 1.1, .6, dt);
      v.z = T.MathUtils.damp(v.z, .4, .6, dt);
      v.y = T.MathUtils.damp(v.y, -1.35, 1.4, dt);
    }
    flare.position.addScaledVector(v, dt);
    const floor = ground(flare.position.x, flare.position.z) + .15;
    if (flare.position.y < floor) { flare.position.y = floor; v.set(0, 0, 0); }
    // A dim tracer on the climb; the star ignites over the first second and a half, then gutters out.
    const burn = flare.age < IGNITE ? .04 + .96 * (flare.age / IGNITE) ** 2 : flare.age > BURN - 4 ? Math.max(0, (BURN - flare.age) / 4) : 1;
    const flicker = .82 + .18 * Math.sin(now * 23.1) * Math.sin(now * 7.7 + 1.3);
    light.intensity = CANDELA * burn * flicker;
    light.position.copy(flare.position);
    shell.position.copy(flare.position);
    glow.scale.setScalar((4 + 2.5 * flicker) * Math.max(.2, burn));
    if (flare.age > BURN) { flare = null; shell.visible = false; light.intensity = 0; }
  }

  return {
    fire, step,
    get burning() { return Boolean(flare); },
    get position() { return flare?.position; },
    // Lerp a fog colour toward a red stain by how strongly the flare reaches the player.
    tint(color, player) {
      if (!flare || !light.intensity) return color;
      const d = Math.hypot(flare.position.x - player.x, flare.position.z - player.z);
      const reach = Math.min(1, light.intensity / CANDELA) * Math.exp(-d / 120);
      return color.lerp(stain, .7 * reach);
    },
  };
}

function glowTexture() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x - size / 2 + .5, y - size / 2 + .5) / (size / 2);
    const a = Math.max(0, 1 - r) ** 2.2;
    data.set([255, 255, 255, a * 255], (y * size + x) * 4);
  }
  const texture = new T.DataTexture(data, size, size);
  texture.needsUpdate = true;
  return texture;
}
