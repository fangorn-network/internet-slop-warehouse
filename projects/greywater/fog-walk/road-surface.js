import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mistMaterial } from './river.js';
import { deckFailures } from './deck-condition.js';
import { roadDecals } from '../../../parts/midwest-town/road-decals.js';

const bounds = { x: -169, z: -35, width: 145, depth: 101 };

const roadStart=-199;
const nearDamageBounds={x:roadStart,z:-23,width:327,depth:84};
const farDamageBounds={x:120,z:-21,width:405,depth:37};

function roadLayout(model) {
  const count=2048;
  const data=new Float32Array(count*4);
  for(let i=0;i<count;i++) {
    const x=THREE.MathUtils.lerp(model.roadStart,model.roadEnd,i/(count-1));
    const [north,south]=model.roadEdges(x);
    const paint=1-THREE.MathUtils.smoothstep(x,-132,-126)*(1-THREE.MathUtils.smoothstep(x,-84,-78));
    data.set([north,south,paint,1],i*4);
  }
  const map=new THREE.DataTexture(data,count,1,THREE.RGBAFormat,THREE.FloatType);
  map.needsUpdate=true;
  return map;
}

function localDamage(model, crossRoads) {
  const seams=[
    [-173,-5.25,38.11,1.16,.21],[-160,8.51,42.4,-.72,.26],[-153,-11.34,1.9,20.4,.22],
    [-134,-10.89,-.81,22.1,.28],[-120,-15.0,12.2,11.9,.19],[-114,3.62,13.4,10.9,.23],
    [-105.2,10.8,29.4,-.97,.17],[-92,-13.28,1.14,16.92,.24],[-81.8,-8.81,19.3,.79,.20],
    [-68.3,-12.45,3.2,21.36,.23],[-51.3,6.2,21.17,-.83,.18],
    [-30.2,-8.35,30.15,1.21,.26],[-29.25,-5.3,17.7,.53,.15],[-25.7,2.91,25.1,-1.71,.18],
    [-9.7,-9.4,14.4,5.1,.23],[9,-9.4,19.3,2.1,.29],[12.21,-5.22,5.6,6.97,.18],
    [7.1,3.36,14.6,4.13,.24],[16.8,-9.34,4.1,7.4,.19],[20.3,-6.01,13.3,2.09,.17],
    [25.8,-1.1,15.6,6.2,.19],[36.6,-8.4,19.7,2.82,.15],[51.8,-8.72,2.1,9.3,.23],
    [43.8,2.3,12.8,3.29,.24],[73.1,-6.81,18.84,2.6,.17],[92.2,1.3,19.0,6.7,.18],
  ];
  const pits=deckFailures.map(([x,z,l,w])=>[x,z,l,w,true]);
  const patches=[
    [-166,10.64,2.17,.81],[-152,-11.66,2.22,1.08],[-137,1.87,1.33,1.01],[-117,8.47,3.19,.63],
    [-98.9,-14.8,1.35,.71],[-84.24,4.83,1.96,.51],[-79,-11.7,3.27,.72],[-55.3,9.67,1.85,.61],
    [-26.23,-4.49,2.89,.62],[-22.61,6.18,1.44,.82],[-13.91,-7.72,2.38,.37],[-7.1,5.11,3.2,1.03],
    [4.2,-2.3,1.5,.42],[11.1,-7.4,2.1,.68],[20.4,5.84,2.6,.81],[24.1,-7.55,3.27,.68],
    [32.9,-4.58,1.2,.67],[39.17,7.8,1.88,.87],[76.6,-5.6,2.6,.42],[100.3,6.94,3.1,.61],
  ];
  // Use the bridge's repair distribution from one bank to the other. The hand-placed
  // seams above are extra wear at the intersection and bridge approaches.
  for(let x=roadStart+4,i=0;x<model.roadEnd-4;x+=15.7,i++) {
    const px=x+Math.sin(i*2.1)*2.48;
    const [north,south]=model.roadEdges(px);
    const z=THREE.MathUtils.lerp(north,south,0.13+(i%5)*0.15)+Math.sin(i*5.14)*.48;
    seams.push([px,z,1.8*Math.sin(i*4.3),2.7+(i%3)*1.13,.105+(i%3)*.047]);
    patches.push([px+4.4,Math.min(south-1.5,z+2.37),.38+(i%5)*.22,.29+(i%4)*.19]);
  }
  for (const [x,z,dx,dz] of crossRoads) {
    const length=Math.hypot(dx,dz);
    const ux=dx/length,uz=dz/length;
    for(let t=9;t<length-4;t+=13) {
      seams.push([x+ux*t-uz*3.7,z+uz*t+ux*3.7,uz*7.6+ux*.6,-ux*7.6+uz*.6,.14]);
      patches.push([x+ux*(t+3)+uz*2.5,z+uz*(t+3)-ux*2.5,.59,.74]);
    }
  }
  const design={seams,patches:[...patches,...pits],seed:597,resolution:4096};
  return [nearDamageBounds,farDamageBounds].map(extent=>roadDecals(extent,design));
}

function paintTexture(crosswalks, crossRoads) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1426;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / bounds.width, canvas.height / bounds.depth);
  ctx.translate(-bounds.x, -bounds.z);
  const stripe = (points, width, color = '#f0ede2') => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [index, [x, z]] of points.entries()) {
      if (index === 0) ctx.moveTo(x, z);
      else ctx.lineTo(x, z);
    }
    ctx.stroke();
  };
  for (const points of crosswalks) {
    const a = points[0];
    const b = points.at(-1);
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 1) continue;
    for (const offset of [-1.0, 1.0]) {
      stripe(points.map(([x, z]) => [x + dz * offset / length, z - dx * offset / length]), 0.21);
    }
  }
  stripe([[-91.6, -12.3], [-91.5, -5.0]], 0.36);
  stripe([[-115.3, 7.4], [-115.1, 14.3]], 0.36);
  for(const [x,z,dx,dz] of crossRoads) {
    const length=Math.hypot(dx,dz);
    for(const side of [-.135,.135]) {
      const nx=side*dz/length,nz=-side*dx/length;
      stripe([[x+nx,z+nz],[x+dx+nx,z+dz+nz]],.105,'#c6a969');
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createRoadSurface(scene, crosswalks, asphalt, model, offset) {
  const crossRoads=model.roads.slice(7,10).map(({line},i)=>{
    // The first painted segment begins beyond the crossing. Preserve the surveyed heading.
    const [x,z]=i===0 ? line.find(point=>point[1]>=25.9) : line[0];
    const [endX,endZ]=line.at(-1);
    return [x,z,endX-x,endZ-z];
  });
  const mirror = new Reflector(new THREE.PlaneGeometry(1, 1), {
    multisample: 0, textureWidth: 480, textureHeight: 288, clipBias: 0.001,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(-103, 4.13, 0).add(offset);
  mirror.updateMatrixWorld(true);
  mirror.visible = false;
  scene.add(mirror);
  const localFromWorld = mirror.matrixWorld.clone().invert();
  const placeholder = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  placeholder.needsUpdate = true;
  const [closeRepairs,farRepairs]=localDamage(model,crossRoads);
  const uniforms = {
    marks: { value: paintTexture(crosswalks,crossRoads) },
    closeRepairs: { value: closeRepairs },
    farRepairs: { value: farRepairs },
    laneLayout: { value: roadLayout(model) },
    layoutBounds: { value: new THREE.Vector2(model.roadStart,model.roadEnd-model.roadStart) },
    crossingOffset: { value: offset },
    closeDamageExtent: { value: new THREE.Vector4(nearDamageBounds.x,nearDamageBounds.z,nearDamageBounds.width,nearDamageBounds.depth) },
    farDamageExtent: { value: new THREE.Vector4(farDamageBounds.x,farDamageBounds.z,farDamageBounds.width,farDamageBounds.depth) },
    marksBounds: { value: new THREE.Vector4(bounds.x, bounds.z, bounds.width, bounds.depth) },
    reflection: { value: mirror.getRenderTarget().texture },
    reflectedFromWorld: { value: new THREE.Matrix4() },
    reflectionReady: { value: 0 },
    wetTime: { value: 0 },
  };
  const material = mistMaterial(new THREE.MeshStandardMaterial({ color: 0x86817a, roughness: 1, envMapIntensity: 0.9, ...asphalt, normalScale: new THREE.Vector2(0.32,0.32) }), `
    vec2 p = vMistWorld.xz-crossingOffset.xz;
    vec2 mapUV = (p - marksBounds.xy) / marksBounds.zw;
    float inside = step(0.0,mapUV.x)*step(mapUV.x,1.0)*step(0.0,mapUV.y)*step(mapUV.y,1.0);
    vec4 marksSample = texture2D(marks,clamp(mapUV,0.0,1.0));
    float layoutU=(p.x-layoutBounds.x)/layoutBounds.y;
    float sampleX=clamp(layoutU,0.0,1.0)*2047.0;
    float slot=floor(sampleX);
    vec4 lanes=mix(texture2D(laneLayout,vec2((slot+.5)/2048.0,.5)),
      texture2D(laneLayout,vec2((slot+1.5)/2048.0,.5)),fract(sampleX));
    float axis=(lanes.x+lanes.y)*0.5;
    float offset=p.y-axis;
    float width=(lanes.y-lanes.x)*0.5;
    float lanePaint=lanes.z*step(0.0,layoutU)*step(layoutU,1.0)*step(lanes.x,p.y)*step(p.y,lanes.y);
    vec2 closeUv=(p-closeDamageExtent.xy)/closeDamageExtent.zw;
    vec2 farUv=(p-farDamageExtent.xy)/farDamageExtent.zw;
    float tile=smoothstep(121.0,127.0,p.x);
    vec2 detailUv=mix(closeUv,farUv,step(0.5,tile));
    vec4 damage=mix(texture2D(closeRepairs,clamp(closeUv,0.0,1.0)),
      texture2D(farRepairs,clamp(farUv,0.0,1.0)),tile);
    float nearDamage=step(0.0,detailUv.x)*step(detailUv.x,1.0)*step(0.0,detailUv.y)*step(detailUv.y,1.0)*damage.a;
    float aa = max(0.009, fwidth(p.y)*0.51);
    float center = 1.0-smoothstep(0.052-aa,0.052+aa,min(abs(offset+0.135),abs(offset-0.135)));
    float stripe = 1.0-smoothstep(0.057-aa,0.057+aa,abs(abs(offset)-width*0.392));
    float cadence = fract((p.x+5.2)/11.85);
    float lane = stripe * smoothstep(0.04,0.06,cadence)*(1.0-smoothstep(0.31,0.33,cadence));
    float edge = 1.0-smoothstep(0.059-aa,0.059+aa,abs(abs(offset)-width*0.805));
    float speckle = fract(sin(dot(floor(p*110.0),vec2(21.17,43.95)))*19592.89);
    float weather = 0.50 + 0.20*sin(p.x*0.29+p.y*0.17) + 0.20*cos(p.x*0.09-p.y*0.41);
    float pigment=texture2D(map,p*0.81).r;
    float breakup=0.72*sin(p.x*5.1+p.y*9.3)+0.28*sin(p.x*22.2-p.y*14.5);
    float paintWear=clamp(0.23 + weather*.49 + pigment*.29 + breakup*.16 - speckle*.17,0.07,0.69);
    vec2 coarseUV = mat2(0.79,-0.61,0.61,0.79) * p * 0.23;
    vec3 aggregate = mix(diffuseColor.rgb,texture2D(map,coarseUV).rgb*vec3(0.59,0.56,0.51),0.22 + weather*0.31);
    aggregate *= 0.87 + 0.21*weather;
    aggregate = mix(aggregate, marksSample.rgb*vec3(.39,.35,.29), marksSample.a*inside*paintWear*(1.0-nearDamage*0.72));
    float tire = 0.0;
    float tireWidth = 0.13 + 0.04*sin(p.x*0.51);
    for (int i=0;i<6;i++) {
      float id=float(i);
      float start=-143.0+id*48.2;
      float x=p.x-start;
      float y=sin(id*2.37)*4.72+sin(x*0.054+id*1.63)*1.31;
      float span=33.0+cos(id*3.32)*5.0;
      float track = (1.0-smoothstep(tireWidth*0.46,tireWidth+aa,min(abs(p.y-y),abs(p.y-y-1.45))));
      tire=max(tire,track*smoothstep(0.0,4.8,x)*(1.0-smoothstep(span-8.0,span,x)));
    }
    float roadGrime=(0.13+0.075*speckle)*(0.46+0.54*sin(p.x*0.17+p.y*0.89)*sin(p.y*0.81));
    float crossTar=(1.0-smoothstep(0.018,0.068+aa,abs(mod(p.x+17.0+sin(p.y*2.7)*0.12,24.0)-12.0)));
    crossTar *= 0.43+0.47*sin(p.y*1.1+p.x*5.7)*sin(p.y*0.52);
    aggregate *= 1.0-(tire*0.54+roadGrime+crossTar*0.32);
    float centerDust=1.0-smoothstep(0.05,0.75,abs(offset+sin(p.x*0.25)*0.26));
    float roadWidth=width*0.895;
    float shoulderDust=smoothstep(roadWidth-1.51,roadWidth+0.72,abs(offset)+sin(p.x*1.1)*0.20);
    float grazed=1.0-smoothstep(0.3,1.9,abs(abs(offset)-roadWidth));
    float silt = (centerDust*.29 + shoulderDust*grazed*.40)*(0.36+0.18*speckle+0.25*weather);
    aggregate *= mix(vec3(1.0),vec3(1.15,1.1,1.03),silt);
    aggregate=mix(aggregate,damage.rgb*vec3(0.46,0.42,0.39),nearDamage*(0.77+speckle*0.18));
    float flakes=smoothstep(0.70,0.95,speckle*0.72+0.28*sin(p.x*10.5+p.y*1.9));
    float stripping = smoothstep(0.45,0.86,weather+sin(p.x*1.73-p.y*6.4)*0.21);
    float paintDamage = clamp(0.75 - tire*0.32 - crossTar*0.21  -
      flakes*0.31 - nearDamage*0.48 - stripping*0.39 - silt*0.34,0.0,1.0);
    aggregate = mix(aggregate, vec3(0.52,0.38,0.15), lanePaint*center*paintDamage*(0.46+paintWear*0.30));
    aggregate = mix(aggregate, vec3(0.54,0.50,0.43), lanePaint*max(lane,edge)*paintDamage*(0.50+paintWear*0.31));

    float roughness = sin(p.x*3.7+p.y*8.0)*0.09 + sin(p.x*10.7-p.y*4.8)*0.045;
    float pool = 0.0;
    pool = max(pool, 1.0 - smoothstep(0.79,1.03,length((p-vec2(-83.0,-12.0))/vec2(4.7,0.86))+roughness));
    pool = max(pool, 1.0 - smoothstep(0.78,1.02,length((p-vec2(-94.5,-10.9))/vec2(3.4,0.76))+roughness));
    pool = max(pool, 1.0 - smoothstep(0.80,1.02,length((p-vec2(-100.0,-8.5))/vec2(4.1,1.08))+roughness));
    pool = max(pool, 1.0 - smoothstep(0.76,1.02,length((p-vec2(-112.7,4.7))/vec2(4.6,1.1))+roughness));
    pool = max(pool, (1.0 - smoothstep(0.80,1.01,length((p-vec2(-65.8,-12.5))/vec2(3.6,0.70))+roughness))*0.88);
    float gloss = pow(1.0-clamp(abs(normalize(cameraPosition-vMistWorld).y),0.0,1.0),4.1);
    vec3 reflected = mistColor * 0.64;
    if (reflectionReady > 0.5 && pool > 0.015) {
      vec4 q = reflectedFromWorld*vec4(vec3(p.x,4.13,p.y)+crossingOffset,1.0);
      vec2 uv = q.xy / max(q.w,0.001);
      uv += vec2(sin(p.x*12.0+p.y*8.6+wetTime*1.6),cos(p.y*15.0-p.x*7.2+wetTime*1.3))*0.0014;
      if (q.w>0.0 && all(greaterThan(uv,vec2(0.002))) && all(lessThan(uv,vec2(0.998)))) {
        reflected = texture2D(reflection,uv).rgb*0.79;
      }
    }
    diffuseColor.rgb = aggregate*(1.0-pool*0.35)+mistColor*gloss*0.018;
    vec3 waterGlint = reflected*pool*(0.08+0.35*gloss);
  `);
  const beforeCompile = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    beforeCompile(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `
      uniform sampler2D marks, closeRepairs, farRepairs, laneLayout, reflection;
      uniform vec4 marksBounds, closeDamageExtent, farDamageExtent;
      uniform vec2 layoutBounds;
      uniform vec3 crossingOffset;
      uniform mat4 reflectedFromWorld;
      uniform float reflectionReady, wetTime;
      ` + shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(0.74 + roughnessFactor * 0.24, 0.27, pool*0.76);
      `).replace('outgoingLight = mix(mistColor, outgoingLight',
        'outgoingLight = mix(mistColor, outgoingLight + waterGlint');
  };

  let lastCapture = -Infinity;
  const lastPosition = new THREE.Vector3();
  const lastRotation = new THREE.Quaternion();
  return {
    material,
    update(renderer, camera, water, now) {
      uniforms.wetTime.value = now / 1000;
      const x=camera.position.x-offset.x, y=camera.position.y-offset.y, z=camera.position.z-offset.z;
      if (x < -144 || x > -46 || Math.abs(z) > 42 || y < 4.25) {
        uniforms.reflectionReady.value = 0;
        return;
      }
      if (uniforms.reflectionReady.value && lastPosition.distanceToSquared(camera.position) < .048 &&
          lastRotation.angleTo(camera.quaternion) < .010) return;
      if (now - lastCapture < 120) return;
      const waterWasVisible = water.visible;
      water.visible = false;
      uniforms.reflectionReady.value = 0;
      // The road is in the mirror's view: bind a stand-in while capturing so it never samples the target it draws into.
      uniforms.reflection.value = placeholder;
      camera.updateMatrixWorld();
      try {
        mirror.onBeforeRender(renderer, scene, camera);
        uniforms.reflectedFromWorld.value.multiplyMatrices(mirror.material.uniforms.textureMatrix.value, localFromWorld);
        uniforms.reflectionReady.value = 1;
        lastCapture = now;
        lastPosition.copy(camera.position);
        lastRotation.copy(camera.quaternion);
      } finally {
        uniforms.reflection.value = mirror.getRenderTarget().texture;
        mirror.visible = false;
        water.visible = waterWasVisible;
      }
    },
  };
}
