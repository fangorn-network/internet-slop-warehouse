// projects/hearthwild/fauna.js
import * as THREE from "three";

// parts/worldgen.js
function withRotations(tiles) {
  return tiles.flatMap((t) => {
    if (!t.rotate) return [t];
    if (!Array.isArray(t.sockets)) throw Error(`Tile ${t.id}: rotate needs sockets`);
    const out = [], seen = /* @__PURE__ */ new Set();
    for (let r = 0; r < 4; r++) {
      const sockets = [0, 1, 2, 3].map((d) => t.sockets[(d + 4 - r) % 4]).concat(t.sockets.slice(4).map((s) => String(s).replaceAll("%", r))), key = sockets.join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...t, id: r ? `${t.id}@${r}` : t.id, base: t.id, rotation: r, sockets });
    }
    return out;
  });
}

// projects/hearthwild/world.js
var CELL = 24;
var N = 30;
var SIZE = CELL * N;
var HALF = SIZE / 2;
var RES = 720;
var STEP = SIZE / RES;
var HRES = 480;
var HSTEP = SIZE / HRES;
var BRES = 360;
var BSTEP = SIZE / BRES;
var BG = 4;
var REGION = SIZE / BG;
var TILES = withRotations([
  { id: "meadow", sockets: ["g", "g", "g", "g"], weight: 10 },
  { id: "straight", sockets: ["p", "g", "p", "g"], weight: 3, rotate: true },
  { id: "bend", sockets: ["p", "p", "g", "g"], weight: 2.2, rotate: true },
  { id: "fork", sockets: ["p", "p", "p", "g"], weight: 0.4, rotate: true },
  { id: "end", sockets: ["p", "g", "g", "g"], weight: 0.15, rotate: true },
  { id: "camp", sockets: ["p", "g", "g", "g"], weight: 1e-6, rotate: true },
  { id: "pond", sockets: ["g", "g", "g", "g"], weight: 0.35 },
  { id: "stones", sockets: ["g", "g", "g", "g"], weight: 0.12 }
]);
var BY = new Map(TILES.map((t) => [t.id, t]));
var CAMP_CELL = { x: 5, y: 22 };
var campIndex = CAMP_CELL.y * N + CAMP_CELL.x;

// projects/hearthwild/fauna.js
var mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
function limb(m, r, len) {
  const g = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 6), m);
  g.position.y = -len / 2;
  g.castShadow = true;
  return g;
}
function deerModel(buck) {
  const coat = mat(9066034), belly = mat(13215612), dark = mat(1906194, 0.5), white = mat(15261904), antler = mat(7035460);
  const root = new THREE.Group(), body = new THREE.Group();
  body.position.y = 0.98;
  root.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.72, 4, 10), coat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.9, 1, 1.12);
  torso.castShadow = true;
  body.add(torso);
  const under = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.6, 4, 8), belly);
  under.rotation.x = Math.PI / 2;
  under.position.y = -0.07;
  under.scale.set(0.85, 1, 1);
  body.add(under);
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), white);
  rump.position.set(0, 0.03, -0.52);
  rump.scale.set(0.9, 1, 0.4);
  body.add(rump);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), coat);
  tail.position.set(0, 0.1, -0.6);
  tail.rotation.x = -2.4;
  body.add(tail);
  const neck = new THREE.Group();
  neck.position.set(0, 0.1, 0.45);
  body.add(neck);
  const neckM = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 3, 8), coat);
  neckM.position.y = 0.25;
  neckM.castShadow = true;
  neck.add(neckM);
  neck.rotation.x = 0.75;
  const head = new THREE.Group();
  head.position.y = 0.52;
  neck.add(head);
  const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 3, 8), coat);
  skull.rotation.x = Math.PI / 2 + 0.25;
  skull.position.set(0, 0, 0.1);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 8), coat);
  snout.rotation.x = Math.PI / 2 + 0.35;
  snout.position.set(0, -0.04, 0.24);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), dark);
  nose.position.set(0, -0.07, 0.32);
  head.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 6), coat);
    ear.scale.z = 0.4;
    ear.position.set(s * 0.07, 0.08, 0.02);
    ear.rotation.set(-0.2, 0, -s * 0.9);
    head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), dark);
    eye.position.set(s * 0.06, 0.02, 0.14);
    head.add(eye);
    if (buck) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(8e-3, 0.014, 0.42, 5), antler);
      beam.position.set(s * 0.08, 0.26, 0.02);
      beam.rotation.set(-0.35, 0, -s * 0.35);
      head.add(beam);
      for (let t = 0; t < 2; t++) {
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(5e-3, 9e-3, 0.16, 4), antler);
        tine.position.set(s * (0.11 + t * 0.03), 0.22 + t * 0.12, 0.08);
        tine.rotation.set(0.6, 0, -s * 0.2);
        head.add(tine);
      }
    }
  }
  const legs = [];
  for (const [x, z, front] of [[-0.12, 0.38, 1], [0.12, 0.38, 1], [-0.12, -0.38, 0], [0.12, -0.38, 0]]) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.05, z);
    body.add(hip);
    hip.add(limb(coat, front ? 0.05 : 0.065, 0.36));
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);
    knee.add(limb(coat, 0.03, 0.4));
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.05, 6), dark);
    hoof.position.y = -0.47;
    knee.add(hoof);
    legs.push({ hip, knee, front });
  }
  return { root, body, neck, head, legs, tail };
}
function hareModel() {
  const fur = mat(8218192), pale = mat(12166538), dark = mat(1709072, 0.5), white = mat(15657184);
  const root = new THREE.Group(), body = new THREE.Group();
  body.position.y = 0.16;
  root.add(body);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), fur);
  torso.scale.set(0.85, 0.9, 1.5);
  torso.castShadow = true;
  body.add(torso);
  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), fur);
  haunch.position.set(0, -0.02, -0.12);
  haunch.scale.set(1.2, 1, 1.1);
  body.add(haunch);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), pale);
  chest.position.set(0, -0.04, 0.12);
  body.add(chest);
  const head = new THREE.Group();
  head.position.set(0, 0.1, 0.18);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), fur);
  skull.scale.set(0.85, 0.9, 1.25);
  head.add(skull);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.14, 3, 6), fur);
    ear.scale.z = 0.45;
    ear.position.set(s * 0.03, 0.12, -0.03);
    ear.rotation.set(-0.35, 0, -s * 0.15);
    head.add(ear);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 4), dark);
    tip.position.set(s * 0.045, 0.2, -0.06);
    head.add(tip);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), dark);
    eye.position.set(s * 0.045, 0.015, 0.04);
    head.add(eye);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), white);
  tail.position.set(0, 0.04, -0.22);
  body.add(tail);
  const legs = [];
  for (const [x, z, front] of [[-0.06, 0.1, 1], [0.06, 0.1, 1], [-0.07, -0.12, 0], [0.07, -0.12, 0]]) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.05, z);
    body.add(hip);
    const l = limb(front ? pale : fur, front ? 0.018 : 0.03, front ? 0.07 : 0.1);
    hip.add(l);
    const knee = new THREE.Group();
    knee.position.y = -0.1;
    hip.add(knee);
    legs.push({ hip, knee, front });
  }
  return { root, body, neck: head, head, legs, tail };
}
function wolfModel() {
  const m = deerModel(false), grey = 7039074, pale = 11183258;
  m.root.traverse((o) => {
    if (!o.material) return;
    const c = o.material.color.getHex();
    o.material = o.material.clone();
    if (c === 9066034) o.material.color.setHex(grey);
    else if (c === 13215612 || c === 15261904) o.material.color.setHex(pale);
  });
  m.root.scale.setScalar(0.74);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.38, 3, 8), mat(6183765));
  tail.position.set(0, -0.05, -0.2);
  m.tail.add(tail);
  m.tail.scale.setScalar(1);
  return m;
}
var KINDS = {
  deer: { hp: 100, sense: 21, run: 9.5, walk: 1.1, freeze: 0.7, reach: 1.6 },
  hare: { hp: 22, sense: 8, run: 7.2, walk: 0.6, freeze: 1.6, reach: 0.8 },
  wolf: { hp: 70, sense: 0, run: 8.4, walk: 1.7, freeze: 0, reach: 1.2 }
};
function spawn(world) {
  const den = denOf(world);
  return world.animals.map((a, i) => ({ id: a.id, kind: a.kind, x: a.x, z: a.z, yaw: i * 2.39 % 6.28, state: "graze", hp: KINDS[a.kind].hp, t: i % 5 + 1, tx: a.x, tz: a.z, ax: a.x, az: a.z, herd: a.herd ?? -1, speed: 0, buck: a.kind === "deer" && i % 4 === 0, dressed: false })).concat(Array.from({ length: 4 }, (_, i) => ({ id: `wolf:${i}`, kind: "wolf", x: den.x + i, z: den.z, yaw: 0, state: "gone", hp: KINDS.wolf.hp, t: i * 2, tx: den.x, tz: den.z, ax: den.x, az: den.z, herd: -2, speed: 0, dressed: false, cd: 0 })));
}
var blocked = (world, x, z) => Math.abs(x) > HALF - 26 || Math.abs(z) > HALF - 26 || world.ponds.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 1.1);
function think(states, world, threats, dt, random = Math.random) {
  for (const a of states) {
    if (a.state === "dead" || a.kind === "wolf") {
      if (a.kind !== "wolf") a.speed = 0;
      continue;
    }
    const K = KINDS[a.kind];
    a.t -= dt;
    let near = null, nd = Infinity;
    for (const p of threats) {
      const d = Math.hypot(p.x - a.x, p.z - a.z), sense = K.sense * p.loud * (p.calm ? 0.4 : 1);
      if (d < sense && d < nd) {
        nd = d;
        near = p;
      }
    }
    if (near && a.state !== "flee") {
      if (a.state !== "alert") {
        a.state = "alert";
        a.t = K.freeze * (0.6 + random() * 0.8);
      }
      a.yaw = Math.atan2(near.x - a.x, near.z - a.z);
      a.speed = 0;
      if (a.t <= 0 || nd < K.sense * 0.3) startFlee(a, near, random);
    }
    if (a.state === "flee") {
      if (a.t <= 0) {
        a.state = "walk";
        a.t = 2;
        a.ax = a.x;
        a.az = a.z;
      } else if (near) {
        const away = Math.atan2(a.x - near.x, a.z - near.z);
        a.yaw += Math.atan2(Math.sin(away - a.yaw), Math.cos(away - a.yaw)) * Math.min(1, dt * 3);
      }
      a.speed += (K.run - a.speed) * Math.min(1, dt * 3);
      if (a.kind === "deer") {
        for (const b of states) if (b !== a && b.herd === a.herd && b.state !== "flee" && b.state !== "dead" && Math.hypot(b.x - a.x, b.z - a.z) < 25) {
          b.state = "flee";
          b.t = a.t;
          b.yaw = a.yaw + (random() - 0.5) * 0.6;
        }
      }
    } else if (a.state === "graze" || a.state === "walk") {
      if (a.t <= 0) {
        if (a.state === "graze") {
          a.state = "walk";
          a.t = 3 + random() * 4;
          const ang = random() * 6.28, r = random() * (a.kind === "deer" ? 12 : 6);
          a.tx = a.ax + Math.cos(ang) * r;
          a.tz = a.az + Math.sin(ang) * r;
          if (blocked(world, a.tx, a.tz)) {
            a.tx = a.x;
            a.tz = a.z;
          }
        } else {
          a.state = "graze";
          a.t = 4 + random() * 8;
        }
      }
      if (a.state === "walk" && Math.hypot(a.tx - a.x, a.tz - a.z) > 0.5) {
        const want = Math.atan2(a.tx - a.x, a.tz - a.z);
        a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 2);
        a.speed = K.walk;
      } else a.speed = 0;
    }
    const nx = a.x + Math.sin(a.yaw) * a.speed * dt, nz = a.z + Math.cos(a.yaw) * a.speed * dt;
    if (blocked(world, nx, nz)) {
      a.yaw += 1.5 + random();
      a.speed *= 0.5;
    } else {
      a.x = nx;
      a.z = nz;
      for (const c of world.colliders) {
        const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.3;
        if (d < r && d > 1e-4) {
          a.x = c.x + dx / d * r;
          a.z = c.z + dz / d * r;
        }
      }
    }
  }
  return states;
}
function startFlee(a, from, random) {
  a.state = "flee";
  a.t = 5 + random() * 4;
  a.yaw = Math.atan2(a.x - from.x, a.z - from.z) + (random() - 0.5) * 0.8;
}
function hurt(a, dmg, from) {
  if (a.state === "dead") return false;
  a.hp -= dmg;
  if (a.hp <= 0) {
    a.state = "dead";
    a.speed = 0;
    a.died = Date.now();
    return true;
  }
  if (a.kind === "wolf") {
    if (a.hp < 25) {
      a.state = "flee";
      a.t = 8;
      a.yaw = Math.atan2(a.x - from.x, a.z - from.z);
    } else {
      a.state = "hunt";
      a.prey = null;
    }
    return false;
  }
  startFlee(a, from, Math.random);
  a.speed = KINDS[a.kind].run * 0.8;
  return false;
}
function makeFauna(world, scene) {
  const views = /* @__PURE__ */ new Map();
  return {
    views,
    pose(states, dt, t) {
      for (const a of states) {
        let v = views.get(a.id);
        if (!v) {
          v = { m: a.kind === "deer" ? deerModel(a.buck) : a.kind === "wolf" ? wolfModel() : hareModel(), phase: Math.random() * 6, x: a.x, z: a.z, yaw: a.yaw, fall: 0 };
          scene.add(v.m.root);
          views.set(a.id, v);
        }
        if (a.dressed || a.state === "gone") {
          v.m.root.visible = false;
          continue;
        }
        if (!v.m.root.visible) {
          v.m.root.visible = true;
          v.x = a.x;
          v.z = a.z;
        }
        if (a.state !== "dead" && v.fall) {
          v.fall = 0;
          v.m.root.rotation.z = 0;
        }
        const k = 1 - Math.exp(-10 * dt);
        v.x += (a.x - v.x) * k;
        v.z += (a.z - v.z) * k;
        v.yaw += Math.atan2(Math.sin(a.yaw - v.yaw), Math.cos(a.yaw - v.yaw)) * k;
        const m = v.m, deer = a.kind === "deer" || a.kind === "wolf", wolf = a.kind === "wolf", speed = a.speed ?? 0;
        m.root.position.set(v.x, world.groundAt(v.x, v.z), v.z);
        m.root.rotation.y = v.yaw;
        if (a.state === "dead") {
          v.fall = Math.min(1, v.fall + dt * 2.5);
          m.root.rotation.z = v.fall * Math.PI / 2;
          m.root.position.y += v.fall * (deer ? 0.2 : 0.08);
          for (const l of m.legs) {
            l.hip.rotation.x = 0.3 * (l.front ? 1 : -1);
            l.knee.rotation.x = 0;
          }
          continue;
        }
        const run = speed > 3, stride = deer ? run ? 2.2 : 1.1 : 0.5;
        v.phase += speed / stride * dt * Math.PI * 2;
        const p = v.phase;
        if (deer) {
          for (const [i, l] of m.legs.entries()) {
            const off = run ? (l.front ? 0 : Math.PI * 0.9) + i % 2 * 0.25 : i === 0 || i === 3 ? 0 : Math.PI;
            const amp = run ? 0.85 : speed > 0.1 ? 0.35 : 0;
            l.hip.rotation.x = Math.sin(p + off) * amp;
            l.knee.rotation.x = (l.front ? 1 : -1) * Math.max(0, Math.sin(p + off + 1.2)) * amp * 1.1 * (l.front ? 1 : 0.8);
          }
          m.body.position.y = 0.98 + (run ? Math.abs(Math.sin(p)) * 0.16 : 0);
          m.body.rotation.x = run ? Math.sin(p) * 0.12 : 0;
          const graze = a.state === "graze" ? 1 : 0, alert = a.state === "alert" ? 1 : 0;
          if (wolf) {
            v.neck = 1.25 + (run ? 0.15 : 0);
            m.neck.rotation.x = v.neck;
            m.head.rotation.x = -1;
            m.tail.rotation.x = run ? -1.9 : -2.5;
            continue;
          }
          v.neck = (v.neck ?? 0.75) + ((graze ? 2.15 + Math.sin(t * 0.7 + v.phase) * 0.1 : alert ? 0.15 : run ? 1 : 0.6) - (v.neck ?? 0.75)) * Math.min(1, dt * 3);
          m.neck.rotation.x = v.neck;
          m.head.rotation.x = graze ? -0.6 : -0.75 + (alert ? 0 : 0.1);
          m.tail.rotation.x = alert || run ? -1.2 : -2.4;
        } else {
          const hop = speed > 0.1 ? Math.abs(Math.sin(p)) : 0;
          m.body.position.y = 0.16 + hop * (run ? 0.22 : 0.07);
          m.body.rotation.x = speed > 0.1 ? Math.cos(p) * 0.3 : 0;
          for (const l of m.legs) l.hip.rotation.x = speed > 0.1 ? Math.cos(p) * (l.front ? 0.8 : -1) : 0;
          m.head.rotation.x = a.state === "alert" ? -0.3 : a.state === "graze" ? 0.35 + Math.sin(t * 6 + v.phase) * 0.04 : 0;
        }
      }
    }
  };
}
function attach(scene, { world, threats = () => [] } = {}) {
  const animals = spawn(world), view = makeFauna(world, scene);
  let t = 0;
  return { animals, update(dt) {
    t += dt;
    think(animals, world, threats(), dt);
    view.pose(animals, dt, t);
  }, dispose() {
    for (const v of view.views.values()) scene.remove(v.m.root);
  } };
}
function recover(states, world, dt, now = Date.now(), random = Math.random) {
  const back = [];
  for (const a of states) if (a.state === "dead" && !a.dressed && now - (a.died ?? now) > 8 * 6e4) a.dressed = true;
  const alive = (a) => a.state !== "dead";
  const revive = (a, x, z) => {
    Object.assign(a, { x, z, ax: x, az: z, tx: x, tz: z, state: "graze", hp: KINDS[a.kind].hp, t: 3, speed: 0, dressed: false, died: void 0 });
    back.push(a.id);
  };
  const herds = /* @__PURE__ */ new Map();
  for (const a of states) if (a.kind === "deer") {
    if (!herds.has(a.herd)) herds.set(a.herd, []);
    herds.get(a.herd).push(a);
  }
  for (const herd of herds.values()) {
    const live = herd.filter(alive), empty = herd.find((a) => a.dressed);
    if (live.length >= 2 && empty && random() < dt / 300) {
      const m = live[0];
      revive(empty, m.x + (random() - 0.5) * 4, m.z + (random() - 0.5) * 4);
    }
  }
  const hares = states.filter((a) => a.kind === "hare"), liveH = hares.filter(alive), emptyH = hares.find((a) => a.dressed);
  if (liveH.length >= 3 && emptyH && random() < dt / 240) {
    const m = liveH[random() * liveH.length | 0];
    revive(emptyH, m.x + (random() - 0.5) * 20, m.z + (random() - 0.5) * 20);
  }
  return back;
}
function denOf(world) {
  if (world.den) return world.den;
  return { x: -Math.sign(world.camp.x || 1) * (HALF - 14), z: -Math.sign(world.camp.z || 1) * (HALF - 14) };
}
function thinkWolves(states, world, { players = [], fires = [], night = 0 }, dt, now = Date.now(), random = Math.random) {
  const bites = [], den = denOf(world), K = KINDS.wolf, wolves = states.filter((a) => a.kind === "wolf");
  const scary = (x, z) => fires.find((f) => f.s > 0.2 && Math.hypot(f.x - x, f.z - z) < 7.5);
  const steer = (a, tx, tz, speed, k = 3) => {
    const want = Math.atan2(tx - a.x, tz - a.z);
    a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * k);
    a.speed += (speed - a.speed) * Math.min(1, dt * 3);
  };
  for (const a of wolves) {
    a.t -= dt;
    a.cd = Math.max(0, (a.cd ?? 0) - dt);
    if (a.state === "dead") {
      a.speed = 0;
      if (night < 0.2 && now - (a.died ?? now) > 20 * 6e4) Object.assign(a, { state: "gone", hp: K.hp, dressed: false, died: void 0, x: den.x, z: den.z });
      continue;
    }
    if (a.state === "gone") {
      a.speed = 0;
      if (night > 0.65 && a.t <= 0) Object.assign(a, { state: "prowl", x: den.x + (random() - 0.5) * 6, z: den.z + (random() - 0.5) * 6, t: 0 });
      continue;
    }
    if (night < 0.25 && a.state !== "home") {
      a.state = "home";
      a.prey = null;
    }
    if (a.state === "home") {
      steer(a, den.x, den.z, K.run * 0.7);
      if (Math.hypot(a.x - den.x, a.z - den.z) < 5) {
        a.state = "gone";
        a.t = 10 + random() * 20;
      }
    } else if (a.state === "flee") {
      a.speed += (K.run - a.speed) * Math.min(1, dt * 3);
      if (a.t <= 0) {
        a.state = "prowl";
        a.hp = Math.min(K.hp, a.hp + 15);
      }
    } else {
      let prey = null, best = Infinity;
      for (const p of players) {
        const d = Math.hypot(p.x - a.x, p.z - a.z);
        if (d < 40 && d < best) {
          best = d;
          prey = { kind: "player", id: p.id, x: p.x, z: p.z };
        }
      }
      for (const d0 of states) if (d0.kind === "deer" && d0.state !== "dead") {
        const d = Math.hypot(d0.x - a.x, d0.z - a.z);
        if (d < 34 && d + 6 < best) {
          best = d;
          prey = { kind: "deer", id: d0.id, x: d0.x, z: d0.z };
        }
      }
      if (!prey) {
        for (const o of wolves) if (o !== a && o.prey && o.state === "hunt" && Math.hypot(o.x - a.x, o.z - a.z) < 50) {
          prey = o.prey;
          break;
        }
      }
      if (prey) {
        a.state = "hunt";
        a.prey = prey;
      } else if (a.state === "hunt") a.state = "prowl";
      if (a.state === "hunt") {
        const fire = scary(prey.x, prey.z), d = Math.hypot(prey.x - a.x, prey.z - a.z);
        if (fire && Math.hypot(a.x - fire.x, a.z - fire.z) < 10) {
          const ang = Math.atan2(a.x - fire.x, a.z - fire.z) + dt * 0.25;
          steer(a, fire.x + Math.sin(ang) * 10, fire.z + Math.cos(ang) * 10, K.walk * 1.4, 5);
          a.wary = true;
        } else {
          a.wary = false;
          steer(a, prey.x, prey.z, d < 3 ? K.walk * 2 : K.run, 5);
          if (d < 1.6 && a.cd <= 0) {
            a.cd = 1.2 + random() * 0.5;
            if (prey.kind === "player") bites.push({ id: prey.id, dmg: 9 + random() * 6, from: { x: a.x, z: a.z } });
            else {
              const deer = states.find((o) => o.id === prey.id);
              if (deer) hurt(deer, 40, a);
            }
          }
        }
      } else {
        if (a.t <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 3) {
          const lead = wolves.find((o) => o.state === "prowl") ?? a;
          a.t = 12 + random() * 10;
          a.tx = lead === a ? (random() - 0.5) * (HALF * 1.4) : lead.tx + (random() - 0.5) * 12;
          a.tz = lead === a ? (random() - 0.5) * (HALF * 1.4) : lead.tz + (random() - 0.5) * 12;
        }
        steer(a, a.tx, a.tz, K.walk * 1.6);
      }
    }
    const nx = a.x + Math.sin(a.yaw) * a.speed * dt, nz = a.z + Math.cos(a.yaw) * a.speed * dt;
    if (Math.abs(nx) > HALF - 4 || Math.abs(nz) > HALF - 4) {
      a.yaw += 2;
      continue;
    }
    a.x = nx;
    a.z = nz;
    for (const c of world.colliders) {
      const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz), r = c.r + 0.3;
      if (d < r && d > 1e-4) {
        a.x = c.x + dx / d * r;
        a.z = c.z + dz / d * r;
      }
    }
    const f = scary(a.x, a.z);
    if (f) {
      const dx = a.x - f.x, dz = a.z - f.z, d = Math.hypot(dx, dz) || 1;
      if (d < 6.5) {
        a.x = f.x + dx / d * 6.5;
        a.z = f.z + dz / d * 6.5;
      }
    }
  }
  return bites;
}
function scorch(states, x, z, yaw, r, dmg) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), hit = [];
  for (const a of states) {
    if (a.state === "dead" || a.state === "gone" || a.dressed) continue;
    const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz);
    if (d > r || (dx * fx + dz * fz) / (d || 1) < 0.55) continue;
    hit.push(a.id);
    if (hurt(a, dmg, { x, z })) continue;
    a.state = "flee";
    a.t = 6 + Math.random() * 3;
    a.yaw = Math.atan2(dx, dz);
    a.speed = KINDS[a.kind].run;
  }
  return hit;
}
export {
  KINDS,
  attach,
  deerModel,
  denOf,
  hareModel,
  hurt,
  makeFauna,
  recover,
  scorch,
  spawn,
  think,
  thinkWolves,
  wolfModel
};
