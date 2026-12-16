import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// The crossing's frame: the scene renders once into a 4× MSAA half-float target, GTAO reads that target's
// depth (normals are rebuilt from depth, so there is no second scene pass), and one composite pass applies
// AO faded by the fog, tone mapping, a light grade, vignette and dither to the screen.
export function createPost(renderer, scene, camera, settings, samples=4) {
  const depthTexture = new THREE.DepthTexture(1, 1);
  depthTexture.type = THREE.UnsignedIntType;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, samples, depthTexture, colorSpace: THREE.LinearSRGBColorSpace,
  });

  const gtao = new GTAOPass(scene, camera, 1, 1);
  // r170 dereferences normalRenderTarget inside setGBuffer, so hand over the depth after construction.
  gtao.setGBuffer(depthTexture);
  gtao.normalRenderTarget.dispose();
  gtao.output = GTAOPass.OUTPUT.Off;
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });

  const composite = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: target.texture }, tDepth: { value: depthTexture }, tAO: { value: gtao.gtaoMap },
      cameraNear: { value: camera.near }, cameraFar: { value: camera.far },
      aoIntensity: { value: 1 }, aoFade: { value: 0.03 }, aoClear: { value: 0 },
      vignette: { value: 0.2 }, contrast: { value: 1 }, saturation: { value: 1 }, aspect: { value: 1 },
      visor: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      #include <packing>
      uniform sampler2D tColor, tDepth, tAO;
      uniform float cameraNear, cameraFar, aoIntensity, aoFade, aoClear, vignette, contrast, saturation, aspect, visor;
      varying vec2 vUv;
      void main() {
        vec2 sceneUV = vUv;
        if (visor > .5) {
          vec2 centre = vUv * 2.0 - 1.0;
          float radius = dot(centre, centre * vec2(1.0, .72));
          sceneUV = 0.5 + 0.5 * centre * (1.0 - .084 * radius);
        }
        vec4 color = texture2D(tColor, sceneUV);
        float depth = texture2D(tDepth, sceneUV).x;
        float distanceToEye = -perspectiveDepthToViewZ(depth, cameraNear, cameraFar);
        // Occlusion happens at the surface, so the fog in front of it veils the darkening too.
        float veil = exp(-max(distanceToEye - aoClear, 0.0) * aoFade) * step(depth, 0.99999);
        float ao = texture2D(tAO, sceneUV).r;
        color.rgb *= mix(1.0, ao, aoIntensity * veil);
        gl_FragColor = vec4(color.rgb, 1.0);
        #include <tonemapping_fragment>
        vec3 graded = gl_FragColor.rgb;
        float luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
        graded = mix(vec3(luma), graded, saturation);
        graded = 0.18 * pow(max(graded, 0.0) / 0.18, vec3(contrast));
        vec2 centred = (vUv - 0.5) * vec2(aspect, 1.0);
        graded *= 1.0 - vignette * smoothstep(0.25, 1.05, length(centred));
        if (visor > .5) {
          float seal = smoothstep(.88, 1.30, length((vUv * 2.0 - 1.0) * vec2(.86, 1.03)));
          graded *= vec3(.95, 1.0, .97) * (1.0 - seal * .49);
        }
        gl_FragColor.rgb = graded;
        #include <colorspace_fragment>
        // Fog is all soft gradients: a half-step of noise keeps the 8-bit output from banding.
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor.rgb += (noise - 0.5) / 255.0;
      }`,
    depthTest: false, depthWrite: false,
  }));
  const uniforms = composite.material.uniforms;

  function apply() {
    const { ao, grade, fog } = settings;
    gtao.updateGtaoMaterial({ radius: ao.radius, distanceFallOff: ao.distanceFalloff, thickness: 1, scale: 1, samples: 12 });
    uniforms.aoIntensity.value = ao.enabled ? ao.intensity : 0;
    uniforms.aoFade.value = ao.fadeDensity;
    uniforms.aoClear.value = fog.clear;
    uniforms.vignette.value = grade.vignette;
    uniforms.contrast.value = grade.contrast;
    uniforms.saturation.value = grade.saturation;
  }
  apply();

  return {
    target, gtao, apply,
    setVisor(enabled) { uniforms.visor.value = Number(enabled); },
    setSize(width, height) {
      target.setSize(width, height);
      gtao.setSize(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2)));
      uniforms.aspect.value = width / height;
    },
    render() {
      uniforms.cameraNear.value=camera.near;
      uniforms.cameraFar.value=camera.far;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      if (settings.ao.enabled) gtao.render(renderer, null, target);
      renderer.setRenderTarget(null);
      composite.render(renderer);
    },
  };
}
