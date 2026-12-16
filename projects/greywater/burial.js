import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addSiltbank, siltbankBounds } from './siltbank.js';
import { createLandscape } from './outskirts-land.js';
import { picnicShelter } from './fog-walk/street-details.js';
import { bridgeProcession } from './outskirts-wildlife.js?v=burial-4';
import { createAmbientDogs } from './outskirts-dogs.js';
import { dressResident } from './burial-people.js';
import { burialWrecks } from './burial-wrecks.js';
import { survivalSound } from './outskirts-survival-sound.js';
import { albumModel, rollModel, shelterObjects, shoppingCart, groundShadow, underpassDebris, springFlowers } from './burial-props.js';

const query=new URLSearchParams(location.search);
const saveKey='greywater-burial-v1';
const $=id=>document.getElementById(id);
const bundleNames={album:'Family album',roll:'Repair roll'};
const defaultState=()=>({pack:false,carry:null,bay:null,pipe:0,spots:{},note:false,calledEliot:false,folio:false,camera:'first'});
const difference=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const shade='#97988a';

function loadState() {
  if (query.has('fresh')) return defaultState();
  try {
    const saved=JSON.parse(localStorage.getItem(saveKey));
    if (!saved || typeof saved!=='object') return defaultState();
    const state={...defaultState(),...saved};
    if (!state.spots || typeof state.spots!=='object') state.spots={};
    if (!Object.hasOwn(bundleNames,state.carry)) state.carry=null;
    if (![0,1,2,3].includes(state.pipe)) state.pipe=0;
    if (state.camera!=='iso') state.camera='first';
    return state;
  } catch {
    return defaultState();
  }
}

function bookPage() {
  const canvas=document.createElement('canvas');
  canvas.width=300;
  canvas.height=228;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#a5967b';ctx.fillRect(0,0,300,228);
  ctx.fillStyle='#e0cfaa';ctx.fillRect(21,16,254,193);
  const sky=ctx.createLinearGradient(0,24,0,189);
  sky.addColorStop(0,'#9c9c86');
  sky.addColorStop(1,'#605947');
  ctx.fillStyle=sky;ctx.fillRect(29,24,238,159);
  ctx.save();ctx.beginPath();ctx.rect(29,24,238,159);ctx.clip();
  function ellipse(x,y,w,h,angle,color) {
    ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,Math.PI*2);ctx.fill();
  }
  ellipse(142,152,50,70,-.20,'#333a32');
  ellipse(122,78,30,36,-.27,'#3f392d');
  ellipse(132,86,24,28,-.27,'#af856a');
  ellipse(122,62,29,12,-.32,'#3b342b');
  ellipse(170,146,32,43,-.77,'#b29a83');
  ellipse(174,114,18,18,-.45,'#b68e76');
  ellipse(170,107,18,11,-.45,'#aa7e62');
  ellipse(156,162,33,10,-.51,'#525045');
  ctx.strokeStyle='#b68956';ctx.lineWidth=4;ctx.beginPath();ctx.arc(188,137,8,0,Math.PI*2);ctx.stroke();
  let seed=91;
  for(let i=0;i<7500;i++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const x=29+seed%238,y=24+(seed>>>13)%159;
    ctx.fillStyle=i%2?'#302e201d':'#e7d6aa26';ctx.fillRect(x,y,1+(i%3),1);
  }
  ctx.restore();
  return canvas;
}

function cutaway(root,eye,focus,enabled,water) {
  const layers=new Set();
  root.traverse(object=>{
    if (object.isMesh && object!==water) for (const mat of [object.material].flat()) layers.add(mat);
  });
  for (const mat of layers) {
    const before=mat.onBeforeCompile;
    const key=mat.customProgramCacheKey();
    mat.onBeforeCompile=function(shader,renderer) {
      before.call(this,shader,renderer);
      if (!shader.vertexShader.includes('#include <project_vertex>') ||
          !shader.fragmentShader.includes('#include <clipping_planes_fragment>')) return;
      Object.assign(shader.uniforms,{burialEye:eye,burialFocus:focus,burialCut:enabled});
      shader.vertexShader='varying vec3 vBurialWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 burialVertex=vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          burialVertex=instanceMatrix*burialVertex;
        #endif
        vBurialWorld=(modelMatrix*burialVertex).xyz;
      `);
      shader.fragmentShader='varying vec3 vBurialWorld; uniform vec3 burialEye, burialFocus; uniform float burialCut;\n'+
        shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
          #include <clipping_planes_fragment>
          if (burialCut>0.0 && vBurialWorld.y>burialFocus.y+1.85) {
            float burialT=(vBurialWorld.y-burialFocus.y)/max(1.0,burialEye.y-burialFocus.y);
            vec2 burialDelta=vBurialWorld.xz-mix(burialFocus.xz,burialEye.xz,burialT);
            if (length(burialDelta)<burialCut) discard;
          }
        `);
    };
    mat.customProgramCacheKey=()=>key+'|burial-cutaway';
    mat.needsUpdate=true;
  }
}

async function start() {
  const state=loadState();
  const scene=new T.Scene();
  scene.background=new T.Color(shade);
  scene.fog=new T.FogExp2(shade,.012);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.55));
  renderer.localClippingEnabled=true;
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.AgXToneMapping;
  renderer.toneMappingExposure=1.29;
  $('world').prepend(renderer.domElement);
  const overhead=new T.OrthographicCamera(-9,9,5,-5,.1,220);
  const firstPerson=new T.PerspectiveCamera(67,1,.055,220);
  let camera=state.camera==='iso'?overhead:firstPerson;
  const sky=new T.HemisphereLight('#d1d7cf','#5b4936',1.72);
  const sun=new T.DirectionalLight('#f2dfb5',1.65);
  sun.position.set(-8,18,10);
  scene.add(sky,sun);
  const seed=1907, sound=survivalSound(seed);
  const loader=new GLTFLoader(),textures=new T.TextureLoader();
  const image=path=>textures.loadAsync(path).then(map=>{map.colorSpace=T.SRGBColorSpace;return map;});
  const [crossing,wardrobe,rust,emma,sophia,andre,pickup,sedan,covered,can,wool,rubble,oxidized]=await Promise.all([
    addSiltbank(scene,createLandscape(seed,{survey:siltbankBounds})),
    new GLTFLoader().loadAsync(new URL('./assets/choir-procession.glb',import.meta.url).href),
    new T.TextureLoader().loadAsync(new URL('./assets/burial/rusty-metal-sheet.jpg',import.meta.url).href),
    loader.loadAsync(new URL('../roadside-inn/assets/rb-emma-casual.glb',import.meta.url).href),
    loader.loadAsync(new URL('../roadside-inn/assets/rb-sophia-formal.glb',import.meta.url).href),
    loader.loadAsync(new URL('../roadside-inn/assets/rb-andre-casual.glb',import.meta.url).href),
    loader.loadAsync(new URL('../../parts/lite/g3-1990s-pickup-truck-lite.glb',import.meta.url).href),
    loader.loadAsync(new URL('../../parts/lite/g3-1990s-sedan-lite.glb',import.meta.url).href),
    loader.loadAsync(new URL('./assets/burial/covered-car.glb',import.meta.url).href),
    loader.loadAsync(new URL('./assets/burial/can-rusted.glb',import.meta.url).href),
    image(new URL('./assets/burial/wool-boucle.jpg',import.meta.url).href),
    image(new URL('./assets/burial/concrete-debris.jpg',import.meta.url).href),
    image(new URL('./assets/burial/rusty-metal-03.jpg',import.meta.url).href),
  ]);
  const floor=(x,z)=>crossing.move(x,z,crossing.ground(x,z))??crossing.ground(x,z);
  const location=(x,z)=>({x,z,y:floor(x,z)});
  const opening=location(358.12,3.00);
  const cartAt=location(356.66,1.65);
  const park=location(352+picnicShelter[0],picnicShelter[1]);
  const bayAt=location(park.x,park.z+1.24);
  const pipeAt=location(park.x+3.82,park.z-1.02);
  const rescueAt=location(park.x+.58,park.z+2.28);
  const flowersAt=location(park.x+6.65,park.z+1.55);
  const readerAt=location(351.8,54.42);
  const validPos=p=>p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
  const player={...(validPos(state.position)?state.position:opening)};
  const artist=dressResident(emma,'player');
  const wrecks=burialWrecks(scene,crossing,{pickup:pickup.scene,sedan:sedan.scene,covered:covered.scene,can:can.scene,rubble,oxidized});
  const dogs=createAmbientDogs(scene,[
    {kind:'shepherd',x:355,z:22.9},{kind:'ditch',x:342.1,z:62.8},{kind:'kennel',x:298.9,z:-20.5},
  ],{
    surface:(x,z)=>floor(x,z),
    clear:(x,z)=>{const y=crossing.move(x,z,floor(x,z));return Number.isFinite(y)&&!wrecks.blocks(x,y,z);},
    bark:(from,to,event)=>sound.bark(from,to,state.yaw??0,event),
  });
  scene.add(artist.group);
  const cart=shoppingCart(rust);
  scene.add(cart);
  cart.position.set(cartAt.x,cartAt.y,cartAt.z);
  cart.rotation.y=-.35;
  scene.add(underpassDebris(floor,cartAt.x,cartAt.z,rubble));
  const cartShadow=groundShadow(2.05,1.66), walkerShadow=groundShadow(.79,.65);
  cartShadow.position.set(cartAt.x+.26,cartAt.y+.045,cartAt.z);
  scene.add(cartShadow,walkerShadow);
  const pack=rollModel();
  pack.position.set(opening.x+.42,opening.y,opening.z-.43);
  pack.rotation.y=-.7;
  scene.add(pack);
  const bundles={
    album:{model:albumModel(),at:location(356.96,2.26)},
    roll:{model:rollModel(),at:location(356.37,2.25)},
  };
  for(const {model} of Object.values(bundles)) scene.add(model);
  const furnishings=shelterObjects();
  for(const [name,model] of Object.entries(furnishings)) {
    const p=name==='pipe'?pipeAt:bayAt;
    model.position.set(p.x,p.y+.018,p.z);
    scene.add(model);
  }
  furnishings.bed.rotation.y=Math.PI/2;
  const garden=springFlowers();
  garden.position.set(flowersAt.x,flowersAt.y,flowersAt.z);
  scene.add(garden);
  const reader=dressResident(sophia,'ada');
  reader.group.name='Ada Bell';
  reader.group.position.set(readerAt.x,readerAt.y,readerAt.z);
  reader.group.rotation.y=-.7;
  scene.add(reader.group);
  const neighbor=dressResident(emma,'neighbor');
  neighbor.group.rotation.y=1.8;
  scene.add(neighbor.group);
  const water=new T.Mesh(new T.CylinderGeometry(.019,.033,.64,8),new T.MeshStandardMaterial({color:'#9cb9af',roughness:.23,transparent:true,opacity:.7}));
  water.position.set(pipeAt.x,pipeAt.y+.37,pipeAt.z+.26);
  scene.add(water);
  const processionMarks={siltbankProcessionX:382,siltbankProcessionWest:true};
  const procession=bridgeProcession(scene,crossing,processionMarks,()=>{},wardrobe,sound.processionStep,false,{resident:dressResident(andre,'eliot',wool),wool});
  const eye={value:overhead.position}, center={value:new T.Vector3()}, radius={value:difference(player,opening)<3?9.6:0};
  cutaway(crossing.root,eye,center,radius,crossing.water);
  const focus=new T.Vector3(player.x,player.y,player.z);
  const overheadForward=new T.Vector3(.56,0,-.83).normalize();
  const forwardAxis=new T.Vector3(), right=new T.Vector3();
  const offset=new T.Vector3(-.56,.91,.83).normalize().multiplyScalar(30);
  const moveBy=new T.Vector3(), residentLook=new T.Vector3();
  const keys=new Set();
  const popup=$('inspect');
  const actions=$('actions');
  let actionKey='', selected=null, time=0, noteUntil=0, openedCart=false;
  let cameraSpan=6.3, last=performance.now(), place='', calledWalker=null, regardUntil=0;

  const nearStart=difference(player,opening)<2.3;
  const initialHeading=nearStart?Math.atan2(player.x-cartAt.x,player.z-cartAt.z):Math.atan2(-overheadForward.x,-overheadForward.z);
  let yaw=Number.isFinite(state.yaw)?state.yaw:initialHeading;
  let pitch=Number.isFinite(state.pitch)?state.pitch:nearStart?-.25:0;
  let resumeLook=false;
  let eyeHeight=player.y+(nearStart&&!state.pack?1.24:1.62), drag=null;
  const canvas=renderer.domElement;
  const lookHint=$('look-hint');

  function syncCamera() {
    camera=state.camera==='iso'?overhead:firstPerson;
    canvas.setAttribute('aria-label',state.camera==='iso'?'Isometric view of Siltbank':'First-person view of Siltbank');
    $('view-label').textContent=state.camera==='iso'?'Isometric':'First person';
    $('world').dataset.camera=state.camera;
    lookHint.hidden=state.camera==='iso';
    artist.group.visible=state.camera==='iso';
    if (state.camera==='first') radius.value=0;
  }
  function releaseLook() {
    if (document.pointerLockElement===canvas) document.exitPointerLock();
    drag=null;
  }
  function toggleCamera() {
    releaseLook();
    state.camera=state.camera==='iso'?'first':'iso';
    keys.clear();
    focus.set(player.x,player.y+.56,player.z);
    eyeHeight=player.y+(!state.pack&&difference(player,opening)<.7?1.24:1.62);
    syncCamera();
    view(.05);
    save();
  }
  function lookBy(x,y) {
    yaw-=x*.00265;
    pitch=T.MathUtils.clamp(pitch-y*.00265,-1.44,1.40);
  }
  function axes() {
    if (state.camera==='iso') forwardAxis.copy(overheadForward);
    else forwardAxis.set(-Math.sin(yaw),0,-Math.cos(yaw));
    right.set(-forwardAxis.z,0,forwardAxis.x);
  }

  function save() {
    state.position={...player};
    Object.assign(state,{yaw,pitch});
    if (!query.has('fresh')) try { localStorage.setItem(saveKey,JSON.stringify(state)); } catch {}
  }
  function say(message) {
    $('message').textContent=message;
    noteUntil=time+5;
  }
  function inspect(title,paragraphs,image) {
    sound.start();
    $('inspect-title').textContent=title;
    const content=$('inspect-content');
    content.replaceChildren();
    if (image) content.append(image);
    for(const text of paragraphs) {
      const paragraph=document.createElement('p');
      paragraph.textContent=text;
      content.append(paragraph);
    }
    if (!popup.open) {
      resumeLook=document.pointerLockElement===canvas;
      releaseLook();
      popup.showModal();
    }
    keys.clear();
  }
  function closeSheet() {
    popup.close();
    if (resumeLook && state.camera==='first') try { canvas.requestPointerLock?.()?.catch(()=>{}); } catch {}
    resumeLook=false;
  }
  function inventory() {
    inspect('Pack',[state.pack?'Food · Water · Patch cloth':'Your pack is still beside the cart.',
      state.carry?bundleNames[state.carry]+' is in your hands.':'Your hands are empty.']);
    const menu=document.createElement('div');
    menu.className='equipment-actions';
    const entries=[
      ...(state.carry?[['Q','Inspect carried item',inspectLoad],['G','Put it down',()=>{drop();inventory();}]]:[]),
      ['C',state.camera==='iso'?'Switch to first person':'Switch to isometric',()=>{toggleCamera();inventory();}],
    ];
    for (const [key,label,use] of entries) {
      const button=document.createElement('button'), badge=document.createElement('kbd');
      button.type='button';
      badge.textContent=key;
      button.append(badge,label);
      button.addEventListener('click',use);
      menu.append(button);
    }
    $('inspect-content').append(menu);
  }
  function inspectAlbum() {
    inspect('The family album',[
      'That’s you. The child has the same ring that’s tied to the cart.',
      'The edges of the other photographs are stuck to the paper.',
    ],bookPage());
  }
  function inspectLoad() {
    if (state.carry==='album') inspectAlbum();
    else if (state.carry==='roll') inspect('The repair roll',['A pair of cutters, a short coupling and a few dry wraps. Enough to make one small repair.']);
    else say('Your hands are empty.');
  }
  function lift(key) {
    if (!state.pack) { say('Take your pack first.');return; }
    if (state.carry) { say('Put down what you’re carrying first.');return; }
    state.carry=key;
    save();
    say(key==='album'?'You keep the album flat against your chest.':'The metal shifts inside the roll.');
    if (key==='album') inspectAlbum();
  }
  function drop() {
    if (!state.carry) return;
    axes();
    const x=player.x+.62*right.x,z=player.z+.62*right.z;
    const y=crossing.move(x,z,player.y);
    state.spots[state.carry]=y===undefined?{...player}:{x,y,z};
    state.carry=null;
    save();
    say('You set the bundle down.');
  }
  function useBay(mode) {
    if (state.bay) return;
    state.bay=mode;
    save();
    say(mode==='bed'?'She sets her shoes beside the bed.':'There is finally a dry place to lay out tools.');
  }
  function pipeStep() {
    if (state.pipe===1 && state.carry!=='roll' && state.bay!=='bench') {
      say('The split needs a coupling. The repair roll has one.');
      return;
    }
    if (state.pipe>=3) {say('Water is running at the park.');return;}
    state.pipe++;
    save();
    say(['','The valve shuts. The pipe goes quiet.','The coupling seats over the split.','The first brown water clears.'][state.pipe]);
  }
  function near(p,reach) {
    return Math.abs(p.y-player.y)<1.4 && difference(p,player)<reach;
  }
  function nearby() {
    const options=[];
    const add=(id,label,use)=>options.push({id,label,use});
    if (!state.pack && near(opening,2.1)) add('pack','Take your pack',()=>{
      state.pack=true;save();say('A little food, a bottle and patch cloth.');
    });
    if (near(cartAt,2.45)) add('cart','Look at the cart',()=>{
      openedCart=true;
      inspect('The broken cart',[
        'Fleece stitched around the leg holes. A little harness buckled over nothing.',
        'The ring still swings on its string.',
      ]);
    });
    for(const [key,{at}] of Object.entries(bundles)) {
      if (key!==state.carry && near(state.spots[key]??at,2)) add(key,'Carry the '+bundleNames[key].toLowerCase(),()=>lift(key));
    }
    if (near(pipeAt,2.25)) add('pipe',['Shut the standpipe valve','Fit a coupling','Open the standpipe valve','Check the running tap'][state.pipe],pipeStep);
    if (near(bayAt,2.35) && state.pack) {
      if (!state.bay) {
        add('bed','Make a bed in the dry bay',()=>useBay('bed'));
        add('bench','Set up a workbench',()=>useBay('bench'));
      } else add('bay',state.bay==='bed'?'Look at the bed':'Look at the workbench',()=>{
        say(state.bay==='bed'?'She has put her shoes beside the bed.':'There is a coupling in the old vise.');
      });
    }
    if (near(rescueAt,2.3)) add('neighbor','Speak to the woman at the shelter',()=>{
      inspect('A woman at the shelter',[state.bay==='bed'
        ?'“I took my boots off. First time since I left.”'
        :state.pipe===3?'“I used to bring a gallon all the way from the river.”'
        :'“Is this your place? The rain comes through that end. I thought I might wait under this one.”']);
    });
    if (near(flowersAt,2.05)) add('flowers','Look at the flowers',()=>{
      inspect('The first flowers',[state.carry==='album'
        ?'The same purple flowers are behind you in the photograph. You remember steadying the cheek against your coat.'
        :'A few purple bells have come through the silt. The park used to fill with them.']);
    });
    if (near(readerAt,2.4)) add('reader',state.folio?'Ask Ada about the folio':'Speak to the woman with the folio',()=>{
      state.folio=true;save();
      inspect('Ada Bell',[
        'Ada turns a drawing toward you. Three dark pools join beneath a plant with pale roots.',
        '“The woman who copied this said the dark one was a grave. I thought it might be where the old pipe splits. There’s a mark like it on the park standpipe.”',
      ]);
    });
    if (state.folio && near(pipeAt,2.25)) add('mark','Compare the mark on the standpipe',()=>{
      inspect('A service mark',['Three circles and a fork are scratched into the metal.',
        'There is a second outlet under the cracked slab. The drawing leaves out which one still works.']);
    });
    const familiar=procession.knownWalker(player);
    if (familiar && !state.calledEliot) add('eliot','Call to Eliot',()=>{
      state.calledEliot=true;
      calledWalker=familiar;
      regardUntil=time+7;
      save();
      say('“Eliot?” You know that red cuff. He used to lift the front of the cart for you. He keeps his eyes on the road.');
    });
    if (procession.walkerNear(player)) add('letter',state.note?'Read the folded note':'Wait for a walker',()=>{
      state.note=true;save();
      inspect('A folded scrap',['Please leave the middle clear. We will make room at the back.','Below it, in a different hand. E. Price. Still missing.']);
    });
    return options;
  }
  function handle(action) {
    sound.start();
    action?.use();
    refresh();
  }
  function currentAction(options=nearby()) {
    return options.find(action=>action.id===selected)??options[0];
  }
  function cycleAction(direction) {
    const options=nearby();
    if (options.length<2) return;
    const idx=options.findIndex(action=>action.id===selected);
    selected=options[(Math.max(0,idx)+direction+options.length)%options.length].id;
    refresh();
  }
  function refresh() {
    const choices=nearby();
    selected=currentAction(choices)?.id??null;
    const next=choices.map(a=>a.id+':'+a.label).join('|')+'#'+selected;
    if (next!==actionKey) {
      actionKey=next;
      $('interaction-menu').hidden=!choices.length;
      $('action-help').textContent=choices.length>1?'Nearby · scroll to select or press a number':'Nearby';
      actions.replaceChildren(...choices.map(({id,label},i)=>{
        const button=document.createElement('button'), key=document.createElement('kbd');
        button.type='button';
        button.classList.toggle('active',id===selected);
        key.textContent=String(i+1);
        key.setAttribute('aria-hidden','true');
        button.append(key,label);
        if (id===selected) {
          const confirm=document.createElement('span');
          confirm.className='confirm';
          confirm.textContent='E';
          confirm.setAttribute('aria-hidden','true');
          button.append(confirm);
        }
        button.addEventListener('click',()=>handle(nearby().find(a=>a.id===id)));
        return button;
      }));
    }
    $('carry-status').hidden=!state.carry;
    $('carry-status').textContent=state.carry?bundleNames[state.carry]:'';
    const nextPlace=crossing.onStreet(player)?'Greywater Causeway':player.z>40?'Siltbank Park':
      player.x>352 && Math.abs(player.z)<9?'Beneath the causeway':
      player.z<-20?'Causeway approach':'River trail';
    if (nextPlace!==place) { place=nextPlace;$('place').textContent=place; }
  }
  function resize() {
    renderer.setSize(innerWidth,innerHeight);
    const aspect=innerWidth/innerHeight;
    overhead.left=-cameraSpan*aspect/2;
    overhead.right=cameraSpan*aspect/2;
    overhead.top=cameraSpan/2;
    overhead.bottom=-cameraSpan/2;
    overhead.updateProjectionMatrix();
    firstPerson.aspect=aspect;
    firstPerson.updateProjectionMatrix();
  }
  function step(x,z) {
    const p=crossing.move(x,z,player.y);
    if (p===undefined || Math.abs(p-player.y)>.55 || procession.blocks(x,p,z,player) || wrecks.blocks(x,p,z)) return;
    Object.assign(player,{x,y:p,z});
  }
  function move(dx,dz) {
    const before={...player};
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));
    for(let i=0;i<count;i++) {
      if(dx) step(player.x+dx/count,player.z);
      if(dz) step(player.x,player.z+dz/count);
    }
    return difference(before,player);
  }
  function view(dt) {
    if (state.camera==='first') {
      const waking=!state.pack && difference(player,opening)<.7;
      eyeHeight=T.MathUtils.damp(eyeHeight,player.y+(waking?1.24:1.62),16,dt);
      camera.position.set(player.x,eyeHeight,player.z);
      camera.rotation.set(pitch,yaw,0,'YXZ');
      return;
    }
    const close=difference(player,opening)<3.2;
    const sheltered=Math.abs(player.x-park.x)<3.7 && Math.abs(player.z-park.z)<3.25;
    const deck=crossing.drive(player.x,T.MathUtils.clamp(player.z,-5,5));
    const under=player.x>352 && Math.abs(player.z)<10.1 && Number.isFinite(deck) && deck-player.y>2.1;
    const watching=regardUntil>time && calledWalker && difference(calledWalker,player)<22;
    const span=close?(openedCart?5.9:6.3):watching?25:20.5;
    const zoom=T.MathUtils.damp(cameraSpan,span,2.8,dt);
    if (Math.abs(zoom-cameraSpan)>.002) { cameraSpan=zoom;resize(); }
    const frameX=watching?T.MathUtils.lerp(player.x,calledWalker.x,.53):player.x;
    const frameZ=watching?T.MathUtils.lerp(player.z,calledWalker.z,.53):player.z;
    focus.x=T.MathUtils.damp(focus.x,frameX-(close?.38:0),7,dt);
    focus.y=T.MathUtils.damp(focus.y,player.y+(close?.56:.75),7,dt);
    focus.z=T.MathUtils.damp(focus.z,frameZ,7,dt);
    camera.position.copy(focus).add(offset);
    camera.lookAt(focus);
    center.value.set(player.x,player.y,player.z);
    radius.value=T.MathUtils.damp(radius.value,under?(close?9.6:9.5):sheltered?7.2:0,12,dt);
  }
  const down={w:'w',s:'s',a:'a',d:'d',ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'};
  addEventListener('keydown',event=>{
    const key=event.key.length===1?event.key.toLowerCase():event.key;
    if (popup.open) {
      if (!event.repeat && (key==='Escape' || key==='e')) {
        event.preventDefault();
        closeSheet();
      } else if (!event.repeat && $('inspect-title').textContent==='Pack') {
        if (key==='q') inspectLoad();
        if (key==='g') {drop();inventory();}
        if (key==='c') {toggleCamera();inventory();}
      }
      return;
    }
    if (key==='Tab' && !event.repeat && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      inventory();
    } else if (!event.repeat && /^[1-9]$/.test(key)) {
      handle(nearby()[Number(key)-1]);
    } else if (down[key]) {
      event.preventDefault();
      keys.add(down[key]);
      sound.start();
    } else if (key==='Shift') {
      keys.add(event.code);
    } else if (!event.repeat && key==='e') handle(currentAction());
    else if (!event.repeat && key==='g') drop();
    else if (!event.repeat && key==='q') inspectLoad();
    else if (!event.repeat && key==='c') toggleCamera();
  });
  addEventListener('keyup',event=>{
    keys.delete(event.code);
    keys.delete(down[event.key.length===1?event.key.toLowerCase():event.key]);
  });
  addEventListener('blur',()=>{keys.clear();save();});
  addEventListener('pagehide',save);
  addEventListener('resize',resize);
  $('camera-view').addEventListener('click',toggleCamera);
  $('inventory-button').addEventListener('click',inventory);
  $('close-sheet').addEventListener('click',closeSheet);
  canvas.addEventListener('wheel',event=>{
    if (!popup.open && nearby().length>1 && event.deltaY) {
      event.preventDefault();
      cycleAction(event.deltaY>0?1:-1);
    }
  },{passive:false});
  canvas.addEventListener('pointerdown',event=>{
    sound.start();
    if (state.camera!=='first' || popup.open || event.button!==0) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    if (document.pointerLockElement!==canvas) {
      canvas.setPointerCapture(event.pointerId);
      if (event.pointerType==='mouse' && canvas.requestPointerLock) {
        try { canvas.requestPointerLock()?.catch(()=>{}); } catch {}
      }
    }
  });
  addEventListener('pointermove',event=>{
    if (state.camera!=='first' || popup.open) return;
    if (document.pointerLockElement===canvas) lookBy(event.movementX,event.movementY);
    else if (drag?.id===event.pointerId) {
      lookBy(event.clientX-drag.x,event.clientY-drag.y);
      drag.x=event.clientX;
      drag.y=event.clientY;
    }
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type,event=>{ if (drag?.id===event.pointerId) drag=null; });
  }
  document.addEventListener('pointerlockchange',()=>{
    lookHint.textContent=document.pointerLockElement===canvas?'Esc releases mouse · ':'Click to look · ';
    if (document.pointerLockElement!==canvas) drag=null;
  });

  for(const button of $('touch-move').querySelectorAll('button')) {
    const dir=button.dataset.dir;
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();button.setPointerCapture(event.pointerId);keys.add(dir);sound.start();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,()=>keys.delete(dir));
  }

  function tick(now) {
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    time+=dt;
    let walked=0;
    const sprinting=keys.has('ShiftLeft')||keys.has('ShiftRight');
    if (!popup.open) {
      const forward=Number(keys.has('w'))-Number(keys.has('s'));
      const across=Number(keys.has('d'))-Number(keys.has('a'));
      axes();
      moveBy.copy(forwardAxis).multiplyScalar(forward).addScaledVector(right,across);
      if (moveBy.lengthSq()>0) {
        moveBy.normalize();
        regardUntil=0;
        const speed=sprinting?5.25:3.36;
        walked=move(moveBy.x*speed*dt,moveBy.z*speed*dt);
        const turn=Math.atan2(moveBy.x,moveBy.z), angle=artist.group.rotation.y;
        artist.group.rotation.y=angle+Math.atan2(Math.sin(turn-angle),Math.cos(turn-angle))*Math.min(1,dt*13);
      }
      procession.update(player,dt,state.camera==='first'?yaw:Math.atan2(offset.x,offset.z));
      dogs.update(player,dt,time);
    }
    artist.group.position.set(player.x,player.y,player.z);
    if (artist.group.visible) {
      artist.play(walked>.001?'Walk':'Idle');
      if (walked>.001) artist.pace(walked/Math.max(dt,.001));
      artist.update(dt);
    }
    const lookTarget=residentLook.set(player.x,player.y+1.62,player.z);
    for (const resident of [reader,neighbor]) if (difference(resident.group.position,player)<28) {
      resident.lookAt(lookTarget);
      resident.update(dt);
    }
    walkerShadow.position.set(player.x,player.y+.038,player.z);
    pack.visible=!state.pack;
    for(const [key,{model,at}] of Object.entries(bundles)) {
      const p=state.spots[key]??at;
      model.visible=state.carry!==key || state.camera==='iso';
      if (state.carry===key) {
        model.position.set(player.x+.37*Math.sin(artist.group.rotation.y),player.y+.93,
          player.z+.37*Math.cos(artist.group.rotation.y));
        model.rotation.y=artist.group.rotation.y;
      } else model.position.set(p.x,p.y+.024,p.z);
    }
    furnishings.bed.visible=state.bay==='bed';
    furnishings.bench.visible=state.bay==='bench';
    neighbor.group.position.set(rescueAt.x,rescueAt.y,rescueAt.z);
    if (state.bay==='bed') {
      neighbor.group.position.set(rescueAt.x+.54,rescueAt.y,rescueAt.z-.13);
      neighbor.group.rotation.y=-1.3;
    }
    water.visible=state.pipe===0 || state.pipe===3;
    water.material.opacity=.42+.13*Math.sin(time*24);
    wrecks.update(player,time);
    const fire=wrecks.audibleAt(player);
    sound.update({indoors:false,wet:false,moving:walked>.001,run:sprinting,dose:0,staticField:0,fire,blaze:fire,menu:popup.open,water:water.visible?Math.max(0,.55-difference(pipeAt,player)*.10):0});
    if (noteUntil && time>noteUntil) { $('message').textContent='';noteUntil=0; }
    view(dt);
    crossing.update(renderer,camera,now,{color:scene.fog.color,thickness:.40},false);
    refresh();
    renderer.render(scene,camera);
  }
  syncCamera();
  resize();
  if (query.has('check')) window.greywaterBurial={player,state,crossing,opening,park,bayAt,pipeAt,readerAt,flowersAt,bundles,move,nearby,procession,wrecks,dogs,scene,renderer,get camera(){return camera;}};
  tick(performance.now());
  $('loading').hidden=true;
  renderer.setAnimationLoop(tick);
}

export const startup=start();
