// SPDX-License-Identifier: MIT
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export const hazeGLSL = `
  uniform vec2 hazeDensity;
  uniform vec4 clearBand;
  uniform vec2 hazeShape;
  uniform float hazeDatum;
  uniform float surfaceDamp;
  float transmission(vec3 world) {
    vec3 ray = world - cameraPosition;
    float distanceToEye = length(ray);
    // hazeShape.x: a soft clear zone around the eye. Past it the fog is as dense as before, but
    // the first few metres keep their own darks instead of a uniform grey veil.
    float clear = max(hazeShape.x, 0.001);
    float travelled = distanceToEye - clear * (1.0 - exp(-distanceToEye / clear));
    float meanHeight = (world.y + cameraPosition.y) * 0.5 - hazeDatum;
    float belt = exp(-max(meanHeight + 0.6, 0.0) * 0.23);
    float layer = 1.0 + 0.15 * sin(world.z * 0.09 + world.x * 0.07);
    float street = smoothstep(clearBand.z, clearBand.w, dot(clearBand.xy,world.xz));
    return exp(-travelled * (hazeDensity.x + hazeDensity.y * belt * layer) * mix(1.0, 0.68, street) * hazeShape.y);
  }
`;

// One set of haze uniforms can be shared by every material, so a look-dev panel tunes them all at once.
export function hazeUniforms({ color=0xb6b7ae, density=0.009, groundDensity=0.034, clearBand=[0,0,1,2],
  clear=0.001, scale=1, damp=0 } = {}) {
  return {
    mistColor: { value: new THREE.Color(color) },
    hazeDensity: { value: new THREE.Vector2(density,groundDensity) },
    clearBand: { value: new THREE.Vector4(...clearBand) },
    hazeShape: { value: new THREE.Vector2(clear,scale) },
    hazeDatum: { value: 0 },
    // Not part of the fog: how damp the hazed surfaces read (0 dry, 1 soaked). Surface snippets may use it.
    surfaceDamp: { value: damp },
  };
}

export function hazeMaterial(material, surface = '', { uniforms, roughness = '', ...options } = {}) {
  const haze = uniforms ?? hazeUniforms(options);
  material.fog = false;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, haze);
    // three ignores material.envMapIntensity when the light comes from scene.environment (it uses
    // scene.environmentIntensity alone). Honour it as a per-material scale on top of the scene value.
    shader.uniforms.envScale = { get value() { return material.envMapIntensity ?? 1; } };
    shader.vertexShader = 'varying vec3 vMistWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      vec4 world = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        world = instanceMatrix * world;
      #endif
      vMistWorld = (modelMatrix * world).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader = `varying vec3 vMistWorld; uniform vec3 mistColor; uniform float envScale; ${hazeGLSL}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${surface}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${roughness}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          iblIrradiance *= envScale;
          radiance *= envScale;
        #endif`)
      .replace('#include <opaque_fragment>', `
        outgoingLight = mix(mistColor, outgoingLight, transmission(vMistWorld));
        #include <opaque_fragment>
      `);
  };
  material.customProgramCacheKey = () => surface + roughness;
  return material;
}

export async function daylight(scene, { hdri, color = 0xb8b7ae, seed = 22, environmentIntensity = 0.75, smoke = 0,
  sunIntensity = 1.12, sunColor = 0xffeed4, sunElevation = 59, sunAzimuth = 143, shadowRadius = 3.4,
  fillIntensity = 0.70, toneMapping = THREE.ACESFilmicToneMapping, exposure = 1.02 } = {}) {
  const previousEnvironment = scene.environment;
  const previousIntensity = scene.environmentIntensity;
  const previousBackground = scene.background;
  const environment = await new RGBELoader().loadAsync(hdri);
  environment.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = environment;
  scene.environmentIntensity = environmentIntensity;

  const sky = new THREE.Mesh(new THREE.SphereGeometry(390, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, smoke: { value: smoke } },
    vertexShader: `varying vec3 ray; void main() {
      ray = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
    }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 color;
      uniform float time, smoke;

      float grit(vec2 p) {
        vec2 cell=floor(p), f=fract(p);
        f=f*f*(3.0-2.0*f);
        vec2 seed=vec2(41.43,289.17);
        return mix(mix(fract(sin(dot(cell,seed))*15476.31),fract(sin(dot(cell+vec2(1,0),seed))*15476.31),f.x),
          mix(fract(sin(dot(cell+vec2(0,1),seed))*15476.31),fract(sin(dot(cell+1.0,seed))*15476.31),f.x),f.y);
      }
      float cloud(vec2 p) {
        return 0.55*grit(p)+0.27*grit(p*2.13+vec2(7.3,2.7))+0.13*grit(p*4.81-vec2(3.6,1.1));
      }
      void main() {
        vec3 d=normalize(ray);
        float lift=smoothstep(0.0,0.71,d.y);
        vec2 farField=d.xz/(max(0.0,d.y)+0.55);
        float cover=cloud(farField*3.9)*0.17;
        vec3 skyColor=mix(color,color*vec3(0.67,0.71,0.75)*(0.92+cover),lift);
        if (smoke>0.0 && d.x>0.0 && d.y>0.0) {
          float x=atan(d.z,d.x)-0.06;
          float h=d.y;
          vec2 shear=vec2((x-0.55*h)*3.2,(h-0.24)*3.0);
          float spin=-1.5*length(shear)+h*1.9+time*0.016;
          vec2 curl=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*shear;
          float strata=cloud(curl*4.1+vec2(time*0.028,-time*0.041));
          float folds=cloud(curl*6.8+vec2(19.7,40.0)+strata*2.25);
          float edges=exp(-dot(shear*vec2(1.1,1.2),shear*vec2(1.1,1.2))*2.35);
          float lowVeil=smoothstep(0.015,0.25,h)*(1.0-smoothstep(0.49,0.67,h));
          float ash=edges*lowVeil*smoothstep(0.25,0.83,strata*0.78+folds*0.39);
          skyColor=mix(skyColor,color*vec3(0.40,0.42,0.43),ash*smoke);
        }
        gl_FragColor=vec4(skyColor,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  const background = new THREE.Color(color);
  scene.background = background;

  const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -39;
  sun.shadow.camera.right = sun.shadow.camera.top = 39;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 125;
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = shadowRadius;
  sun.shadow.blurSamples = 12;
  sun.shadow.autoUpdate = false;
  const fill = new THREE.HemisphereLight(0xd1d7dc, 0x565045, fillIntensity);
  scene.add(sun, sun.target, fill);

  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const coordinates = Float32Array.from({ length: 255 }, (_, i) => random() * (i % 3 === 1 ? 9 : 36));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(coordinates, 3));
  const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { eye: { value: new THREE.Vector3() }, time: { value: 0 } },
    vertexShader: `uniform vec3 eye; uniform float time; varying float fade; void main(){
      vec3 local = mod(position + vec3(time*0.13,time*0.035,time*0.04) - eye, vec3(36.,9.,36.)) - vec3(18.,4.5,18.);
      vec4 view = viewMatrix * vec4(eye+local,1.0);
      gl_Position = projectionMatrix * view;
      gl_PointSize = clamp(4.5 / max(0.6, -view.z), 1., 3.);
      fade = (1.-smoothstep(4.,18.,length(local))) * smoothstep(0.3,2.0,-view.z);
    }`,
    fragmentShader: `varying float fade; void main() {
      gl_FragColor = vec4(0.81,0.78,0.70, (1.0-smoothstep(0.13,0.5,length(gl_PointCoord-0.5)))*fade*0.22);
    }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  const shadowCenter = new THREE.Vector3(Infinity, 0, Infinity);
  // Sun direction from elevation/azimuth in degrees; the default reproduces the old (-23, 57, 30) offset.
  const sunOffset = new THREE.Vector3();
  const aim = { elevation: sunElevation, azimuth: sunAzimuth };
  const placeSun = () => {
    sunOffset.setFromSphericalCoords(68, THREE.MathUtils.degToRad(90 - aim.elevation), THREE.MathUtils.degToRad(aim.azimuth - 180));
    sun.target.position.copy(shadowCenter);
    sun.position.copy(shadowCenter).add(sunOffset);
    sun.shadow.needsUpdate = true;
  };
  return {
    sun, fill, sky, dust, environment, aim,
    sunDirection() {
      return new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - aim.elevation),
        THREE.MathUtils.degToRad(aim.azimuth - 180));
    },
    aimSun(elevation = aim.elevation, azimuth = aim.azimuth) {
      aim.elevation = elevation;
      aim.azimuth = azimuth;
      if (Number.isFinite(shadowCenter.x)) placeSun();
    },
    configure(renderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = toneMapping;
      renderer.toneMappingExposure = exposure;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    },
    update(eye, time) {
      sky.position.copy(eye);
      sky.material.uniforms.time.value = time;
      dust.material.uniforms.eye.value.copy(eye);
      dust.material.uniforms.time.value = time;
      if (Math.abs(eye.x - shadowCenter.x) > 13 || Math.abs(eye.z - shadowCenter.z) > 13) {
        shadowCenter.set(Math.round(eye.x / 12) * 12, 2, Math.round(eye.z / 12) * 12);
        placeSun();
      }
    },
    dispose() {
      scene.remove(sky, sun, sun.target, fill, dust);
      if (scene.environment===environment) {
        scene.environment=previousEnvironment;
        scene.environmentIntensity=previousIntensity;
      }
      if (scene.background===background) scene.background=previousBackground;
      environment.dispose();
      sun.shadow.dispose();
      for(const object of [sky,dust]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    },
  };
}

export function attach(scene, options) {
  let result, disposed=false, elapsed=0;
  const ready=daylight(scene, options).then(lighting=>{
    if (disposed) lighting.dispose();
    else result=lighting;
    return lighting;
  });
  return {
    ready,
    update(dt, eye) { elapsed+=dt; if (eye) result?.update(eye, elapsed); },
    dispose() {
      disposed=true;
      result?.dispose();
      result=undefined;
    },
  };
}
