import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sign } from './buildings.js';

export function siltbankBlaze(scene,root,crossing,furnish) {
  const x=207.5,z=21.6,y=crossing.outdoorFloor(x,z)+.025;
  const burning=new T.Group();
  burning.name='West pull-off · burning water stop';
  burning.position.set(x,y,z);
  root.add(burning);

  const char=new T.MeshStandardMaterial({color:'#2d2420',roughness:.96});
  const oxide=new T.MeshStandardMaterial({color:'#493628',roughness:.87,metalness:.15});
  const beam=new T.BoxGeometry();
  function scrap(material,x,y,z,width,height,depth,pitch,yaw,roll) {
    const mesh=new T.Mesh(beam,material);
    mesh.scale.set(width,height,depth);
    mesh.position.set(x,y,z);
    mesh.rotation.set(pitch,yaw,roll);
    burning.add(mesh);
  }
  for (const side of [-1,1]) {
    scrap(char,side*1.75,.87,-.42,.16,1.72,.17,.10,0,side*.18);
    scrap(char,side*.69,.32,.12,1.6,.15,.17,.25,.2,side*.22);
    scrap(oxide,side*1.12,.42,.20,1.25,.047,1.10,.38,side*.55,side*.35);
    scrap(oxide,side*1.79,1.59,-1.08,.095,3.12,.105,-.13,0,side*.19);
    scrap(char,side*1.22,.87,-.81,2.31,.14,.15,.21,side*.39,side*.56);
  }
  scrap(char,-.32,1.11,-1.29,3.63,.16,.15,.06,.17,-.32);
  for (const offset of [-.59,-.25,.09,.43]) {
    scrap(oxide,-.33+offset,.94+offset*.31,-1.03,.31,.041,1.93,-.43,.31,.22);
  }
  const board=sign('WATER PICKUP',1.18,.34,'#585244',{ink:'#d6cdb2',font:'bold 66px Arial',double:true});
  board.position.set(2.75,.74,-.46);
  board.rotation.set(-.04,.58,-.19);
  burning.add(board);
  scrap(char,2.72,.37,-.49,.065,.74,.07,0,0,-.19);
  furnish('crate',burning,3.23,0,-.38,.51,.45,.25);

  return fireEffect(scene,burning);
}

export function fireEffect(scene,burning,{width=5.7,height=7.3}={}) {
  const {x,y,z}=burning.position;
  const sheets=mergeGeometries([0,Math.PI/3,2*Math.PI/3].map(angle=>
    new T.PlaneGeometry(width,height).rotateY(angle).translate(0,height*.49,0)));
  const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{clock:{value:0}}]);
  const flame=new T.Mesh(sheets,new T.ShaderMaterial({
    uniforms,fog:true,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec2 flameUV;
      void main() {
        flameUV=uv;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec2 flameUV;
      uniform float clock;
      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
      }
      void main() {
        float h=flameUV.y;
        vec2 uv=vec2(flameUV.x*7.5,h*5.8-clock*2.7);
        float swirl=noise(uv)+.38*noise(uv*2.37);
        float plume=flameUV.x-.50+.17*h+(swirl-.67)*(.14+.28*h);
        float width=.47*pow(max(0.0,1.0-h),1.03);
        float tongues=noise(vec2(flameUV.x*24.0+swirl*2.3,h*2.7-clock*1.6));
        float heat=(width-abs(plume))*2.3+swirl*.47+tongues*.40-h*.94;
        float rootFade=smoothstep(.035,.11,h+(tongues-.51)*.068);
        float alpha=smoothstep(.37,.70,heat)*rootFade*(1.0-smoothstep(.59,.97,h));
        if (alpha<.018) discard;
        vec3 red=vec3(1.25,.09,.008), amber=vec3(2.55,.57,.037), core=vec3(4.6,2.19,.42);
        vec3 color=mix(red,amber,smoothstep(.43,.91,heat));
        color=mix(color,core,smoothstep(.89,1.44,heat)*(1.0-h));
        gl_FragColor=vec4(color,alpha*.89);
        #include <fog_fragment>
      }
    `,
  }));
  flame.name='Pull-off flame front';
  burning.add(flame);

  const texture=document.createElement('canvas');
  texture.width=texture.height=72;
  const context=texture.getContext('2d');
  const cloud=context.createRadialGradient(36,36,1,36,36,35);
  cloud.addColorStop(0,'rgba(40,34,30,.76)');
  cloud.addColorStop(.48,'rgba(50,42,38,.49)');
  cloud.addColorStop(1,'rgba(58,53,48,0)');
  context.fillStyle=cloud;
  context.fillRect(0,0,72,72);
  const map=new T.CanvasTexture(texture);
  map.colorSpace=T.SRGBColorSpace;
  const smoke=Array.from({length:10},(_,i)=>{
    const puff=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,rotation:i*.97}));
    burning.add(puff);
    return puff;
  });
  // Register the light once. Animating intensity avoids shader recompiles as players pass the pull-off.
  const light=new T.PointLight('#ff9b51',0,30,2);
  light.name='Pull-off firelight';
  light.position.set(x,y+2.2,z+.3);
  scene.add(light);
  return {
    x,z,y,
    update(player,seconds,daylight) {
      const range=Math.hypot(player.x-x,player.z-z);
      burning.visible=range<138;
      if (!burning.visible) { light.intensity=0;return; }
      uniforms.clock.value=seconds;
      light.intensity=(220-61*daylight)*(1+.12*Math.sin(seconds*8.27)+.075*Math.sin(seconds*17.3));
      smoke.forEach((puff,i)=>{
        const age=(seconds*.133+i/smoke.length)%1;
        const drift=Math.sin(age*6.3+i*3.1)*age*1.65;
        puff.position.set(-age*9.6+drift,3.5+age*17.7,age*3.1+drift);
        const spread=2.3+age*8;
        puff.scale.set(spread*1.30,spread,1);
        puff.material.opacity=.79*Math.sin(Math.PI*age);
      });
    },
  };
}
