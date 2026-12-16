import * as THREE from 'three';
import { attach } from '../mercy-moving/vendor/fps-controls.js';
import { loadHouse } from './house.js';

const status = document.querySelector('#status');
const button = document.querySelector('#door');

async function start() {
  const house = await loadHouse();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c0d0cf');
  scene.fog = new THREE.FogExp2('#c0d0cf', .025);
  scene.add(house.root);

  const camera = new THREE.PerspectiveCamera(64, 1, .035, 100);
  camera.rotation.order = 'YXZ';
  camera.position.set(0, 1.67, -10.7);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  document.body.append(renderer.domElement);
  const interact = () => house.interact(camera.position);
  const controls = attach(renderer.domElement, { onInteract: interact });
  controls.setLook(Math.PI, .055);
  button.addEventListener('click', interact);

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const daylight = new THREE.DirectionalLight('#fff0d1', 2.45);
  daylight.position.set(-9, 12, -9);
  daylight.castShadow = true;
  Object.assign(daylight.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 44 });
  daylight.shadow.mapSize.set(1536, 1536);
  daylight.shadow.normalBias = .032;
  scene.add(daylight, new THREE.HemisphereLight('#e1ebf5', '#a49876', 1.28));

  for (const [x, z] of [[-2.5, -1.7], [-2.1, 2], [2.9, -1.6]]) {
    const lamp = new THREE.PointLight('#ffeecc', 13, 5);
    lamp.position.set(x, 2.86, z);
    scene.add(lamp);
  }
  house.root.traverse(object => {
    if (!object.isMesh) return;
    object.receiveShadow = true;
    object.castShadow = !object.material.transparent;
  });

  function box(color, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, roughness: .94 }));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  if (new URLSearchParams(location.search).get('setting') === 'mercy') {
    const { buildWorld } = await import('../mercy-moving/world.js');
    const town = await buildWorld(scene, {
      atlasUrl: new URL('../mercy-moving/assets/town-materials-v2.png', import.meta.url).href,
    });
    // The house sits east of Mercy's main road, with the front walk facing west.
    town.root.rotation.y = -Math.PI / 2;
    town.root.position.set(12, -.075, -14);
  } else {
    buildPreviewLot();
  }

  function buildPreviewLot() {
    box('#71815a', 0, -.11, 0, 100, .20, 100);
    box('#a09d8e', 0, -.032, -10.3, 70, .066, 1.15);
    box('#5d6464', 0, -.039, -13.05, 70, .072, 4.25);
    for (const x of [-6.6, 6.2, 9.5, -10]) {
      const z = x > 0 ? 3.8 : .7;
      const trunk = box('#58503d', x, .91, z, .24, 1.82, .24);
      trunk.castShadow = true;
      for (const [dx, dz, y, s] of [[0, 0, 2.85, 1.32], [-.65, .24, 2.24, .95], [.56, .34, 2.48, 1.02]]) {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 2),
          new THREE.MeshStandardMaterial({ color: y > 2.5 ? '#536d48' : '#415f44', roughness: 1 }));
        crown.position.set(x + dx, y, z + dz);
        crown.scale.y = 1.38;
        crown.castShadow = true;
        crown.receiveShadow = true;
        scene.add(crown);
      }
    }
  }
  status.textContent = 'WASD to walk · Drag to look · E to use the front door';
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const elapsed = Math.min(clock.getDelta(), .05);
    const input = controls.input;
    const speed = (input.run ? 4.4 : 2.6) * elapsed / Math.max(1, Math.hypot(input.x, input.z));
    house.move(camera.position, input.x * speed, input.z * speed);
    const target = house.heightAt(camera.position.x, camera.position.z) + 1.67;
    camera.position.y = THREE.MathUtils.damp(camera.position.y, target, 20, elapsed);
    camera.rotation.set(input.pitch, input.yaw, 0);
    const door = house.nearbyDoor(camera.position);
    button.hidden = !door;
    if (door) button.textContent = door.angle ? 'Close front door [E]' : 'Open front door [E]';
    renderer.render(scene, camera);
  });
}

start().catch(error => {
  status.textContent = error.message;
  console.error(error);
});
