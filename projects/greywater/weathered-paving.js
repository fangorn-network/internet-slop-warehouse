// World-space damage stays registered as sidewalk meshes stream or change LOD.
export function weatheredPaving(material) {
  const compile=material.onBeforeCompile;
  const cacheKey=material.customProgramCacheKey();
  material.roughness=1;
  material.metalness=0;
  material.onBeforeCompile=shader=>{
    compile(shader);
    shader.vertexShader='varying vec2 pavingWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\npavingWorld=(modelMatrix*vec4(position,1.0)).xz;');
    shader.fragmentShader=`
      varying vec2 pavingWorld;
      float pavingHash(vec2 tile) {
        return fract(sin(dot(tile,vec2(23.71,61.27)))*43758.5453);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 pavingAxis=mat2(.976,-.218,.218,.976)*pavingWorld;
      vec2 slab=pavingAxis/vec2(1.83,2.31);
      float stepId=floor(slab.x+.5);
      float shift=pavingHash(vec2(stepId,3.))*2.;
      float fault=fract(slab.x+.5)-.5;
      fault+=.019*sin(slab.y*19.+shift*6.)+.009*sin(slab.y*67.);
      float reach=1.-smoothstep(.27,.48,abs(fract(slab.y+shift)-.5));
      float fractured=step(.35,pavingHash(vec2(stepId,floor(slab.y+shift))));
      float widening=.006+.014*smoothstep(.12,.89,.5+.5*sin(slab.y*22.+shift));
      float wear=1.-smoothstep(widening,widening+max(.004,fwidth(fault)),abs(fault));
      float crack=fractured*reach*wear;
      float spall=fractured*reach*(1.-smoothstep(.024,.069,abs(fault)))
        *smoothstep(.44,.78,.5+.5*sin(slab.y*32.+shift));
      float stone=.5+.5*sin(pavingAxis.x*93.+sin(pavingAxis.y*61.))*sin(pavingAxis.y*121.);
      float grain=mix(stone,.5,smoothstep(.012,.038,length(fwidth(pavingAxis))));
      float mottling=.5+.5*sin(pavingAxis.x*3.17+sin(pavingAxis.y*1.88))*cos(pavingAxis.y*2.7);
      diffuseColor.rgb*=.85+.19*mottling+.27*(grain-.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.191,.180,.154),spall*.45);
      diffuseColor.rgb*=1.-crack*.61;
      float pavingHeight=(grain-.5)*.0025-crack*.009-spall*.006;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = max(roughnessFactor, 0.95);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 pavingDx=dFdx(-vViewPosition),pavingDy=dFdy(-vViewPosition);
      vec3 sideX=cross(pavingDy,normal),sideY=cross(normal,pavingDx);
      float denom=dot(pavingDx,sideX);
      vec3 relief=sign(denom)*(dFdx(pavingHeight)*sideX+dFdy(pavingHeight)*sideY);
      normal=normalize(max(.000001,abs(denom))*normal-relief);
    `).replace('#include <lights_physical_fragment>',`
      #include <lights_physical_fragment>
      material.specularColor *= 0.53;
    `);
  };
  material.customProgramCacheKey=()=>cacheKey+'|weathered-paving';
  return material;
}
