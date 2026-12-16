import * as THREE from 'three';

// Image-based light for dense fog. Inside a fog bank every horizontal view converges on the fog's own
// in-scattered colour, so the environment is a dome whose horizon is the fog colour, a little brighter
// overhead, dim below, with a broad glow where the sun sits behind the fog. A surface then reads as its
// albedo times the fog, which is what keeps walls and posts consistent with the veil around them.
// Swap back to a photographed HDRI with look.environment.source = 'hdri'.
export function fogEnvironment(renderer, { color, zenith = 1.3, ground = 0.32, glow = 0.55, sunDirection }) {
  const scene = new THREE.Scene();
  const uniforms = {
    horizon: { value: new THREE.Color(color) },
    zenithGain: { value: zenith }, groundGain: { value: ground }, glowGain: { value: glow },
    sun: { value: sunDirection.clone().normalize() },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `varying vec3 ray; void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 horizon, sun;
      uniform float zenithGain, groundGain, glowGain;
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        float up = smoothstep(0.0, 0.95, d.y);
        float down = smoothstep(0.02, -0.35, d.y);
        vec3 c = horizon * mix(mix(1.0, zenithGain, up), groundGain, down);
        float toward = max(dot(d, sun), 0.0);
        c *= 1.0 + glowGain * (pow(toward, 6.0) * 0.8 + pow(toward, 1.5) * 0.25) * (1.0 - down);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target = null;
  const bake = () => {
    target?.dispose();
    target = pmrem.fromScene(scene, 0, 0.1, 20);
    return target.texture;
  };
  return {
    uniforms,
    texture: bake(),
    rebake() { this.texture = bake(); return this.texture; },
    dispose() { target?.dispose(); pmrem.dispose(); dome.geometry.dispose(); dome.material.dispose(); },
  };
}
