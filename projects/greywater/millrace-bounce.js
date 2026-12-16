import * as T from 'three';
import { hazeGLSL } from '../../parts/midwest-town/dusty-daylight.js';
import { haze } from './fog-walk/river.js';

const radius = 5;
const divisions = 24;
export const millraceBounceLayer = 3;
const rays = Array.from({ length: 12 }, (_, i) => {
  const y = Math.sqrt((i + .5) / 12), a = i * 2.399963;
  const r = Math.sqrt(1 - y * y);
  return new T.Vector3(r * Math.cos(a), y, r * Math.sin(a));
});

// Bake one diffuse bounce from the outdoor breaker lamp into the ground around its approach.
export function* bakeMillraceBounce(root, floor, lamp, light) {
  root.updateWorldMatrix(true, true);
  const nearby = new T.Box3().setFromCenterAndSize(light.position, new T.Vector3(14, 8, 14));
  const bounds = new T.Box3(), occluders = [];
  root.traverseVisible(object => {
    if (!object.isMesh || object.isInstancedMesh || object === lamp || Array.isArray(object.material) ||
        object.material.transparent || (object.geometry.index?.count ?? object.geometry.attributes.position.count) > 9000) return;
    if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
    bounds.copy(object.geometry.boundingBox).applyMatrix4(object.matrixWorld);
    if (bounds.intersectsBox(nearby)) occluders.push(object);
  });
  const geometry = new T.PlaneGeometry(radius * 2, radius * 2, divisions, divisions).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const caster = new T.Raycaster(), hits = [];
  const origin = new T.Vector3(), normal = new T.Vector3(), toLamp = new T.Vector3();
  const bounced = new T.Color(), normalMatrix = new T.Matrix3();
  for (let i = 0; i < position.count; i++) {
    if (i && i % 4 === 0) yield;
    const dx = position.getX(i), dz = position.getZ(i), falloff = 1 - T.MathUtils.smoothstep(Math.hypot(dx, dz), 2.4, radius);
    const x = light.position.x + dx, z = light.position.z + dz;
    const y = floor(x, z);
    // The exterior paving ribbons sit 2.8 cm above the walkable datum.
    position.setXYZ(i, x, y + .045, z);
    if (falloff === 0) continue;
    origin.set(x, y + .065, z);
    bounced.setRGB(0, 0, 0);
    for (const ray of rays) {
      caster.set(origin, ray);
      caster.far = 4.5;
      hits.length = 0;
      const hit = caster.intersectObjects(occluders, false, hits)[0];
      if (!hit?.face) continue;
      const albedo = hit.object.material.color;
      if (!albedo) continue;
      normal.copy(hit.face.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(hit.object.matrixWorld));
      toLamp.subVectors(light.position, hit.point);
      const distance = toLamp.length();
      if (distance < .06 || distance >= light.distance) continue;
      toLamp.multiplyScalar(1 / distance);
      const facing = normal.dot(toLamp);
      if (facing <= 0) continue;
      caster.ray.origin.copy(hit.point).addScaledVector(normal, .012);
      caster.ray.direction.copy(toLamp);
      caster.far = distance - .035;
      hits.length = 0;
      if (caster.intersectObjects(occluders, false, hits).length) continue;
      const energy = facing * (1 - T.MathUtils.smoothstep(distance, 3, light.distance)) /
        ((1 + distance * distance) * (1 + hit.distance * hit.distance));
      bounced.r += albedo.r * energy;
      bounced.g += albedo.g * energy;
      bounced.b += albedo.b * energy;
    }
    bounced.multiply(light.color).multiplyScalar(falloff * 1.6 / rays.length).toArray(colors, i * 3);
  }
  geometry.setAttribute('bounceColor', new T.BufferAttribute(colors, 3));
  const material = new T.ShaderMaterial({
    uniforms: haze,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      attribute vec3 bounceColor;
      varying vec3 bounce, world;
      void main() {
        bounce = bounceColor;
        world = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: `
      varying vec3 bounce, world;
      ${hazeGLSL}
      void main() {
        gl_FragColor = vec4(bounce, transmission(world));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const patch = new T.Mesh(geometry, material);
  patch.name = 'Millrace exterior lamp bounce';
  // Only the player camera enables this layer. Reflector cameras keep the default layer.
  patch.layers.set(millraceBounceLayer);
  return patch;
}
