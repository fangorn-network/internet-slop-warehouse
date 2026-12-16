import * as T from 'three';
import { microDetail } from './fog-walk/micro-detail.js';
import { dressMillrace } from './millrace-scene.js';
import { bakeMillraceBounce } from './millrace-bounce.js';
import { paintedWaterRun, waterIsolationValve, waterLineBreak, waterLineInlet, waterPipeSupport, waterTestingTap } from './water-hardware.js';

const sites={
  board:{x:270,z:-17.9}, valve:{x:267,z:-18.6}, leak:{x:263,z:-19.0},
  tap:{x:259,z:-19.0}, panel:{x:255,z:-20.1}, cabinet:{x:257,z:-21.4},
  barter:{x:264,z:-18.1},
};
const names={
  board:'Millrace works', valve:'Water isolation valve', leak:'Split service line',
  tap:'Water testing tap', panel:'Local breaker cabinet', cabinet:'Utility crew spares', barter:'Millrace barter shelf',
};
const brief=[
  ['board','Claim Millrace works','Look for the MILLRACE WATER WORKS board just west of Morgan’s tarp. The crew left a note there.'],
  ['valve','Turn off the water','Start at the brass wheel beside the board. Turn it until the spray stops.'],
  ['leak','Patch the split pipe','Follow the blue pipe along this side of the fence. Fit a coupling where the pipe’s split. The SPARES box is past the tap.'],
  ['valve','Turn the water back on','Go back to the same brass wheel. Open it and see if the patch holds.'],
  ['tap','Get clean water at the tap','Go to the brass tap at the end of the blue pipe. Run it until the water clears, then pull the test strip.'],
  ['panel','Get the works light on','The breaker is in the box under the lamp. Use the last repair kit to fit a fuse and close the breaker.'],
];
const crewNote=[
  ['Follow the blue pipe','The brass wheel by the board shuts this branch off. Try the wheel first if you find water spraying.'],
  ['Patch the break','Once the spray stops, use a repair kit on the split. We left two kits in the SPARES box past the tap. Keep the second for the lamp.'],
  ['Run the tap','Open the wheel again. Go to the tap at the end of the pipe and let the brown water run out. Use the strip on the chain before filling your bottle.'],
  ['Leave the light on','The breaker’s in the metal box under the lamp. Fit the spare fuse, then close the breaker.'],
];
const box=new T.BoxGeometry();
const tube=new T.CylinderGeometry(1,1,1,12);
const worn=microDetail();
const material=(color,options={})=>new T.MeshStandardMaterial({
  color,roughness:.87,roughnessMap:worn,bumpMap:worn,bumpScale:.14,...options,
});
const iron=material('#615a4e'), wood=material('#6f614e');
const label=material('#b29e6e'), lens=material('#655a42');
const glow=material('#eed49a',{emissive:'#f5aa50',emissiveIntensity:2.4});
const stream=new T.MeshBasicMaterial({color:'#9ecacf',opacity:.67,transparent:true});
const clearWater=new T.Color('#9ecacf'), rustyWater=new T.Color('#99734e');

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function inMillraceYard(x,z) {
  return x>=253 && x<=274 && z>=-34 && z<=-23;
}

function object(root,geometry,finish,x,y,z,w,h,d) {
  const mesh=new T.Mesh(geometry,finish);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  root.add(mesh);
  return mesh;
}

export function createReclamation(scene,crossing,marks,state,{open,close,save,say,sound,claim,homestead,furnish,powerHome}) {
  const root=new T.Group();
  root.name='Millrace works';
  scene.add(root);
  const blocks=dressMillrace(root,crossing,furnish);
  const fixtures=Object.fromEntries(Object.entries(sites).map(([id,at])=>{
    const y=crossing.ground(at.x,at.z);
    const fixture=new T.Group();
    fixture.name=names[id];
    fixture.position.set(at.x,crossing.move(at.x,at.z,y)??y,at.z);
    root.add(fixture);
    return [id,fixture];
  }));
  const {board,valve,leak,tap,panel,cabinet,barter}=fixtures;
  for (const x of [-.36,.36]) object(board,box,wood,x,.65,0,.075,1.30,.075);
  object(board,box,wood,0,1.20,0,.94,.51,.065);
  function paintedSign(lines) {
    const sign=document.createElement('canvas');
    sign.width=256;
    sign.height=128;
    const ctx=sign.getContext('2d');
    ctx.fillStyle='#928768';
    ctx.fillRect(0,0,256,128);
    ctx.fillStyle='#282b23';
    ctx.font='bold 30px sans-serif';
    lines.forEach((line,i)=>ctx.fillText(line,20,47+i*39));
    const map=new T.CanvasTexture(sign);
    map.colorSpace=T.SRGBColorSpace;
    return material('#ddd2b7',{map});
  }
  object(board,box,paintedSign(['MILLRACE','WATER WORKS']),0,1.20,.039,.80,.40,.008);
  const handle=waterIsolationValve(valve);
  const coupling=waterLineBreak(leak);
  waterTestingTap(tap);
  object(tap,tube,iron,.075,.454,.148,.003,.195,.003);
  object(tap,box,label,.075,.344,.148,.026,.053,.004);
  const flow=object(tap,tube,stream.clone(),0,.295,.231,.012,.4,.012);
  const spray=object(leak,tube,stream,0,.454,.174,.012,.37,.012);
  spray.rotation.x=1.82;
  function run(a,b) {
    paintedWaterRun(root,a,b);
    const direction=new T.Vector3().subVectors(b,a);
    const bays=Math.ceil(direction.length()/1.2);
    for (let i=0;i<bays;i++) {
      const center=new T.Vector3().lerpVectors(a,b,(i+.5)/bays);
      waterPipeSupport(root,center,crossing.ground(center.x,center.z),direction);
    }
  }
  const pipeAt=(part,dx=0)=>part.position.clone().add(new T.Vector3(dx,.50,0));
  // Keep the exposed pipe on the street side of the privacy fence.
  const inlet=pipeAt(board);
  const inletDirection=pipeAt(valve).sub(inlet).setY(0).normalize();
  const inletGround=inlet.clone().addScaledVector(inletDirection,-.15);
  waterLineInlet(root,inlet,inletDirection,crossing.ground(inletGround.x,inletGround.z));
  run(inlet,pipeAt(valve,.127));
  run(pipeAt(valve,-.127),pipeAt(leak,.123));
  run(pipeAt(leak,-.123),pipeAt(tap,.074));
  for (const fixture of [panel,cabinet]) {
    object(fixture,box,iron,0,.67,0,.52,1.34,.37);
    const sign=fixture===panel?['POWER','BREAKER']:['CREW','SPARES'];
    object(fixture,box,paintedSign(sign),.015,.99,.192,.37,.18,.015);
    object(fixture,box,wood,.15,.85,.207,.045,.094,.025);
  }
  object(panel,tube,iron,0,1.73,-.09,.033,.90,.033);
  const lamp=object(panel,box,lens,0,2.14,.04,.29,.14,.29);
  for (const x of [-.47,.47]) object(barter,box,wood,x,.42,0,.09,.84,.07);
  object(barter,box,wood,0,.81,0,1.12,.07,.5);
  object(barter,box,paintedSign(['WATER FOR','RATIONS']),0,1.04,-.14,.68,.29,.04);
  const tins=Array.from({length:3},(_,i)=>object(barter,tube,iron,(i-1)*.18,.90,.04,.063,.15,.063));
  const workLight=new T.PointLight('#f0cc8d',0,6,2);
  workLight.position.copy(panel.position).add(new T.Vector3(0,2.13,.16));
  scene.add(workLight);
  const boundary=new T.Group();
  boundary.name='Millrace build yard';
  root.add(boundary);
  const gateX=258, gateZ=-21.5, gateY=crossing.ground(gateX,gateZ);
  object(boundary,box,wood,gateX,gateY+.48,gateZ,.061,.96,.061);
  object(boundary,box,paintedSign(['WORKS','YARD  →']),gateX,gateY+.82,gateZ+.036,.49,.25,.008);
  for (const x of [253,274]) for (const z of [-23,-34]) {
    const y=crossing.ground(x,z);
    object(boundary,box,wood,x,y+.33,z,.057,.66,.057);
    object(boundary,box,label,x,y+.59,z,.063,.12,.063);
  }
  let flushUntil=0, flushReadyAt=0, lampBounce, bounceBake;
  const stage=()=>marks.millraceStage??0;
  const authorized=()=>Boolean(marks.siltbankBriefed || marks.siltbankAlly);
  const rations=()=>Math.max(0,3-(marks.millraceTraded??0));

  function refresh() {
    handle.rotation.z=stage()===2||stage()===3?1.57:0;
    coupling.visible=stage()>=3;
    lamp.material=stage()>=6?glow:lens;
    powerHome(stage()>=6);
    boundary.visible=stage()>0;
    barter.visible=stage()>=6;
    tins.forEach((tin,i)=>{tin.visible=i<rations();});
  }
  refresh();

  function commit(message,event) {
    if (event) close(event);
    refresh();
    save(true);
    sound?.cue('stash');
    say(message);
  }

  function fill() {
    const filled=4-state.water;
    state.water=4;
    state.thirst=Math.min(100,state.thirst+30);
    flushUntil=performance.now()+1400;
    return filled>0?`You drink and fill ${filled} ${filled===1?'bottle':'bottles'} from the tested line.`:'You drink from the tested line. Your bottles are full.';
  }

  function nextTask() {
    const step=stage();
    if ((step===2||step===5) && state.parts<1 && !marks.millraceSpares)
      return ['cabinet','Pick up a repair kit','Look for the cabinet marked CREW SPARES. It’s beyond the tap, by the break in the fence.'];
    return brief[step];
  }

  function guide() {
    open('Note from the water crew','Blue pipe’s ours. If you’re the next one out here, do the water first. Nobody wants another mouthful of rust.',
      [['Back to the board',()=>use('board')]],crewNote.map(([label,note])=>({label,note,actions:[]})));
  }

  function use(id) {
    const step=stage();
    const advance=(action,note,message,{kit=false,before,buttons=[]}={})=>open(names[id],note,[[action,event=>{
      if (stage()!==step || (kit&&state.parts<1)) return;
      if (kit) state.parts--;
      marks.millraceStage=step+1;
      before?.();
      commit(message,event);
    },kit&&state.parts<1],...buttons]);
    if (id==='barter') {
      const available=rations();
      return open(names.barter,
        `${available} rations on the shelf. Leave a filled bottle for each ration you take. You’re carrying ${state.water} water and ${state.food} rations.`,
        [['Trade a bottle for a ration',event=>{
          if (stage()<6 || rations()<1 || state.water<1 || state.food>=4) return;
          state.water--;
          state.food++;
          marks.millraceTraded=(marks.millraceTraded??0)+1;
          commit('You leave a bottle of water and take one sealed ration.',event);
        },available<1||state.water<1||state.food>=4]]);
    }
    if (id==='cabinet') {
      return open(names.cabinet,marks.millraceSpares
        ?'The cabinet has been cleared out.'
        :'Two sealed repair kits, enough to patch the pipe and reconnect the breaker.',[
        ['Take two repair kits',event=>{
          if (marks.millraceSpares || state.parts>6) return;
          state.parts+=2;
          marks.millraceSpares=true;
          commit('Two repair kits recovered.',event);
        },marks.millraceSpares||state.parts>6],
      ]);
    }
    if (id==='board') {
      if (step===0) return advance('Claim the works',
        'A split service line and a dead breaker. The Guild put your name beside both jobs. Someone pinned the water crew’s note to the board.',
        'Yard claimed. Start at the brass wheel to your left.',{before:claim,buttons:[['Read the crew’s note',guide]]});
      const recovered=homestead.recovered('millrace-offcuts');
      const buttons=[['Read the crew’s note',guide],['Salvage yard offcuts',event=>{
        if (!homestead.recover('millrace-offcuts',{wood:1,stone:5})) return say('Make room for six pieces of salvage.');
        commit('You recover scrap wood and fieldstone. Enter the marked yard between the tap and the spares cabinet. Press H to place a fire pit.',event);
      },recovered]];
      return open(names.board,`Water ${['off','leaking','shut off','shut off','untested','safe','safe'][step]} · Power ${step>=6?'on':'off'}`,buttons,
        [{label:step<6?nextTask()[1]:'Water and lights are on',note:step<6?nextTask()[2]:'The yard entrance is between the tap and the spares box. Press H to build.',actions:[]}]);
    }
    if (id==='valve' && step===1) return advance('Shut isolation valve',
      'Turn the brass wheel to cut off the blue pipe. You should see the spray die down.',
      'The spray’s stopped. Follow the blue pipe to the split.');
    if (id==='leak' && step===2) return advance('Fit repair coupling',
      'The pipe’s dry now. Fit a coupling from a repair kit. There are spares in the marked box past the tap.',
      'The coupling’s on. Go back to the brass wheel and open it.',{kit:true});
    if (id==='valve' && step===3) return advance('Open isolation valve',
      'The split’s patched. Open the wheel, then walk down to the brass tap.',
      'The patch is holding. Let the tap run before you drink.');
    if (id==='tap' && step===4) {
      if (!flushReadyAt) return open(names.tap,'That first bit will be brown. Let it run before you touch the strip.',[
        ['Run the tap',event=>{
          if (stage()!==4 || flushReadyAt) return;
          flushReadyAt=performance.now()+2000;
          close(event);
          say('Rusty water sputters out.');
        }],
      ]);
      if (performance.now()<flushReadyAt) return say('Still brown. Give it a second.');
      return advance('Check the test strip','The water’s running clear. Dip the strip tied to the tap.',
        'Strip’s good. You can fill bottles here.',{before:()=>{flushReadyAt=0;flushUntil=performance.now()+750;}});
    }
    if (id==='panel' && step===5) return advance('Fit fuse and close breaker',
      'The battery still has a charge. Fit the spare fuse and close the breaker. The yard lamp and the light at the Voss house run off this branch.',
      'The yard lamp comes on. So does the Voss porch light.',{kit:true});
    if (id==='tap' && step>=5) return commit(fill());
    if (id==='leak' && step<2) return say('Water pressure is still on. Isolate this branch at the valve first.');
    if (step<6) return say(nextTask()[2]);
    return say(`${names[id]} is working.`);
  }

  return {
    sites:fixtures,
    blocks,
    get flushing() { return stage()===4 && performance.now()<flushReadyAt; },
    owns(x,z) { return stage()>0 && inMillraceYard(x,z); },
    objective() {
      if (!authorized() || stage()>=6) return null;
      const [id,title,detail]=nextTask();
      return {...sites[id],label:title,detail};
    },
    nearby(player) {
      if (!authorized() || distance(player,sites.board)>20) return null;
      const candidates=Object.entries(fixtures).filter(([id,fixture])=>fixture.visible && (stage()>0 || id==='board'))
        .filter(([,fixture])=>Math.abs(player.y-fixture.position.y)<.8 && distance(player,fixture.position)<1.42)
        .sort((a,b)=>distance(player,a[1].position)-distance(player,b[1].position));
      const id=candidates[0]?.[0];
      return id?{label:names[id],use:()=>use(id)}:null;
    },
    waterAt(player) {
      if (!authorized()) return 0;
      const source=stage()<2?sites.leak:(flushUntil>performance.now()||flushReadyAt)?sites.tap:null;
      return source?Math.max(0,1-distance(player,source)/7)*.30:0;
    },
    update(player,now,bakeBudget=1) {
      root.visible=distance(player,sites.board)<85;
      flow.visible=now<flushUntil || flushReadyAt>0;
      if (flow.visible) flow.material.color.copy(rustyWater).lerp(clearWater,
        flushReadyAt?T.MathUtils.smoothstep(now,flushReadyAt-1700,flushReadyAt):1);
      spray.visible=authorized() && stage()<2;
      if (spray.visible) spray.rotation.x=1.82+.08*Math.sin(now*.013);
      const lampOn = root.visible && stage() >= 6;
      workLight.intensity = lampOn ? 15 : 0;
      if (lampOn && !lampBounce && bakeBudget > 0 && distance(player, sites.panel) < 22) {
        bounceBake ??= bakeMillraceBounce(root, crossing.outdoorFloor, lamp, workLight);
        const deadline = performance.now() + bakeBudget;
        do {
          const step = bounceBake.next();
          if (step.done) {
            lampBounce = step.value;
            root.add(lampBounce);
            bounceBake = undefined;
            break;
          }
        } while (performance.now() < deadline);
      }
      if (lampBounce) lampBounce.visible = lampOn;
    },
  };
}
