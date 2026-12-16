import { BLOCK, chunkAt, chunkKey } from './infinite-plan.js';
import { DIRECTIONS } from './outskirts-land.js';
import { timeLabel } from './outskirts-survival.js';

const stats=[
  ['condition','Health',30],['energy','Energy',20],['warmth','Warmth',23],
  ['hunger','Food',18],['thirst','Water',18],['radiation','Radiation',58],['fuel','Fuel',14],
];
const gold='#f3cd72';

function survivalMeters(root) {
  return stats.map(([id,label,threshold])=>{
    const row=document.createElement('div');
    row.className='metric';
    row.dataset.stat=id;
    const caption=document.createElement('div');
    const name=document.createElement('span');
    const output=document.createElement('output');
    output.className='readout';
    name.textContent=label;
    name.id=`vital-${id}`;
    caption.append(name,output);
    const meter=document.createElement('meter');
    meter.setAttribute('aria-labelledby',name.id);
    meter.min=0;
    meter.max=100;
    row.append(caption,meter);
    root.append(row);
    return {id,row,meter,output,threshold};
  });
}

function minimap(canvas,crossing) {
  const ctx=canvas.getContext('2d',{alpha:false});
  const {width,height}=canvas;
  const cx=width/2,cy=height/2,scale=3.2,radius=width/2-24;
  const tileAt=new Map();
  let lastKey='';
  function tile(data) {
    const image=document.createElement('canvas');
    const size=256;
    image.width=image.height=size;
    const c=image.getContext('2d',{alpha:false});
    const px=x=>(x-data.ox+BLOCK/2)*size/BLOCK;
    const pz=z=>(z-data.oz+BLOCK/2)*size/BLOCK;
    const terrain=data.terrain;
    const base=terrain.urban?'#303a31':terrain.type==='ridge'?'#393d35':'#28352e';
    c.fillStyle=base;
    c.fillRect(0,0,size,size);
    c.strokeStyle='#5e695325';
    c.strokeRect(0,0,size,size);
    c.fillStyle='#425f65';
    for (const cell of terrain.waterCells) c.fillRect(cell%8*32,Math.floor(cell/8)*32,32,32);
    c.strokeStyle='#77776a';
    c.lineWidth=terrain.urban?size*.155:size*.098;
    for (const [i,[dx,dz]] of DIRECTIONS.entries()) {
      if (!(terrain.mask&(1<<i))) continue;
      c.beginPath();
      c.moveTo(size/2,size/2);
      c.lineTo((1+dx)*size/2,(1+dz)*size/2);
      c.stroke();
    }
    c.strokeStyle='#343731';
    c.lineWidth=terrain.urban?size*.117:size*.071;
    for (const [i,[dx,dz]] of DIRECTIONS.entries()) {
      if (!(terrain.mask&(1<<i))) continue;
      c.beginPath();
      c.moveTo(size/2,size/2);
      c.lineTo((1+dx)*size/2,(1+dz)*size/2);
      c.stroke();
    }
    if (terrain.washout) {
      c.fillStyle='#6b6453';
      for (const b of terrain.washout.walkways) c.fillRect(px(b.x0),pz(b.z0),px(b.x1)-px(b.x0),pz(b.z1)-pz(b.z0));
      c.strokeStyle='#c8a76e';
      c.lineWidth=2;
      c.beginPath();
      c.moveTo(px(terrain.washout.x-4),pz(6));
      c.lineTo(px(terrain.washout.x+4),pz(-6));
      c.stroke();
    }
    for (const lot of data.lots) {
      const x=px(lot.x-lot.width/2),z=pz(lot.z-lot.depth/2),w=lot.width*size/BLOCK,d=lot.depth*size/BLOCK;
      c.fillStyle=lot.civic==='park'?'#465244':lot.fireScar?'#3b3932':'#71766b';
      c.fillRect(x,z,w,d);
      c.strokeStyle='#171e19';
      c.lineWidth=2;
      c.strokeRect(x,z,w,d);
    }
    return image;
  }
  return (player,yaw,goal,active,towers)=>{
    ctx.fillStyle='#202824';
    ctx.fillRect(0,0,width,height);
    const xAt=x=>cx+(x-player.x)*scale;
    const zAt=z=>cy+(z-player.z)*scale;
    const key=[...active.keys()].join('/');
    if (lastKey!==key) {
      for (const id of tileAt.keys()) if (!active.has(id)) tileAt.delete(id);
      lastKey=key;
    }
    for (const [id,{data}] of active) {
      const x=xAt(data.ox-BLOCK/2),z=zAt(data.oz-BLOCK/2),size=BLOCK*scale;
      if (x>width || x+size<0 || z>height || z+size<0) continue;
      let cached=tileAt.get(id);
      if (cached?.data!==data) {
        cached={data,image:tile(data)};
        tileAt.set(id,cached);
      }
      ctx.drawImage(cached.image,x,z,size+.65,size+.65);
    }
    const here=active.get(chunkKey(chunkAt(player.x),chunkAt(player.z)));
    if (here?.data.terrain.surveyed) crossing.drawRoutes(ctx,xAt,zAt);
    ctx.fillStyle='#a8cbd0';
    for (const tower of towers.values()) ctx.fillRect(xAt(tower.x)-3,zAt(tower.z)-3,6,6);
    ctx.save();
    ctx.translate(cx,cy);
    ctx.rotate(-yaw);
    ctx.beginPath();
    ctx.moveTo(0,-11);
    ctx.lineTo(7,7);
    ctx.lineTo(0,4);
    ctx.lineTo(-7,7);
    ctx.closePath();
    ctx.strokeStyle='#202824';
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.fillStyle='#fff9e9';
    ctx.fill();
    ctx.restore();
    if (goal) {
      const dx=xAt(goal.x)-cx,dz=zAt(goal.z)-cy;
      const distance=Math.hypot(dx,dz);
      const fit=Math.min(1,radius/Math.max(1,distance));
      const near=distance<9;
      const x=cx+dx*fit+(near?14:0),z=cy+dz*fit-(near?11:0);
      if (near) {
        ctx.beginPath();
        ctx.moveTo(cx+dx,cy+dz);
        ctx.lineTo(x,z);
        ctx.strokeStyle=gold;
        ctx.lineWidth=1.4;
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(x,z);
      ctx.fillStyle=gold;
      ctx.strokeStyle='#362b19';
      ctx.lineWidth=2.5;
      ctx.beginPath();
      if (fit<1) {
        ctx.rotate(Math.atan2(-dx,dz));
        ctx.moveTo(0,8);
        ctx.lineTo(6,-5);
        ctx.lineTo(-6,-5);
      } else {
        ctx.moveTo(0,-7);
        ctx.lineTo(7,0);
        ctx.lineTo(0,7);
        ctx.lineTo(-7,0);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(cx,cy);
    ctx.strokeStyle='#151e1b';
    ctx.lineWidth=22;
    ctx.beginPath();
    ctx.arc(0,0,139,0,Math.PI*2);
    ctx.stroke();
    for (let i=0;i<60;i++) {
      const angle=i*Math.PI/30, major=i%5===0;
      if (i%15===0) continue;
      const x=Math.sin(angle), z=-Math.cos(angle);
      ctx.strokeStyle=major?'#c9c5a3a0':'#e2dfbb48';
      ctx.lineWidth=major?1.4:1;
      ctx.beginPath();
      ctx.moveTo(x*(major?135:139),z*(major?135:139));
      ctx.lineTo(x*145,z*145);
      ctx.stroke();
    }
    ctx.font='600 17px Georgia, serif';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    for (const [letter,x,z] of [['N',0,-138],['E',139,0],['S',0,139],['W',-139,0]]) {
      ctx.fillStyle=letter==='N'?'#ead099':'#d8d3bc';
      ctx.fillText(letter,x,z);
    }
    ctx.restore();
  };
}

export function outskirtsHud(flat,crossing) {
  const vitals=document.querySelector('#vitals');
  vitals.hidden=flat;
  const meters=survivalMeters(vitals.querySelector('#needs'));
  const clock=document.querySelector('#clock');
  const supply=document.querySelector('#supplies');
  const quickSupply=document.querySelector('#quick-supplies');
  const objective=document.querySelector('#objective');
  const bearing=document.querySelector('#objective-bearing');
  const hazard=document.querySelector('#hazard');
  const belt=document.querySelector('#belt');
  let lastBelt='';
  const drawMap=minimap(document.querySelector('#minimap'),crossing);
  let next=0;
  function set(node,text) {
    if (node && node.textContent!==text) node.textContent=text;
  }
  return (now,{state,cargo,slots,equipped,provisions,car,goal,warning,yaw,player,active,towers,campLit})=>{
    if (now<next) return;
    next=now+88;
    drawMap(player,yaw,goal,active,towers);
    if (flat) return;
    for (const {id,row,meter,output,threshold} of meters) {
      const value=id==='fuel'?Math.ceil(car?.fuel*100||0):Math.round(state[id]);
      if (id==='fuel') row.hidden=!car?.seated;
      const warning=id==='radiation'?value>=threshold:value<=threshold;
      row.toggleAttribute('data-warning',warning);
      if (meter.value!==value) meter.value=value;
      const fill=`${value*2.7}deg`;
      if (row.style.getPropertyValue('--sweep')!==fill) row.style.setProperty('--sweep',fill);
      set(output,id==='fuel'?`${value}%`:String(value));
    }
    set(clock,timeLabel(state.time));
    set(supply,car?.seated?'W Forward · Z Reverse · E Exit wagon':`Tab Pack ${cargo}/12  ·  H Build  ·  K Skills  ·  F Torch  ·  L Flare`);
    set(quickSupply,car?.seated?'S Turn left · D Turn right':equipped?`${provisions[equipped].name} · Click to use`:`V Drink ${state.water}  ·  B Rations ${state.food}`);
    const key=slots.join('/')+'|'+equipped+'|'+Boolean(car?.seated);
    if (lastBelt!==key) {
      lastBelt=key;
      belt.hidden=car?.seated||!slots.some(Boolean);
      belt.replaceChildren(...slots.map((kind,i)=>{
        const row=document.createElement('li'), number=document.createElement('kbd');
        number.textContent=(i+1)%10;
        row.append(number);
        if (kind) {
          const label=document.createElement('span');
          label.textContent=({dogFood:'Dog food',badTin:'Pork',ditchWater:'Runoff',tapWater:'Tap water'})[kind]??kind[0].toUpperCase()+kind.slice(1);
          row.append(label);
          if (kind===equipped) row.setAttribute('aria-current','true');
        }
        return row;
      }));
    }
    set(hazard,warning);
    objective.toggleAttribute('data-complete',!goal);
    set(objective,goal?.label??'Survival route complete');
    if (!goal) return set(bearing,'');
    const destination=goal.destination??goal;
    const dx=destination.x-player.x,dz=destination.z-player.z;
    const distance=Math.round(Math.hypot(dx,dz));
    const arrival=goal.label==='Make camp and rest'?(campLit?'Rest at the fire':'Press C to light a fire'):'';
    set(bearing,distance<=1 && arrival?arrival:`${distance} m`);
  };
}
