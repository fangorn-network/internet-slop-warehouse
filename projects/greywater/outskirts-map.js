import { BLOCK, chunkAt, chunkKey, destinations, profiles } from './infinite-plan.js';
import { DIRECTIONS, landTypes } from './outskirts-land.js';

export function explorationMap(history,player,heading,targets,{discoveredTowers,travelToTower,towerReady=()=>true,utilities,duplex,annex,crossing,objectives=()=>[],onToggle=()=>{}}) {
  const panel = document.querySelector('#survey');
  const button = document.querySelector('#map-toggle');
  const towerPanel = panel.querySelector('#tower-travel');
  const utilityToggle = panel.querySelector('#utility-toggle');
  const servicePanel = panel.querySelector('#utility-status');
  const duplexButton=panel.querySelector('#duplex-track');
  const directions=panel.querySelector('#duplex-directions');
  const trackedSite=document.querySelector('#tracked-site');
  const questList=panel.querySelector('#quest-list');
  panel.querySelector('#crossing-credits').hidden=!crossing;
  let shownQuest='';
  let trackDuplex=false;
  if (duplex) {
    duplexButton.hidden=false;
    directions.textContent=`Follow the main road west from Greywater. Take the footbridge south of the washout. Look on the south side of the road in ${duplex.town}.`;
  }
  utilityToggle.hidden = !utilities;
  let showUtilities = false;
  const canvas = panel.querySelector('canvas'), ctx = canvas.getContext('2d');
  let centerX = 0, centerZ = 0, scale = 43, drag;
  const {width,height} = canvas;
  const pins=[];
  function centerOn(goal) {
    centerX=goal.x/BLOCK;
    centerZ=goal.z/BLOCK;
    draw();
  }
  function drawUtilities(xAt,zAt,context) {
    const known = (x,z)=>history.has(chunkKey(chunkAt(x),chunkAt(z)));
    for (const line of utilities.plan.lines) {
      const {x1,z1,x2,z2}=line;
      const status=utilities.lineStatus(line);
      context.strokeStyle = status==='leak'?'#df9c6f':status==='off'?'#686e6a':line.kind==='power'?'#e0ba72':'#75b3c9';
      context.setLineDash(line.kind==='power'?[5,3]:[]);
      const count = Math.max(1,Math.ceil(Math.hypot(x2-x1,z2-z1)/3.2));
      context.lineWidth=1.7;
      context.beginPath();
      let started = false;
      for (let i=0;i<count;i++) {
        const x=x1+(x2-x1)*i/count, z=z1+(z2-z1)*i/count;
        const nx=x1+(x2-x1)*(i+1)/count, nz=z1+(z2-z1)*(i+1)/count;
        if (!known((x+nx)/2,(z+nz)/2)) { started=false; continue; }
        if (!started) context.moveTo(xAt(x/BLOCK),zAt(z/BLOCK));
        context.lineTo(xAt(nx/BLOCK),zAt(nz/BLOCK));
        started=true;
      }
      context.stroke();
    }
    context.setLineDash([]);
    context.lineWidth=1;
    for (const fixture of utilities.plan.fixtures) {
      if (!known(fixture.x,fixture.z)) continue;
      const leak = fixture.kind==='break' && utilities.isBroken(fixture.id);
      const fault=leak || utilities.fuseNeeded(fixture);
      if (!leak && fixture.kind!=='breaker') continue;
      context.fillStyle=fault?'#eca56b':'#edc986';
      context.fillRect(xAt(fixture.x/BLOCK)-2,zAt(fixture.z/BLOCK)-2,4,4);
    }
    const townLines = ['Blue mains · Yellow feeders · Orange faults', ...utilities.plan.towns
      .filter(town=>history.has(chunkKey(town.cx,town.cz)))
      .map(town=>{
        const values=utilities.service(town.id);
        return `${town.name} · Power ${values.power?'on':'off'} · Tank ${Math.round(values.tank*100)}% · Pressure ${Math.round(values.low*100)}% low / ${Math.round(values.high*100)}% upland`;
      }),...(history.has('0,1')?[`Relay Annex · Power ${utilities.live('annex-bus')?'on':'off'}`]:[])].join('\n');
    if (servicePanel.textContent!==townLines) servicePanel.textContent=townLines;
  }
  function draw() {
    if (trackDuplex) {
      const dx=duplex.x-player.x, dz=duplex.z-player.z;
      const metres=Math.round(Math.hypot(dx,dz));
      const compass=['N','NE','E','SE','S','SW','W','NW'];
      const direction=compass[(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8];
      const text=metres<=3?'Millworkers’ Duplex · Entrance':`Millworkers’ Duplex · ${direction} · ${metres} m`;
      if (trackedSite.textContent!==text) trackedSite.textContent=text;
    }
    if (panel.hidden) return;
    const goals=objectives();
    const signature=goals.map(task=>task.label).join('/');
    if (shownQuest!==signature) {
      shownQuest=signature;
      questList.replaceChildren();
      for (const goal of goals) {
        const control=document.createElement('button');
        control.type='button';
        control.textContent=`● ${goal.label}`;
        control.addEventListener('click',()=>{
          const pin=objectives().find(task=>task.label===goal.label);
          if (pin) centerOn(pin);
        });
        const detail=document.createElement('p');
        detail.textContent=goal.detail;
        questList.append(control,detail);
      }
    }
    ctx.fillStyle = '#111918';
    ctx.fillRect(0,0,width,height);
    const xAt = x => width/2+(x-centerX)*scale;
    const zAt = z => height/2+(z-centerZ)*scale;
    const left = Math.floor(centerX-width/(2*scale))-1;
    const top = Math.floor(centerZ-height/(2*scale))-1;
    for (let z=top;z<=centerZ+height/(2*scale)+1;z++) {
      for (let x=left;x<=centerX+width/(2*scale)+1;x++) {
        const known = history.get(chunkKey(x,z));
        const data = known?.data;
        const px = xAt(x), pz = zAt(z);
        if (!data) continue;
        const terrain = data.terrain;
        const type = terrain.urban ? destinations[data.destination] ?? profiles[data.profile] : landTypes[terrain.type];
        ctx.fillStyle = terrain.urban ? ['#506456','#656957','#715e50','#75504b','#623e55'][data.depth] :
          terrain.type==='ridge' ? '#514f4b' : '#39443b';
        ctx.fillRect(px-scale/2+1,pz-scale/2+1,scale-2,scale-2);
        ctx.fillStyle = '#53777f';
        for (const cell of terrain.waterCells) {
          ctx.fillRect(px-scale/2+(cell%8)*scale/8,pz-scale/2+Math.floor(cell/8)*scale/8,scale/8+.35,scale/8+.35);
        }
        ctx.strokeStyle = terrain.urban ? '#25302b' : '#83806a';
        ctx.lineWidth = Math.min(2,scale*.065);
        ctx.beginPath();
        for (const [i,[dx,dz]] of DIRECTIONS.entries()) if (terrain.mask&(1<<i)) {
          ctx.moveTo(px,pz);
          ctx.lineTo(px+dx*scale/2,pz+dz*scale/2);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.fillStyle = type.color;
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (scale>=17) ctx.fillText(type.mark,px,pz);
        else ctx.fillRect(px-2,pz-2,4,4);
        if (known.settings.heartland) {
          ctx.fillStyle=destinations.inn.color;
          ctx.fillText('H',px,pz);
        }
        if (terrain.washout && Math.abs(terrain.washout.x-data.ox)<BLOCK/2) {
          const markX=xAt(terrain.washout.x/BLOCK);
          ctx.fillStyle = '#dbad69';
          ctx.fillRect(markX-2,pz-2,4,4);
          if (scale>=24) ctx.fillText('!',markX,pz+scale*.28);
        }
        if (known.settings.observed) {
          ctx.fillStyle = '#e6d9ad';
          ctx.fillRect(px+scale*.24,pz+scale*.24,3,3);
        }
      }
    }
    crossing?.drawRoutes(ctx,x=>xAt(x/BLOCK),z=>zAt(z/BLOCK));
    if (showUtilities) drawUtilities(xAt,zAt,ctx);
    for (const tower of discoveredTowers.values()) {
      const px=xAt(tower.x/BLOCK), pz=zAt(tower.z/BLOCK);
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b9d3d8';
      ctx.fillText('T',px,pz);
    }
    for (const {x,z,type} of targets.values()) {
      const px = xAt(x), pz = zAt(z);
      ctx.strokeStyle = destinations[type].color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3,2]);
      ctx.strokeRect(px-scale/2+1,pz-scale/2+1,scale-2,scale-2);
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
    }
    if (duplex && (trackDuplex || history.has(chunkKey(chunkAt(duplex.x),chunkAt(duplex.z))))) {
      const px=xAt(duplex.x/BLOCK), pz=zAt(duplex.z/BLOCK);
      ctx.fillStyle='#efbe77';
      ctx.beginPath();
      ctx.moveTo(px,pz-5);
      ctx.lineTo(px+5,pz);
      ctx.lineTo(px,pz+5);
      ctx.lineTo(px-5,pz);
      ctx.fill();
      ctx.textAlign='center';
      ctx.textBaseline='top';
      ctx.font='bold 11px system-ui';
      const label='Millworkers’ Duplex';
      const span=ctx.measureText(label).width/2+5;
      if (px>=0 && px<=width) ctx.fillText(label,Math.max(span,Math.min(width-span,px)),pz+7);
    }
    if (annex && history.has('0,1')) {
      const px=xAt(annex.x/BLOCK), pz=zAt(annex.z/BLOCK);
      ctx.fillStyle='#dbb4a5';
      ctx.fillRect(px-3,pz-3,6,6);
      ctx.textAlign='left';
      ctx.textBaseline='middle';
      ctx.font='bold 11px system-ui';
      ctx.fillText('Relay Annex',px+8,pz);
    }
    ctx.save();
    ctx.translate(xAt(player.x/BLOCK),zAt(player.z/BLOCK));
    ctx.rotate(-heading());
    ctx.fillStyle = '#fdf3cf';
    ctx.beginPath();
    ctx.moveTo(0,-8);
    ctx.lineTo(5,5);
    ctx.lineTo(-5,5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    pins.length=0;
    for (const goal of goals) {
      const x=xAt(goal.x/BLOCK),z=zAt(goal.z/BLOCK);
      const overlapsPlayer=Math.hypot(x-xAt(player.x/BLOCK),z-zAt(player.z/BLOCK))<13;
      const pinX=x+(overlapsPlayer?13:0),pinZ=z-(overlapsPlayer?13:0);
      pins.push({x:pinX,z:pinZ,goal});
      if (overlapsPlayer) {
        ctx.strokeStyle='#f2d66f';
        ctx.beginPath();
        ctx.moveTo(x+5,z-5);
        ctx.lineTo(pinX,pinZ);
        ctx.stroke();
      }
      ctx.fillStyle='#f2d66f';
      ctx.strokeStyle='#493b1a';
      ctx.beginPath();
      ctx.arc(pinX,pinZ,4.5,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign='left';
      ctx.textBaseline='middle';
      ctx.font='bold 11px system-ui';
      if (pinX+8+ctx.measureText(goal.label).width>width-6) {
        ctx.textAlign='right';
        ctx.fillText(goal.label,pinX-8,pinZ-8);
      } else ctx.fillText(goal.label,pinX+8,pinZ-8);
    }
    document.querySelector('#survey-count').textContent = `${history.size} explored · ${player.floor} · N ↑`;
  }
  function recenter() {
    centerX = player.x/BLOCK;
    centerZ = player.z/BLOCK;
    draw();
  }
  function toggle() {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded',String(!panel.hidden));
    if (!panel.hidden) {
      if (document.pointerLockElement) document.exitPointerLock();
      recenter();
    } else towerPanel.hidden = true;
    onToggle();
  }
  function showTowers(source) {
    if (panel.hidden) toggle();
    towerPanel.replaceChildren();
    const list = [...discoveredTowers.values()].filter(tower=>tower.id!==source);
    towerPanel.hidden=false;
    const heading = document.createElement('p');
    heading.textContent = list.length ? 'Travel to a surveyed tower' : 'Survey another tower to unlock travel.';
    towerPanel.append(heading);
    for (const tower of list) {
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled=!towerReady(tower);
      button.textContent = tower.name+(button.disabled?' · No pressure':'');
      button.addEventListener('click',()=>travelToTower(tower.id));
      towerPanel.append(button);
    }
  }
  button.addEventListener('click',toggle);
  panel.querySelector('[data-close]').addEventListener('click',toggle);
  duplexButton.addEventListener('click',()=>{
    trackDuplex=!trackDuplex;
    trackedSite.hidden=!trackDuplex;
    directions.hidden=!trackDuplex;
    duplexButton.setAttribute('aria-pressed',String(trackDuplex));
    duplexButton.textContent=trackDuplex?'Clear duplex waypoint':'Track Millworkers’ Duplex';
    if (trackDuplex) {
      centerX=(player.x+duplex.x)/(2*BLOCK);
      centerZ=(player.z+duplex.z)/(2*BLOCK);
      const span=Math.max(Math.abs(player.x-duplex.x),Math.abs(player.z-duplex.z))/BLOCK;
      scale=Math.min(scale,(Math.min(width,height)-62)/Math.max(1,span));
    }
    draw();
  });
  utilityToggle.addEventListener('click',()=>{
    showUtilities=!showUtilities;
    utilityToggle.setAttribute('aria-pressed',String(showUtilities));
    servicePanel.hidden=!showUtilities;
    draw();
  });
  panel.querySelector('[data-center]').addEventListener('click',recenter);
  for (const zoom of panel.querySelectorAll('[data-zoom]')) {
    zoom.addEventListener('click',()=>{
      scale = Math.max(5,Math.min(80,scale*Number(zoom.dataset.zoom)));
      draw();
    });
  }
  canvas.addEventListener('pointerdown',event=>{
    drag = {x:event.clientX,z:event.clientY,distance:0};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if (!drag) return;
    const bounds = canvas.getBoundingClientRect();
    centerX -= (event.clientX-drag.x)*width/(scale*bounds.width);
    centerZ -= (event.clientY-drag.z)*height/(scale*bounds.height);
    drag.distance+=Math.hypot(event.clientX-drag.x,event.clientY-drag.z);
    drag.x=event.clientX;
    drag.z=event.clientY;
    draw();
  });
  canvas.addEventListener('pointerup',event=>{
    if (!drag || drag.distance>4) return;
    const bounds=canvas.getBoundingClientRect();
    const x=(event.clientX-bounds.left)*width/bounds.width,z=(event.clientY-bounds.top)*height/bounds.height;
    const pin=pins.find(pin=>Math.hypot(pin.x-x,pin.z-z)<9);
    if (pin) centerOn(pin.goal);
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined;});
  return {panel,draw,toggle,showTowers};
}
