// SPDX-License-Identifier: CC0-1.0
// First person: mouse look, walk/sprint/crouch/jump on the height field, trunks and stones in the way, a sword in hand.
import * as THREE from 'three';
import { HALF } from './world.js';

export function makeBody(camera, world, canvas) {
  const keys = new Set(), state = { x: 0, z: 0, y: 0, vy: 0, yaw: 0, pitch: 0, ground: true, crouch: false, sprinting: false, moving: false, eye: 1.68, locked: false, enabled: false, bob: 0, swing: -1, stepDist: 0 };
  const onKey = (e, down) => { if (e.target.tagName === 'INPUT') return; down ? keys.add(e.code) : keys.delete(e.code); if (down && e.code === 'KeyC') state.crouch = !state.crouch; };
  addEventListener('keydown', (e) => onKey(e, true)); addEventListener('keyup', (e) => onKey(e, false)); addEventListener('blur', () => keys.clear());
  document.addEventListener('pointerlockchange', () => { state.locked = document.pointerLockElement === canvas; });
  let drag = null;
  canvas.addEventListener('mousedown', (e) => { if (!state.locked && e.button === 0) drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
  addEventListener('mouseup', () => { state.dragged = drag && drag.moved > 6; drag = null; });
  addEventListener('mousemove', (e) => { if (drag && state.enabled) { drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY); state.yaw -= e.movementX * 0.004; state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch - e.movementY * 0.004)); return; } if (!state.locked || !state.enabled) return; state.yaw -= e.movementX * 0.0022; state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch - e.movementY * 0.0022)); });
  // Touch: left half moves, right half looks.
  const touch = { move: null, look: null, mx: 0, mz: 0 };
  canvas.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) { if (t.clientX < innerWidth / 2 && !touch.move) touch.move = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (!touch.look) touch.look = { id: t.identifier, x: t.clientX, y: t.clientY }; } }, { passive: true });
  canvas.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (touch.move?.id === t.identifier) { touch.mx = Math.max(-1, Math.min(1, (t.clientX - touch.move.x) / 50)); touch.mz = Math.max(-1, Math.min(1, (t.clientY - touch.move.y) / 50)); } if (touch.look?.id === t.identifier && state.enabled) { state.yaw -= (t.clientX - touch.look.x) * 0.005; state.pitch = Math.max(-1.4, Math.min(1.4, state.pitch - (t.clientY - touch.look.y) * 0.005)); touch.look.x = t.clientX; touch.look.y = t.clientY; } } }, { passive: true });
  canvas.addEventListener('touchend', (e) => { for (const t of e.changedTouches) { if (touch.move?.id === t.identifier) { touch.move = null; touch.mx = touch.mz = 0; } if (touch.look?.id === t.identifier) touch.look = null; } }, { passive: true });

  const fwd = new THREE.Vector3(), right = new THREE.Vector3();
  return {
    state, keys, touch,
    place(x, z, yaw) { Object.assign(state, { x, z, yaw, y: world.groundAt(x, z), vy: 0 }); },
    /** scale: { speed, jump, canSprint }. Returns how hard you worked (0..1) and footstep events. */
    update(dt, scale, { inWater = () => false } = {}) {
      let steps = 0;
      if (!state.enabled) return { exertion: 0, steps };
      let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + touch.mx;
      let mz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + touch.mz;
      const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
      state.moving = len > 0.1;
      state.sprinting = state.moving && (keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(touch.mx, touch.mz) > 0.95) && scale.canSprint && !state.crouch && mz < 0.3;
      const wet = inWater(state.x, state.z);
      const speed = (state.crouch ? 1.5 : state.sprinting ? 6.6 : 3.1) * scale.speed * (wet ? 0.45 : 1);
      fwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw)); right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
      const dx = (right.x * mx - fwd.x * mz) * speed * dt, dz = (right.z * mx - fwd.z * mz) * speed * dt;
      let nx = state.x + dx, nz = state.z + dz;
      for (const c of world.colliders) { const ox = nx - c.x, oz = nz - c.z, d = Math.hypot(ox, oz), r = c.r + 0.3; if (d < r && d > 1e-5) { nx = c.x + (ox / d) * r; nz = c.z + (oz / d) * r; } }
      nx = Math.max(-HALF + 3, Math.min(HALF - 3, nx)); nz = Math.max(-HALF + 3, Math.min(HALF - 3, nz));
      const moved = Math.hypot(nx - state.x, nz - state.z); state.x = nx; state.z = nz;
      const g = world.groundAt(state.x, state.z);
      if (state.ground && keys.has('Space') && !state.crouch) { state.vy = 5.2 * Math.sqrt(scale.jump); state.ground = false; }
      state.vy -= 15 * dt; state.y += state.vy * dt;
      if (state.y <= g) { if (!state.ground && state.vy < -4) steps++; state.y = g; state.vy = 0; state.ground = true; }
      if (state.ground && state.y - g < 0.3) state.y = g;
      state.eye += ((state.crouch ? 1.05 : 1.68) - state.eye) * Math.min(1, dt * 8);
      if (state.ground && moved > 0) { state.bob += moved * (state.sprinting ? 1.45 : 1.9); state.stepDist += moved; const stride = state.sprinting ? 1.6 : state.crouch ? 0.7 : 0.85; if (state.stepDist > stride) { state.stepDist = 0; steps++; } }
      const bob = state.ground ? Math.sin(state.bob) * 0.035 * Math.min(1, moved / dt / 3) : 0;
      camera.position.set(state.x, state.y + state.eye + bob, state.z);
      camera.rotation.set(state.pitch, state.yaw, Math.sin(state.bob * 0.5) * 0.004, 'YXZ');
      return { exertion: state.sprinting ? 1 : state.moving ? 0.1 : 0, steps, wet };
    },
  };
}

/** The sword in your right hand. Styles per origin; swing(t) animates a cut. */
export function makeSword(camera, origin) {
  const steel = new THREE.MeshStandardMaterial({ color: origin === 'villager' ? 0x8f8a80 : 0xc8ccd0, metalness: 1, roughness: origin === 'villager' ? 0.55 : 0.22 });
  const guardMat = new THREE.MeshStandardMaterial({ color: origin === 'prince' ? 0xc9a23e : 0x55504a, metalness: 0.9, roughness: 0.35 });
  const grip = new THREE.MeshStandardMaterial({ color: origin === 'knight' ? 0x3a2416 : 0x4a3424, roughness: 0.8 });
  const len = origin === 'prince' ? 0.92 : origin === 'knight' ? 0.82 : 0.76;
  const sword = new THREE.Group(), blade = new THREE.BufferGeometry();
  const w = 0.026, t = 0.004, P = [0, 0, t, w, 0, 0, 0, 0, -t, -w, 0, 0, 0, len, 0, w * 0.6, len * 0.92, 0, -w * 0.6, len * 0.92, 0];
  blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  blade.setIndex([0, 1, 5, 0, 5, 4, 0, 4, 6, 0, 6, 3, 2, 5, 1, 2, 4, 5, 2, 6, 4, 2, 3, 6]); blade.computeVertexNormals();
  const b = new THREE.Mesh(blade, steel); b.position.y = 0.05; sword.add(b);
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.006, len * 0.7, 0.0085), new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 1, roughness: 0.3 })); fuller.position.y = 0.05 + len * 0.36; sword.add(fuller);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.03), guardMat); guard.position.y = 0.04; sword.add(guard);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 8), grip); hilt.position.y = -0.04; sword.add(hilt);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), guardMat); pommel.position.y = -0.13; sword.add(pommel);
  const hand = new THREE.Group(); hand.add(sword); camera.add(hand);
  const rest = { p: new THREE.Vector3(0.34, -0.46, -0.62), r: new THREE.Euler(-1.15, 0.25, -0.5) };
  hand.position.copy(rest.p); hand.rotation.copy(rest.r);
  return {
    hand,
    update(state, dt) {
      const s = state.swing;
      if (s >= 0) {
        state.swing += dt / 0.42; const k = Math.min(1, state.swing), e = k < 0.25 ? -k / 0.25 * 0.3 : Math.sin(((k - 0.25) / 0.75) * Math.PI);
        hand.position.set(0.3 - e * 0.45, -0.3 + e * 0.08, -0.55 - e * 0.1); hand.rotation.set(-1.15 - e * 0.5, 0.25 + e * 0.6, -0.5 - e * 1.1);
        if (state.swing >= 1) state.swing = -1;
      } else {
        const sway = Math.sin(state.bob) * 0.012, breathe = Math.sin(performance.now() / 900) * 0.004;
        hand.position.set(rest.p.x + sway, rest.p.y + Math.abs(Math.cos(state.bob)) * 0.01 + breathe, rest.p.z); hand.rotation.copy(rest.r);
      }
    },
  };
}
