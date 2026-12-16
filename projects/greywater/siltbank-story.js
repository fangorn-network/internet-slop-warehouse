import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { contactShadow } from '../../parts/midwest-town/house-weathering.js';
import { microDetail } from './fog-walk/micro-detail.js';
import { siltbankWrecks } from './siltbank-wrecks.js';
import { provisionModel } from './outskirts-provisions.js';
import { characterBlocks } from './character-contact.js';

export const chapterSites={
  ruth:{x:273,z:-18.8},
  ledger:{x:245,z:33}, lure:{x:248,z:22},
};
export const wildDogSites=[{x:241,z:27},{x:247,z:31}];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const cube=new T.BoxGeometry();
const paint=(color)=>new T.MeshStandardMaterial({color,roughness:.91});
const wood=paint('#453e30'), caseMetal=paint('#59543b'), brass=paint('#a69351');

export function chapterObjective(marks) {
  if (marks.siltbankAlly) return [];
  if (!marks.siltbankBriefed && !marks.siltbankLedger) return [{
    ...chapterSites.ruth,id:'find-ruth',label:'Find the bridge lookout',
    detail:'Take the river trail under the bridge and up the ramp, then head west to Morgan’s lookout at the dark signals.',
  }];
  if (!marks.siltbankLedger) return [{
    ...chapterSites.ledger,label:'Recover the missing survey ledger',
    detail:'Cross at the signals and follow the south verge west to the torn fence. Search the lockbox behind it. Move quietly, toss food at the post, or spend a flare.',
  }];
  return [
    {...chapterSites.ruth,label:'Return the ledger to Morgan',
      detail:'Give Morgan the original records and earn a place to rest.'},
  ];
}

function prop(parent,material,x,y,z,w,h,d) {
  const mesh=new T.Mesh(cube,material);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  parent.add(mesh);
  return mesh;
}

function mountMorgan(body,root) {
  const head=body.getObjectByName('Ruth_Head');
  const chest=body.getObjectByName('Ruth_Chest');
  if (!head || !chest) throw Error('Morgan’s model is missing its pose pivots.');
  root.add(body);
  const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let elapsed=0, nod=0;
  return {
    model:body,
    beginLine() { if (!reducedMotion) nod=.50; },
    finishLine() { nod=0; },
    advancePose(dt,checkingNotes) {
      elapsed+=dt;
      nod=Math.max(0,nod-dt);
      const breath=reducedMotion?0:Math.sin(elapsed*2);
      chest.rotation.x=breath*.008;
      head.rotation.x=reducedMotion?0:breath*.014+checkingNotes*.24+Math.sin(nod*2*Math.PI)*.10;
    },
  };
}

export function createSiltbankStory(scene,crossing,marks,{open,close,speak,endTalk,save,say,help,reward,rest,lureDogs,furnish,leaveWater}) {
  const sites=Object.fromEntries(Object.entries(chapterSites).map(([key,spot])=>{
    const y=crossing.ground(spot.x,spot.z);
    return [key,{...spot,y:crossing.move(spot.x,spot.z,y)??y}];
  }));
  const morganRoot=new T.Group();
  morganRoot.name='Morgan';
  morganRoot.position.set(sites.ruth.x,sites.ruth.y,sites.ruth.z);
  morganRoot.rotation.y=1.18;
  morganRoot.visible=false;
  scene.add(morganRoot);
  const morgan={at:sites.ruth,root:morganRoot};
  const cache=new T.Group();
  cache.name='Survey crew lockbox';
  cache.position.set(sites.ledger.x,sites.ledger.y,sites.ledger.z);
  cache.rotation.y=.19;
  scene.add(cache);
  prop(cache,wood,0,.18,0,.92,.34,.62);
  prop(cache,caseMetal,0,.40,0,.65,.21,.43);
  const lid=prop(cache,caseMetal,0,.53,0,.68,.052,.46);
  prop(cache,brass,0,.456,.225,.071,.079,.028);
  const lure=new T.Group();
  lure.name='Torn fence post';
  lure.position.set(sites.lure.x,sites.lure.y,sites.lure.z);
  scene.add(lure);
  prop(lure,wood,0,.46,0,.11,.92,.12).rotation.z=-.12;
  prop(lure,caseMetal,.13,.56,0,.38,.10,.052).rotation.z=.13;
  const lookout=new T.Group();
  lookout.name='Concealed bridge watch';
  lookout.position.set(sites.ruth.x,sites.ruth.y,sites.ruth.z);
  scene.add(lookout);
  const shade=contactShadow();
  for (const [x,z,width,depth] of [[0,-.60,3.22,1.85],[.91,.25,.73,.53],[0,-.06,.48,.43]]) {
    const shape=new T.PlaneGeometry(width,depth,6,6).rotateX(-Math.PI/2);
    const points=shape.attributes.position;
    for (let i=0;i<points.count;i++) {
      const px=x+points.getX(i), pz=z+points.getZ(i);
      points.setXYZ(i,px,crossing.ground(sites.ruth.x+px,sites.ruth.z+pz)-sites.ruth.y+.022,pz);
    }
    lookout.add(new T.Mesh(shape,shade));
  }
  const tarpCanvas=document.createElement('canvas');
  tarpCanvas.width=512;
  tarpCanvas.height=256;
  const cloth=tarpCanvas.getContext('2d');
  cloth.fillStyle='#676956';
  cloth.fillRect(0,0,512,256);
  cloth.fillStyle='#505644';
  cloth.fillRect(311,0,201,256);
  cloth.fillStyle='#7b745d';
  cloth.fillRect(65,51,90,82);
  cloth.fillStyle='#4d4e3f';
  cloth.fillRect(228,163,75,67);
  cloth.lineWidth=3;
  cloth.strokeStyle='#a29b81';
  cloth.setLineDash([5,4]);
  cloth.strokeRect(69,55,82,74);
  cloth.strokeRect(231,166,69,61);
  cloth.beginPath();
  cloth.moveTo(314,0);
  cloth.lineTo(314,256);
  cloth.stroke();
  cloth.setLineDash([]);
  cloth.lineWidth=11;
  cloth.strokeStyle='#444638';
  cloth.strokeRect(5,5,502,246);
  const tarpMap=new T.CanvasTexture(tarpCanvas);
  tarpMap.colorSpace=T.SRGBColorSpace;
  tarpMap.anisotropy=4;
  const tarp=new T.MeshStandardMaterial({
    map:tarpMap,side:T.DoubleSide,roughness:.94,bumpMap:microDetail(),bumpScale:.019,
  });
  const poles=[[-1.47,-1.43,1.82],[1.48,-1.43,1.78],[-1.47,.27,2.14],[1.48,.27,2.09]];
  for (const [x,z,y] of poles) {
    prop(lookout,wood,x,y/2,z,.049,y,.053);
    for (const offset of [-.031,-.019,-.007]) prop(lookout,brass,x,y+offset,z,.062,.008,.066);
  }
  const awning=new T.PlaneGeometry(3.10,1.71,15,9).rotateX(-Math.PI/2);
  const positions=awning.getAttribute('position');
  for (let i=0;i<positions.count;i++) {
    const x=positions.getX(i), z=positions.getZ(i);
    positions.setXYZ(i,x,1.95+z*.21-x*.018-.12*Math.cos(x)*Math.cos(z*1.65)+.018*Math.sin(x*14+z*6),z-.58);
  }
  awning.computeVertexNormals();
  lookout.add(new T.Mesh(awning,tarp));
  prop(lookout,tarp,0,.91,-1.45,3.02,1.73,.018);
  prop(lookout,caseMetal,-.79,.24,-.94,.75,.44,.49);
  prop(lookout,wood,-.58,.105,-.67,.62,.16,.32);
  for (const end of [-1,1]) {
    const grommet=new T.Mesh(new T.TorusGeometry(.017,.005,5,10),brass);
    grommet.position.set(end*1.43,1.67,-1.439);
    lookout.add(grommet);
  }
  const benchWood=new T.MeshStandardMaterial({
    color:'#685338',roughness:.92,roughnessMap:microDetail(),bumpMap:microDetail(),bumpScale:.013,
  });
  for (const z of [.09,.26,.43]) prop(lookout,benchWood,.92,.81,z,.69,.054,.16);
  for (const x of [.65,1.17]) {
    for (const z of [.06,.47]) prop(lookout,benchWood,x,.39,z,.047,.78,.047);
    prop(lookout,wood,x,.24,.26,.043,.038,.424);
  }
  prop(lookout,wood,.91,.70,.42,.58,.055,.043);
  const notebook=new T.Group();
  notebook.position.set(.76,.838,.355);
  notebook.rotation.y=.24;
  lookout.add(notebook);
  prop(notebook,wood,0,.012,0,.183,.021,.235);
  const paperMaterial=paint('#b4a184');
  for (const x of [-.044,.044]) prop(notebook,paperMaterial,x,.026,0,.082,.008,.213);
  for (let i=0;i<6;i++) {
    const length=i%2===0?.056:.044;
    for (const x of [-.048,.049]) prop(notebook,caseMetal,x,.031,-.074+i*.025,length,.001,.002);
  }
  prop(notebook,brass,.103,.027,0,.008,.008,.15).rotation.y=.22;
  const steel=new T.MeshStandardMaterial({color:'#4b4d44',roughness:.53,metalness:.48});
  const lensCoating=new T.MeshStandardMaterial({color:'#264343',roughness:.19,metalness:.22});
  const opticsRubber=new T.MeshStandardMaterial({color:'#262823',roughness:.86,bumpMap:microDetail(),bumpScale:.009});
  const tripodFoot=new T.CylinderGeometry(.013,.016,1,10);
  const pivot=new T.Vector3(.96,1.15,.19);
  for (const [x,z] of [[.73,.08],[1.18,.075],[1.13,.421]]) {
    const foot=new T.Vector3(x,.842,z);
    const leg=new T.Mesh(tripodFoot,steel);
    const axis=new T.Vector3().subVectors(pivot,foot);
    leg.position.copy(foot).lerp(pivot,.5);
    leg.scale.y=axis.length();
    leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
    lookout.add(leg);
  }
  prop(lookout,steel,.96,1.17,.19,.083,.075,.091);
  const scope=new T.Group();
  scope.name='Morgan’s spotting scope';
  scope.position.set(.96,1.229,.19);
  scope.rotation.set(0,-.34,-.045);
  function barrel(x,depth,back,front,material,sides=28) {
    const mesh=new T.Mesh(new T.CylinderGeometry(back,front,depth,sides),material);
    mesh.rotation.z=Math.PI/2;
    mesh.position.x=x;
    scope.add(mesh);
  }
  barrel(-.046,.201,.041,.047,steel);
  barrel(.095,.083,.046,.059,caseMetal);
  barrel(.154,.042,.061,.061,opticsRubber,48);
  barrel(-.17,.047,.031,.037,opticsRubber,36);
  barrel(-.203,.024,.038,.039,opticsRubber);
  const gasket=new T.Mesh(new T.TorusGeometry(.048,.0095,8,32),opticsRubber);
  gasket.rotation.y=Math.PI/2;
  gasket.position.x=.175;
  scope.add(gasket);
  barrel(.178,.005,.043,.043,lensCoating);
  barrel(-.211,.005,.025,.025,lensCoating);
  const focusKnob=new T.Mesh(new T.CylinderGeometry(.019,.019,.016,20),opticsRubber);
  focusKnob.position.set(.012,.043,0);
  scope.add(focusKnob);
  lookout.add(scope);
  const wrecks=siltbankWrecks(scene,crossing,furnish);
  const notices=[
    {x:276.5,z:-16.8,title:'Silent Brotherhood notice',header:'KEEP THE ROAD OPEN',
      text:'The Listener passes at low water. Leave the road clear. If your sick need water, mark their door. We will wait. If you bar our passage, we will take another road through your ground.'},
    {x:271.0,z:-15.5,title:'Note from the Voss house',header:'BOTTLES FOR VOSS',
      text:'Morgan. Len’s still sick. Use the gap by the spares cabinet and come round to our porch. Leave a bottle in the crate. If the feeder comes back, I’ll leave the light on. — Nora Voss'},
    {x:266.9,z:-14.7,title:'Thieves’ road toll',header:'ROAD TOLL',
      text:'One can of fuel per truck. Bring it west of the signals. We turn around the ones who pay. The rest get stripped where they stop. By order of the King of the Thieves.'},
  ].map(note=>{
    const {x,z,header,text}=note;
    const y=crossing.ground(x,z);
    const post=new T.Group();
    post.name=note.title;
    post.position.set(x,y,z);
    post.rotation.y=.10;
    scene.add(post);
    prop(post,wood,0,.49,0,.058,.98,.063);
    prop(post,caseMetal,0,.88,0,.465,.29,.044);
    const paper=document.createElement('canvas');
    paper.width=384;
    paper.height=246;
    const ctx=paper.getContext('2d');
    const stock=ctx.createLinearGradient(0,0,380,246);
    stock.addColorStop(0,'#b7a98b');
    stock.addColorStop(.55,'#d0c3a4');
    stock.addColorStop(1,'#9d8969');
    ctx.fillStyle=stock;
    ctx.fillRect(0,0,384,246);
    ctx.strokeStyle='#9a8a70';
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(2,129);
    ctx.lineTo(382,118);
    ctx.stroke();
    ctx.fillStyle='#343128';
    ctx.font='bold 29px monospace';
    ctx.textAlign='center';
    ctx.fillText(header,192,46,335);
    ctx.font='italic 17px serif';
    ctx.textAlign='left';
    let line='', baseline=79;
    for (const word of text.split(' ')) {
      const joined=line?line+' '+word:word;
      if (ctx.measureText(joined).width>320) {
        ctx.fillText(line,30,baseline);
        line=word;
        baseline+=22;
      } else line=joined;
    }
    if (line) ctx.fillText(line,30,baseline);
    ctx.fillStyle='#5b513d';
    for (const pin of [20,364]) {
      ctx.beginPath();
      ctx.arc(pin,15,3.5,0,Math.PI*2);
      ctx.fill();
    }
    const map=new T.CanvasTexture(paper);
    map.colorSpace=T.SRGBColorSpace;
    const face=new T.Mesh(new T.PlaneGeometry(.425,.248),new T.MeshStandardMaterial({map,roughness:.96}));
    face.position.set(0,.88,.024);
    post.add(face);
    return {...note,y};
  });
  const {x:offsetX,z:offsetZ}=crossing.root.position;
  const vossHouse=crossing.homes.reduce((nearest,home)=>{
    if (!home.doorways.some(door=>!door.garage)) return nearest;
    const range=Math.hypot(home.x+offsetX-sites.ruth.x,home.z+offsetZ-sites.ruth.z);
    return range<(nearest?.range??Infinity)?{home,range}:nearest;
  },null);
  const powerHome=vossHouse?.home.addPorchLamp()??(()=>{});
  const house=vossHouse?.home;
  const door=house?.doorways.find(entry=>!entry.garage);
  let delivery,bottle;
  if (door) {
    const positions=[1.1,1.7,2.4,3.1].flatMap(depth=>[-.72,.72,0].map(side=>{
      const [x,z]=house.world(door.x+side,door.z+depth);
      return {x:x+offsetX,z:z+offsetZ};
    }));
    positions.push({x:259.2,z:-22.12});
    for (const {x,z} of positions) {
      const y=crossing.move(x,z,crossing.outdoorFloor(x,z));
      if (y===undefined) continue;
      const approach=Array.from({length:12},(_,i)=>i*Math.PI/6).some(angle=>{
        const px=x+Math.cos(angle)*.86,pz=z+Math.sin(angle)*.86;
        const foot=crossing.move(px,pz,y);
        return foot!==undefined&&Math.abs(foot-y)<.48;
      });
      if (!approach) continue;
      delivery={x,y,z};
      const {root,height}=furnish('crate',scene,x,y,z,.37,.31,.34,true);
      root.name='Voss delivery crate';
      bottle=provisionModel('water');
      bottle.name='Voss water delivery';
      bottle.position.set(x,y+height,z);
      bottle.visible=Boolean(marks.siltbankVossWater);
      scene.add(bottle);
      break;
    }
  }
  let watchTime=0;

  const loader=new GLTFLoader();
  let loading;
  function prefetch() {
    loading??=loader.loadAsync(new URL('./assets/ruth-water-operator.glb',import.meta.url).href)
      .then(({scene:body})=>Object.assign(morgan,mountMorgan(body,morganRoot)))
      .catch(error=>{loading=undefined;console.warn('Morgan’s model could not load.',error);});
    return loading;
  }

  const leave=['Leave',event=>close(event)];
  function talk(actor) {
    const line=(name,text,replies)=>speak(actor,name,text,replies);
    const leave=['Leave',endTalk];
      if (marks.siltbankAlly==='ruth') return line('Morgan',
        'Base Four took calls from the old elementary school. Animal Control still had a portable set. Catch your breath here before heading west.',
        [['Rest with Morgan',event=>{rest(sites.ruth);endTalk(event);}],leave]);
      if (marks.siltbankAlly) return line('Morgan',
        'That survey is already out of our hands. If you hear Base Four on the county frequency, tell them the names in the ledger are still people.',[leave]);
      if (marks.siltbankLedger) return line('Morgan',
        'Those marks are the houses still waiting on deliveries. The thieves will read them as a list of doors to lean on. Give me the book. I’ll get the runners off that road and put your name on the bunk.',
        [['Return the ledger',finish],leave]);
      if (marks.millraceStage>=6) return line('Morgan',
        'Voss has a light. Now I need the survey book back. Lockbox south of the signals, behind the torn fence. Dogs in the ditch. Take a ration for them if you can spare one.',
        [['I’ll get the ledger',endTalk],['Take the steel bar',event=>{help();endTalk(event);}],
          ['Rest with Morgan',event=>{rest(sites.ruth);endTalk(event);}],leave]);
      return line('Morgan',
        'Morgan. Merchant Guild. Those robes were Brotherhood. Thieves hold the west road. Our problem is closer. Voss is boiling river water. The line’s split and the kits are in the spares box. Get the tap running and I’ll put your name on a bunk.',
        [[marks.siltbankBriefed?'Back to the works':'I’ll get the water running',event=>{
          if (!marks.siltbankBriefed) {
            marks.siltbankBriefed=true;
            save();
          }
          endTalk(event);
        }],['Who was on the bridge?',()=>line('Morgan',
          'Silent Brotherhood. Men and women both under those hoods. They carry the Listener and write what they want. Read the scrap by the road. Then read the thieves’ notice. Those drivers take whatever the King’s toll doesn’t buy.',
          [['Back',()=>talk(actor)],leave])],
        ['What’s your cut?',()=>line('Morgan',
          'Guild gets a working stop and the first claim on trade. People on this block get clean water. Today that costs them nothing. Tomorrow I’ll see what they’re bringing.',
          [['Back',()=>talk(actor)],leave])],
        ['What’s burning?',()=>line('Morgan',
          'The old water stop. Had six houses on the board this morning. A truck came back empty and the canvas went up. There’s a crate at Voss’s door. If we get the tap clean, leave her a bottle.',
          [['Back',()=>talk(actor)],leave])],
        ['How do the water lines work?',()=>line('Morgan',
          'See the blue pipe by the board? Follow it to the leak, but shut the brass wheel before you touch the split. Patch it, open the wheel again, and run the tap till it clears. There’s a test strip on a chain. Use it. Out by the river there’s a valve on each bank. Same idea, only you have to shut both.',
          [['Back',()=>talk(actor)],leave])],leave]);
  }
  function finish(event) {
    if (!marks.siltbankLedger || marks.siltbankAlly) return;
    // Save files use this established key for Morgan’s lookout.
    marks.siltbankAlly='ruth';
    reward(sites.ruth);
    endTalk(event);
    say('Ledger returned. Morgan’s shelter is open to you.');
    save();
  }

  return {
    sites,prefetch,powerHome,
    fireAudibleAt:wrecks.audibleAt,
    deliveryObjective() {
      if (!delivery || !(marks.millraceStage>=5) || marks.siltbankVossWater) return null;
      return {...delivery,id:'voss-water',label:'Bring water to the Voss house',
        detail:'Optional. Take a filled bottle through the gap near the spares cabinet and leave it in Nora’s crate.'};
    },
    update(player,dt,daylight) {
      watchTime+=dt;
      wrecks.update(player,watchTime,daylight);
      shade.opacity=.55*daylight;
      const checkingNotes=T.MathUtils.smoothstep(Math.sin(watchTime*.42),.38,.78);
      const range=distance(player,morgan.at);
      morganRoot.visible=Boolean(morgan.model)&&range<62&&Math.abs(player.y-morgan.at.y)<10;
      if (morganRoot.visible) {
        const aim=range<2.6
          ?Math.atan2(player.x-morgan.at.x,player.z-morgan.at.z)
          :1.20+Math.sin(watchTime*.29)*.23+checkingNotes*.40;
        const delta=Math.atan2(Math.sin(aim-morganRoot.rotation.y),Math.cos(aim-morganRoot.rotation.y));
        morganRoot.rotation.y+=delta*Math.min(1,dt*5);
        morgan.advancePose(dt,range>=2.6?checkingNotes:0);
      }
      if (range<105&&!loading) void prefetch();
      cache.visible=distance(player,sites.ledger)<70;
      lid.rotation.x=marks.siltbankLedger?-1.07:0;
      lid.position.set(0,marks.siltbankLedger?.72:.53,marks.siltbankLedger?-.21:0);
      lure.visible=distance(player,sites.lure)<55;
    },
    blocks(x,y,z,from) {
      if (Math.abs(y-sites.ruth.y)<.65 && Math.abs(x-sites.ruth.x)<1.68 && Math.abs(z-sites.ruth.z+1.45)<.26) return true;
      if (wrecks.blocks(x,y,z)) return true;
      return morganRoot.visible && characterBlocks(morgan.at,.27,x,y,z,from);
    },
    sheltered(player) {
      return Math.abs(player.y-sites.ruth.y)<.72 && Math.abs(player.x-sites.ruth.x)<1.57 &&
        player.z>sites.ruth.z-1.43 && player.z<sites.ruth.z+.76;
    },
    nearby(player) {
      const near=(at,reach)=>Math.abs(player.y-at.y)<.95&&distance(player,at)<reach;
      if (!marks.siltbankLedger && near(sites.ledger,1.66)) return {
        label:'Search the survey lockbox',
        use:()=>open('Wet crossing ledger','Guild delivery routes and the names of households still waiting. In the margin, one entry reads “Silent Brotherhood, about fifty on foot, crossing with the Listener.”',
          [['Take the ledger',event=>{
            if (marks.siltbankLedger) return;
            marks.siltbankLedger=true;
            save();
            close(event);
          }],leave]),
      };
      if (!marks.siltbankLedger && near(sites.lure,1.52)) return {label:'Distract the dogs with food',use:lureDogs};
      if (morganRoot.visible && near(morgan.at,2.05)) return {label:'Talk to Morgan',use:()=>talk(morgan)};
      if (delivery && near(delivery,1.22)) return {
        label:'Check the Voss delivery crate',
        use:()=>open('Voss delivery crate',
          marks.siltbankVossWater?'A filled bottle is waiting for Nora.':
            'Nora left this crate outside so nobody has to open the door. The paper under the lid asks for tested water.',
          marks.millraceStage>=5&&!marks.siltbankVossWater?[['Leave a filled bottle',event=>{
            if (marks.siltbankVossWater || !leaveWater()) return;
            marks.siltbankVossWater=true;
            bottle.visible=true;
            save(true);
            close(event);
            say('You leave a bottle for the Voss household.');
          }],leave]:[leave]),
      };
      const note=notices.find(notice=>near(notice,1.44));
      if (note) return {label:`Read ${note.title}`,use:()=>open(note.title,note.text,[leave])};
    },
  };
}
