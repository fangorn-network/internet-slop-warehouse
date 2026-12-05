import * as THREE from 'three';
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';

export async function start() {
  const stage = document.querySelector('#stage');
  const slider = document.querySelector('#camera');
  const message = document.querySelector('#message');
  const location = document.querySelector('#site');
  const requested = new URLSearchParams(window.location.search).get('site');
  const sites = ['river', 'bridge', 'house', 'walk', 'porch'];
  const site = sites.includes(requested) ? requested : 'river';
  const file = name => name === 'river' ? 'scan' : name + '-scan';
  const prefix = file(site);
  const response = await fetch('./capture/' + prefix + '.json');
  if (!response.ok) throw new Error('The local capture files are missing.');
  const frames = await response.json();
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.35));
  renderer.domElement.setAttribute('aria-label', 'Rendered 3D reconstruction. Drag to look around.');
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbac0c1);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.035, 1800);
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  const right = new THREE.Vector3(1, 0, 0);
  const lateral = new THREE.Vector3();
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);
  const splat = new SplatMesh({ url: new URL('./capture/' + prefix + '.ply', import.meta.url).href });
  scene.add(splat);
  let drift = 0;
  let pending = null;
  let renderUntil = 0;

  function update() {
    renderUntil = performance.now() + 750;
    const frame = frames[Number(slider.value)];
    camera.position.fromArray(frame.position);
    camera.quaternion.fromArray(frame.rotation).multiply(flip);
    lateral.copy(right).applyQuaternion(camera.quaternion);
    camera.position.addScaledVector(lateral, drift);
    camera.rotateY(drift * 0.14);
    const near = camera.near;
    const fx = frame.fx ?? frame.focal;
    const fy = frame.fy ?? frame.focal;
    const cx = frame.cx ?? frame.width / 2;
    const cy = frame.cy ?? frame.height / 2;
    camera.projectionMatrix.makePerspective(-near * cx / fx, near * (frame.width - cx) / fx,
      near * cy / fy, -near * (frame.height - cy) / fy, near, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function resize() {
    renderUntil = performance.now() + 750;
    const frame = frames[Number(slider.value)];
    const ratio = frame.width / frame.height;
    const height = Math.min(stage.clientHeight, stage.clientWidth / ratio);
    if (height > 0) renderer.setSize(Math.floor(height * ratio), Math.floor(height));
  }

  slider.max = frames.length - 1;
  const primary = site === 'house' ? frames.findIndex(frame => frame.source === '155129') : -1;
  slider.value = Math.min(frames.length - 1, primary >= 0 ? primary + 3 : site === 'river' ? 8 : 5);
  slider.addEventListener('input', () => {
    drift = 0;
    update();
    resize();
  });
  location.value = site;
  location.addEventListener('change', () => {
    window.location.search = location.value === 'river' ? '' : '?site=' + location.value;
  });
  renderer.domElement.addEventListener('pointerdown', event => {
    renderer.domElement.setPointerCapture(event.pointerId);
    pending = event.clientX;
  });
  renderer.domElement.addEventListener('pointermove', event => {
    if (pending === null) return;
    const delta = event.clientX - pending;
    pending = event.clientX;
    drift = THREE.MathUtils.clamp(drift - delta * 0.0013, -0.42, 0.42);
    update();
  });
  renderer.domElement.addEventListener('lostpointercapture', () => { pending = null; });
  window.addEventListener('resize', resize);
  update();
  resize();
  await splat.initialized;
  const index = await fetch('./capture/scans.json');
  const available = index.ok ? await index.json() : [site];
  for (const option of location.options) {
    option.disabled = !available.includes(option.value);
    option.hidden = option.disabled;
  }
  location.disabled = available.length < 2;
  slider.disabled = false;
  const sources = new Set(frames.map(frame => frame.source));
  const coverage = sources.size > 1 ? ' from ' + sources.size + ' captures' : '';
  message.textContent = frames.length + ' registered camera positions' + coverage
    + '. Drag the view sideways to see parallax.';
  renderUntil = performance.now() + 1000;
  renderer.setAnimationLoop(now => {
    if (now < renderUntil) renderer.render(scene, camera);
  });
}
