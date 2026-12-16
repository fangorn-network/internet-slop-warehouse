import * as THREE from 'three';
import GUI from 'three/addons/libs/lil-gui.module.min.js';

// Look-dev panel (F9 or ?debug=1). It edits `look` in place, so "Copy config JSON" yields a drop-in look.js.
export function openLookPanel({ renderer, scene, lighting, post, look, frames, environments, haze, invalidate }) {
  const gui = new GUI({ title: 'Greywater look · F9' });
  gui.domElement.style.zIndex = 20;
  const changed = fn => value => { fn(value); invalidate(); };

  const r = gui.addFolder('Renderer');
  r.add(look.renderer, 'toneMapping', ['AgX', 'ACESFilmic', 'Neutral', 'Reinhard', 'No']).onChange(changed(mode => {
    renderer.toneMapping = THREE[mode + 'ToneMapping'];
  }));
  r.add(look.renderer, 'exposure', 0.3, 2.5, 0.01).onChange(changed(v => { renderer.toneMappingExposure = v; }));
  r.add(look.renderer, 'pixelRatio', 0.75, 2, 0.05).name('max pixel ratio')
    .onFinishChange(() => window.dispatchEvent(new Event('look-resize')));
  r.add(frames, 'continuous').name('render every frame (FPS test)').onChange(invalidate);

  const e = gui.addFolder('Environment (IBL)');
  const rebake = () => {
    const u = environments.fog.uniforms;
    u.horizon.value.copy(haze.mistColor.value);
    u.zenithGain.value = look.environment.zenith;
    u.groundGain.value = look.environment.ground;
    u.glowGain.value = look.environment.glow;
    u.sun.value.copy(lighting.sunDirection());
    environments.fog.rebake();
    environments.apply();
  };
  e.add(look.environment, 'source', ['fog', 'hdri']).name('source (fog dome / HDRI)').onChange(changed(() => environments.apply()));
  e.add(look.environment, 'zenith', 0.5, 3, 0.01).name('fog dome zenith').onFinishChange(changed(rebake));
  e.add(look.environment, 'ground', 0, 1, 0.01).name('fog dome ground').onFinishChange(changed(rebake));
  e.add(look.environment, 'glow', 0, 3, 0.01).name('fog dome sun glow').onFinishChange(changed(rebake));
  e.add(look.environment, 'intensity', 0, 3, 0.01).onChange(changed(v => { scene.environmentIntensity = v; }));
  e.add(look.environment, 'rotation', -180, 180, 1).name('rotation°').onChange(changed(v => {
    scene.environmentRotation.y = THREE.MathUtils.degToRad(v);
  }));

  const s = gui.addFolder('Sun / key');
  s.add(look.sun, 'intensity', 0, 4, 0.01).onChange(changed(v => { lighting.sun.intensity = v; }));
  s.addColor(look.sun, 'color').onChange(changed(v => { lighting.sun.color.set(v); }));
  s.add(look.sun, 'elevation', 2, 89, 1).onChange(changed(v => lighting.aimSun(v, look.sun.azimuth))).onFinishChange(rebake);
  s.add(look.sun, 'azimuth', 0, 360, 1).onChange(changed(v => lighting.aimSun(look.sun.elevation, v))).onFinishChange(rebake);
  s.add(look.sun, 'shadowRadius', 0, 20, 0.1).name('shadow softness').onChange(changed(v => {
    lighting.sun.shadow.radius = v;
    lighting.sun.shadow.needsUpdate = true;
  }));
  s.add(look.fill, 'intensity', 0, 1.5, 0.01).name('hemisphere fill').onChange(changed(v => { lighting.fill.intensity = v; }));

  const f = gui.addFolder('Fog');
  f.addColor(look.fog, 'color').onChange(changed(v => {
    haze.mistColor.value.set(v);
    lighting.sky.material.uniforms.color.value.set(v);
    if (scene.background?.isColor) scene.background.set(v);
  })).onFinishChange(rebake);
  f.add(look.fog, 'density', 0, 0.04, 0.0005).name('base density').onChange(changed(v => { haze.hazeDensity.value.x = v; }));
  f.add(look.fog, 'groundDensity', 0, 0.1, 0.001).name('ground density').onChange(changed(v => { haze.hazeDensity.value.y = v; }));
  f.add(look.fog, 'clear', 0.001, 20, 0.1).name('clear radius m').onChange(changed(v => {
    haze.hazeShape.value.x = v;
    post.apply();
  }));
  f.add(look.fog, 'scale', 0, 3, 0.01).name('density scale').onChange(changed(v => { haze.hazeShape.value.y = v; }));
  f.add(look.surface, 'damp', 0, 1, 0.01).name('surface damp').onChange(changed(v => { haze.surfaceDamp.value = v; }));

  const a = gui.addFolder('Ambient occlusion (GTAO)');
  for (const [key, min, max, step] of [['intensity', 0, 2, 0.01], ['radius', 0.05, 3, 0.01],
    ['distanceFalloff', 0, 1, 0.01], ['fadeDensity', 0, 0.1, 0.001]]) {
    a.add(look.ao, key, min, max, step).onChange(changed(() => post.apply()));
  }
  a.add(look.ao, 'enabled').onChange(changed(() => post.apply()));

  const g = gui.addFolder('Grade');
  g.add(look.grade, 'vignette', 0, 0.8, 0.01).onChange(changed(() => post.apply()));
  g.add(look.grade, 'contrast', 0.7, 1.4, 0.01).onChange(changed(() => post.apply()));
  g.add(look.grade, 'saturation', 0, 1.5, 0.01).onChange(changed(() => post.apply()));

  const stats = { fps: '–', calls: 0, triangles: 0, programs: 0 };
  const st = gui.addFolder('Frame');
  for (const key of Object.keys(stats)) st.add(stats, key).disable().listen();
  let last = performance.now(), count = frames.rendered;
  const timer = setInterval(() => {
    const now = performance.now();
    stats.fps = ((frames.rendered - count) * 1000 / (now - last)).toFixed(1) + (frames.continuous ? '' : ' (on demand)');
    last = now;
    count = frames.rendered;
    stats.calls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    stats.programs = renderer.info.programs?.length ?? 0;
  }, 500);

  gui.add({
    async copy() {
      const json = JSON.stringify(look, null, 2);
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        window.prompt('Copy the look config', json);
      }
      console.info(json);
    },
  }, 'copy').name('Copy config JSON');

  return {
    toggle() { gui.show(gui._hidden); },
    dispose() { clearInterval(timer); gui.destroy(); },
  };
}
