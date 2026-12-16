import * as T from 'three';
import { rng } from '../../parts/worldgen.js';

export function rainCurtain(scene,seed) {
  const random=rng(seed^45823);
  const vertices=[], tails=[];
  for (let i=0;i<240;i++) {
    const x=(random()-.5)*21,y=random()*12,z=(random()-.5)*21;
    vertices.push(x,y,z,x,y,z);
    tails.push(0,1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('tail',new T.Float32BufferAttribute(tails,1));
  const uniforms={uTime:{value:0},anchor:{value:new T.Vector3()},roof:{value:new T.Vector4()},roofActive:{value:0},strength:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float uTime;
      uniform vec3 anchor;
      uniform vec4 roof;
      uniform float roofActive;
      attribute float tail;
      varying float opacity;
      void main() {
        vec3 p=position;
        p.y=mod(p.y-uTime*9.5-anchor.y,12.)-3.;
        p.x=mod(p.x+10.5-uTime*1.45-anchor.x,21.)-10.5;
        p.z=mod(p.z+10.5-anchor.z,21.)-10.5;
        p+=tail*vec3(.062,.36,.014);
        vec2 world=p.xz+anchor.xz;
        float dry=roofActive*step(roof.x,world.x)*step(world.x,roof.z)*step(roof.y,world.y)*step(world.y,roof.w);
        opacity=(1.-dry)*(1.-tail*.78)*(1.-smoothstep(2.,15.,length(p.xz)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      uniform float strength;
      varying float opacity;
      void main(){gl_FragColor=vec4(.69,.75,.75,opacity*.20*strength);}
    `,
  });
  const rain=new T.LineSegments(geometry,material);
  rain.frustumCulled=false;
  rain.visible=false;
  scene.add(rain);
  return (strength,player,seconds,cover)=>{
    rain.visible=strength>.002;
    if (!rain.visible) return;
    uniforms.strength.value=strength;
    rain.position.set(player.x,player.y,player.z);
    uniforms.anchor.value.copy(rain.position);
    uniforms.roofActive.value=cover?1:0;
    if (cover) uniforms.roof.value.set(cover.x0,cover.z0,cover.x1,cover.z1);
    uniforms.uTime.value=seconds;
  };
}

export function ashDrift(scene,seed) {
  const random=rng(seed^92747);
  const positions=[], flakes=[];
  for(let i=0;i<285;i++) {
    positions.push(random()*24,random()*9,random()*24);
    flakes.push(random(),random());
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('variation',new T.Float32BufferAttribute(flakes,2));
  const uniforms={seconds:{value:0},anchor:{value:new T.Vector3()},light:{value:0},torch:{value:0},strength:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float seconds;
      uniform vec3 anchor;
      uniform float light;
      uniform float torch;
      uniform float strength;
      attribute vec2 variation;
      varying float alpha;
      varying float glow;
      void main() {
        float phase = variation.x * 6.283;
        float age = mod(position.y - seconds * mix(.19,.63,variation.y) - anchor.y,9.);
        vec3 p = vec3(position.x + seconds*.71 + .55*sin(seconds*.83+phase),
          age-2.3, position.z + seconds*.26 + .45*cos(seconds*.66+phase));
        p.xz = mod(p.xz-anchor.xz,24.)-12.;
        vec4 view = modelViewMatrix*vec4(p,1.);
        float distance = length(view.xyz);
        float beam = torch*smoothstep(.95,.99,-view.z/max(distance,.01))*(1.-smoothstep(2.,9.,distance));
        float gust = .47+.53*smoothstep(-.15,.72,sin(seconds*.12+phase*.6));
        alpha = strength*smoothstep(.60,1.55,distance)*(1.-smoothstep(5.,12.,distance))
          *smoothstep(0.,.55,age)*(1.-smoothstep(8.1,9.,age))*gust*(light*.29+beam*.40);
        glow = beam;
        gl_Position = projectionMatrix*view;
        gl_PointSize = clamp(mix(1.1,3.7,variation.x)/max(.72,distance*.51),1.,4.);
      }
    `,
    fragmentShader:`
      varying float alpha;
      varying float glow;
      void main() {
        vec2 uv = (gl_PointCoord-.5)*vec2(1.05,1.6);
        float flake = 1.-smoothstep(.18,.49,length(uv));
        gl_FragColor=vec4(mix(vec3(.67,.64,.57),vec3(.91,.84,.70),glow),alpha*flake);
      }
    `,
  });
  const ash=new T.Points(geometry,material);
  ash.name='Falling ash';
  ash.visible=false;
  ash.frustumCulled=false;
  scene.add(ash);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  return ({active,player,seconds,daylight,torch,strength=1})=>{
    ash.visible=active && strength>.002 && !reducedMotion.matches && (daylight>.05||torch);
    if (!ash.visible) return;
    ash.position.set(player.x,player.y,player.z);
    uniforms.anchor.value.copy(ash.position);
    uniforms.seconds.value=seconds;
    uniforms.light.value=daylight;
    uniforms.strength.value=strength;
    uniforms.torch.value=Number(torch);
  };
}
