import * as THREE from 'three';
import { createCrossing } from './crossing.js';
import { placeNames } from './place-names.js';
import { createPost } from './post.js';
import { look as tuned } from './look.js';
import { haze } from './river.js';
import { fogEnvironment } from './fog-environment.js';

function steps() {
  let context;
  let samples;
  let bus;
  return {
    resume() {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!context) {
        context = new AudioContext();
        bus = context.createGain();
        bus.gain.value = 0.32;
        bus.connect(context.destination);
        samples = context.createBuffer(1, Math.floor(context.sampleRate * 0.28), context.sampleRate);
        const noise = samples.getChannelData(0);
        let body = 0;
        for (let i = 0; i < noise.length; i++) {
          const t = i / context.sampleRate;
          const grit = Math.random() * 2 - 1;
          body = body * 0.89 + grit * 0.11;
          const impact = Math.min(t / 0.014, 1) * Math.exp(-t * 32);
          const scuff = Math.exp(-Math.abs(t - 0.105) * 26) * 0.20;
          noise[i] = body * impact * 0.85 + grit * (0.17 * impact + scuff);
        }
      }
      context.resume().catch(() => {});
    },
    play(onPath) {
      if (context?.state !== 'running') return;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = onPath ? 1390 : 2850;
      source.buffer = samples;
      source.playbackRate.value = 0.83 + Math.random() * 0.31;
      source.connect(filter).connect(bus);
      source.start();
    },
  };
}

function drawMap(canvas, world, player) {
  const { site, model } = world;
  const ctx = canvas.getContext('2d');
  const mx = x => (x + 204) * 1.25 + 4;
  const mz = z => (z + 176) * 1.23;
  const grid = site.elevation;
  ctx.fillStyle = '#324150';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let j = 0; j < grid.rows; j++) {
    for (let i = 0; i < grid.columns; i++) {
      const h = grid.centimetres[j * grid.columns + i];
      if (h < 18) continue;
      const shade = 81 + Math.min(25, Math.floor(h / 28));
      ctx.fillStyle = 'rgb(' + (shade - 7) + ',' + shade + ',' + (shade - 14) + ')';
      ctx.fillRect(mx(grid.x + i * grid.step), mz(grid.z + j * grid.step), 2.5, 2.5);
    }
  }
  function line(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [i, [x, z]] of points.entries()) {
      if (!i) ctx.moveTo(mx(x), mz(z));
      else ctx.lineTo(mx(x), mz(z));
    }
    ctx.stroke();
  }
  for (const road of model.roads) line(road.line, '#bfc0b3', road.width * 1.2);
  line([[0, 0], [site.bridgeSpan, 0]], '#bfc0b3', 24);
  for (const p of model.paths) {
    line(p.line, p.style === 'walk' ? '#e5ddbc' : '#f4c578', p.style === 'walk' ? 3 : 4);
  }
  const tags = [[-68, 71, placeNames.park], [-143, 38, placeNames.avenue], [107, 25, placeNames.expressway],
    [12, 34, 'Underpass'], [-86, -36, 'Sidewalk to bridge']];
  ctx.font = '15px system-ui';
  for (const [x, z, label] of tags) {
    ctx.strokeStyle = '#222b2e';
    ctx.lineWidth = 4;
    ctx.strokeText(label, mx(x), mz(z));
    ctx.fillStyle = '#f1efdf';
    ctx.fillText(label, mx(x), mz(z));
  }
  const [east, north] = site.basis;
  const compass = [canvas.width - 33, 33];
  ctx.strokeStyle = '#efeedf';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(...compass);
  ctx.lineTo(compass[0] + north * 18, compass[1] - east * 18);
  ctx.stroke();
  ctx.fillStyle = '#efeedf';
  ctx.fillText('N', compass[0] + north * 24 - 6, compass[1] - east * 24);
  ctx.fillStyle = '#5cd7e5';
  ctx.beginPath();
  ctx.arc(mx(player.x), mz(player.z), 6, 0, Math.PI * 2);
  ctx.fill();
}

export async function start() {
  const status = document.querySelector('#status');
  const panel = document.querySelector('#walk-controls');
  const button = document.querySelector('#enter');
  const bridge = document.querySelector('#bridge-start');
  const intersection = document.querySelector('#intersection-start');
  const mapButton = document.querySelector('#show-map');
  const map = document.querySelector('#survey');
  document.querySelector('#survey-title').textContent = placeNames.park + ' and ' + placeNames.expressway;
  const closeMap = document.querySelector('#close-map');
  const shore = document.querySelector('#shore');
  let renderer;
  try {
    // MSAA happens in the post target; the canvas only receives the composited frame.
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  } catch {
    throw new Error('WebGL 2 is unavailable. Enable graphics acceleration to open the river walk.');
  }
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', 'First-person view of the crossing');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(59, innerWidth / innerHeight, 0.06, 525);
  camera.rotation.order = 'YXZ';
  document.body.prepend(canvas);
  const world = await createCrossing(scene);
  const { water, lighting } = world;
  lighting.configure(renderer);
  renderer.info.autoReset = false;
  const environments = {
    hdri: scene.environment,
    fog: fogEnvironment(renderer, { color: haze.mistColor.value, zenith: tuned.environment.zenith,
      ground: tuned.environment.ground, glow: tuned.environment.glow, sunDirection: lighting.sunDirection() }),
    apply() {
      scene.environment = tuned.environment.source === 'fog' ? environments.fog.texture : environments.hdri;
    },
  };
  environments.apply();
  scene.environmentRotation.y = THREE.MathUtils.degToRad(tuned.environment.rotation);
  const post = createPost(renderer, scene, camera, tuned);
  const frames = { rendered: 0, continuous: false };
  const debug = {
    open: null,
    async toggle() {
      if (!debug.open) {
        const { openLookPanel } = await import('./look-panel.js');
        debug.open = openLookPanel({ renderer, scene, camera, lighting, post, look: tuned, frames, environments, haze,
          invalidate() { dirty = true; } });
      } else debug.open.toggle();
    },
  };
  if (new URLSearchParams(location.search).has('debug')) {
    debug.toggle();
    window.greywater = { haze, environments, renderer, scene, camera, lighting, post, look: tuned, frames, world,
      invalidate() { dirty = true; },
      // Debug camera: place(x, z, eyeY, yaw, pitch) flies; place(null) returns to walking.
      place(x, z, eye, yaw, pitch) {
        if (x === null) { delete player.fly; dirty = true; return; }
        Object.assign(player, { x, z, yaw, pitch, fly: eye });
        camera.position.y = eye;
        dirty = true;
      } };
  }
  const audio = steps();
  const ambience = new Audio(new URL('./capture/river-bed.ogg', import.meta.url));
  ambience.loop = true;
  ambience.volume = 0.40;
  ambience.preload = 'none';
  const keys = new Set();
  const player = { x: 0, z: 0, feet: 0, yaw: 0, pitch: 0 };
  let active = false;
  let dragging = false;
  let dirty = true;
  let lastRender = -1000;
  let lastTime = performance.now();
  let distance = 0;
  let lastStep = 0;
  let movement = 0;

  function setSpawn(location, yaw) {
    [player.x, player.z, player.feet] = location;
    player.yaw = yaw;
    player.pitch = -0.062;
    camera.position.y = player.feet + 1.67;
    distance = lastStep = movement = 0;
    dirty = true;
  }
  setSpawn(world.spawn, -0.04);

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, tuned.renderer.pixelRatio));
    renderer.setSize(innerWidth, innerHeight);
    const pixels = renderer.getDrawingBufferSize(new THREE.Vector2());
    post.setSize(pixels.x, pixels.y);
    dirty = true;
  }
  resize();

  function resume() {
    map.hidden = true;
    panel.hidden = true;
    active = true;
    audio.resume();
    ambience.play().catch(() => {});
    const lock = canvas.requestPointerLock?.();
    lock?.catch?.(() => {});
  }

  function pause() {
    active = false;
    dragging = false;
    keys.clear();
    ambience.pause();
    shore.hidden = true;
    panel.hidden = false;
  }

  function showMap() {
    if (document.pointerLockElement) document.exitPointerLock();
    pause();
    drawMap(document.querySelector('#plan'), world, player);
    map.hidden = false;
  }

  button.addEventListener('click', resume);
  bridge.addEventListener('click', () => { setSpawn(world.overlook, -Math.PI / 2); resume(); });
  intersection.addEventListener('click', () => { setSpawn(world.junction, Math.PI / 2); resume(); });
  mapButton.addEventListener('click', showMap);
  closeMap.addEventListener('click', () => { map.hidden = true; });
  window.addEventListener('resize', resize);
  window.addEventListener('look-resize', resize);
  window.addEventListener('blur', () => {
    if (document.pointerLockElement) document.exitPointerLock();
    pause();
  });
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) pause();
  });
  canvas.addEventListener('pointerdown', event => {
    if (!active || document.pointerLockElement) return;
    dragging = true;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('lostpointercapture', () => { dragging = false; });
  window.addEventListener('pointerup', () => { dragging = false; });
  function look(dx, dy) {
    player.yaw -= dx * 0.00218;
    player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.00218, -1.30, 1.24);
    dirty = true;
  }
  document.addEventListener('mousemove', event => {
    if (active && (dragging || document.pointerLockElement === canvas)) look(event.movementX, event.movementY);
  });
  window.addEventListener('keydown', event => {
    if (event.code === 'F9' && !event.repeat) {
      event.preventDefault();
      if (document.pointerLockElement) document.exitPointerLock();
      debug.toggle();
      return;
    }
    if (event.code === 'KeyM' && !event.repeat) {
      if (map.hidden) showMap();
      else map.hidden = true;
      return;
    }
    if (event.code === 'Escape') {
      map.hidden = true;
      if (document.pointerLockElement) document.exitPointerLock();
      pause();
    }
    if (!active) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'ShiftLeft', 'ShiftRight'].includes(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    pause();
    status.textContent = 'The graphics connection was lost. Reload to reopen the crossing.';
    for (const control of [button, bridge, intersection]) control.disabled = true;
  });

  function move(dt) {
    const down = code => Number(keys.has(code));
    const f = Math.max(down('KeyW'), down('ArrowUp')) - Math.max(down('KeyS'), down('ArrowDown'));
    const side = down('KeyD') - down('KeyA');
    const turn = down('ArrowRight') - down('ArrowLeft');
    if (turn) look(turn * dt * 670, 0);
    if (!f && !side) {
      movement = THREE.MathUtils.damp(movement, 0, 8, dt);
      shore.hidden = true;
      return;
    }
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.55 : 2.45;
    const step = speed * dt / Math.max(1, Math.hypot(f, side));
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const dx = (side * cos - f * sin) * step;
    const dz = (-f * cos - side * sin) * step;
    let travelled = 0;
    for (const [x, z] of [[dx, dz], [dx, 0], [0, dz]]) {
      if (!x && !z) continue;
      const nx = player.x + x;
      const nz = player.z + z;
      const feet = world.move(nx, nz, player.feet);
      if (feet === null) continue;
      player.x = nx;
      player.z = nz;
      player.feet = feet;
      travelled = Math.hypot(x, z);
      dirty = true;
      break;
    }
    shore.hidden = travelled > 0 || world.model.terrain(player.x + dx, player.z + dz) > 0.29;
    distance += travelled;
    movement = THREE.MathUtils.damp(movement, Number(travelled > 0), 9, dt);
    if (distance - lastStep > 0.73) {
      audio.play(world.isPaved(player.x, player.z));
      lastStep = distance;
    }
  }

  function animate(now) {
    const dt = Math.min(0.058, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    if (active) move(dt);
    const height = player.fly ?? player.feet + 1.67 + Math.sin(distance * 8.6) * movement * 0.015;
    const smoothing = Math.abs(camera.position.y - height) > 0.004;
    if (dirty || smoothing || frames.continuous || (active && now - lastRender > 115)) {
      renderer.info.reset();
      camera.position.set(player.x, THREE.MathUtils.damp(camera.position.y, height, 14, dt), player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
      water.material.uniforms.time.value = now / 1000;
      water.material.uniforms.reflectionEnabled.value = Number(player.x > -31 && player.x < 440);
      lighting.update(camera.position, now / 1000);
      world.roadSurface.update(renderer, camera, water, now);
      post.render();
      frames.rendered++;
      dirty = false;
      lastRender = now;
    }
    requestAnimationFrame(animate);
  }

  status.textContent = 'Follow the river path under the bridge. The path beyond it climbs to the bridge sidewalk. WASD to walk, Shift to move faster, M for the map.';
  for (const control of [button, bridge, intersection, mapButton]) control.disabled = false;
  requestAnimationFrame(animate);
}
