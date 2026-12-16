import * as T from 'three';
import { look as fogWalkLook } from './fog-walk/look.js';
import { createPost } from './fog-walk/post.js';
import { fogEnvironment } from './fog-walk/fog-environment.js';

// The fog walk (fog-walk/look.js) is Greywater's canonical look. The Outskirts renders through the same
// values, post chain and fog-dome light; this module adapts them to a world with terrain, interiors and a
// day/night clock. Tune in the fog walk first; the Outskirts follows.
export const look = structuredClone(fogWalkLook);

// The fog walk hazes its own materials (dusty-daylight hazeMaterial). The Outskirts has hundreds of stock
// materials, so the same height fog replaces three's fog chunk instead: a soft clear radius around the eye,
// a base density, and a ground belt measured from the player's feet so hills and valleys stay consistent.
// HazeFog rides on three's linear-fog uniforms: fogNear = base density, fogFar = ground-belt density.
let installed = false;
export function installHazeFog(clear = look.fog.clear) {
  if (installed) return;
  installed = true;
  T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
    varying float vFogDepth;
    varying vec3 vFogWorld;
  #endif`;
  T.ShaderChunk.fog_vertex = `#ifdef USE_FOG
    vFogDepth = - mvPosition.z;
    vFogWorld = cameraPosition + mvPosition.xyz * mat3( viewMatrix );
  #endif`;
  T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor;
    varying float vFogDepth;
    varying vec3 vFogWorld;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear;
      uniform float fogFar;
    #endif
  #endif`;
  T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float hazeDistance = length( vFogWorld - cameraPosition );
      float hazeTravel = hazeDistance - ${clear.toFixed(3)} * ( 1.0 - exp( - hazeDistance / ${clear.toFixed(3)} ) );
      float hazeMean = ( vFogWorld.y - cameraPosition.y ) * 0.5 + 1.7;
      float hazeBelt = exp( - max( hazeMean + 0.6, 0.0 ) * 0.23 );
      float hazeLayer = 1.0 + 0.15 * sin( vFogWorld.z * 0.09 + vFogWorld.x * 0.07 );
      float fogFactor = 1.0 - exp( - hazeTravel * ( fogNear + fogFar * hazeBelt * hazeLayer ) );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif`;
}

export class HazeFog extends T.Fog {
  constructor(color) {
    super(color, 0, 0);
    this.base = look.fog.density;
    this.ground = look.fog.groundDensity;
    this.thickness = 1;
    this.sync();
  }
  // Districts and weather scale the canonical fog; they never replace it.
  sync() {
    this.near = this.base * look.fog.scale * this.thickness;
    this.far = this.ground * look.fog.scale * this.thickness;
  }
}

const sunVector = (elevation, azimuth) => new T.Vector3().setFromSphericalCoords(1,
  T.MathUtils.degToRad(90 - elevation), T.MathUtils.degToRad(azimuth));

// Renderer, IBL and post for the Outskirts. Returns hooks the game loop drives each frame.
export function canonicalFrame(renderer, scene, camera, { sun, fill }) {
  installHazeFog();
  renderer.toneMapping = T[look.renderer.toneMapping + 'ToneMapping'];
  renderer.toneMappingExposure = look.renderer.exposure;
  const mist = new T.Color(look.fog.color);
  const environment = fogEnvironment(renderer, {
    color: mist, zenith: look.environment.zenith, ground: look.environment.ground, glow: look.environment.glow,
    sunDirection: sunVector(look.sun.elevation, look.sun.azimuth),
  });
  scene.environment = environment.texture;
  scene.environmentIntensity = look.environment.intensity;
  scene.fog = new HazeFog(mist.clone());
  scene.background = scene.fog.color;
  sun.color.set(look.sun.color);
  sun.intensity = look.sun.intensity;
  sun.position.copy(sunVector(look.sun.elevation, look.sun.azimuth).multiplyScalar(80));
  fill.intensity = look.fill.intensity;
  // Software rasterisers (SwiftShader, llvmpipe) can't afford GTAO; everything else about the look holds.
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const software=info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  if (software) look.ao.enabled = false;
  const post = createPost(renderer, scene, camera, look,software?0:4);
  const size = new T.Vector2();
  return {
    mist, environment, post,
    resize() {
      renderer.getDrawingBufferSize(size);
      post.setSize(size.x, size.y);
    },
    render() { post.render(); },
  };
}

// 1 by day, 0 at night. Dusk runs 18:30–21:00, dawn 05:00–07:30. Night is meant to be close to black.
export function daylightAt(hours) {
  const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return ramp(5, 7.5, hours) * (1 - ramp(18.5, 21, hours));
}
export const nightFog = new T.Color('#040506');
