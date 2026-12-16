import { hash, rng } from '../../parts/worldgen.js';
import { carpetHistory } from '../../parts/abandoned-interior.js';
import { referenceInterior } from './reference-interior-plan.js';

const fit=(kind,x,z,width,depth,yaw=0)=>({kind,x,z,width,depth,yaw});
const entry=(x,z,width,to)=>({x,z,width,to});

export function ordinaryInterior(lot,{doorX=0,entryWidth=1.3}={}) {
  if (lot.civic==='market' || lot.kind==='market' && lot.width>=10 && lot.depth>=9) {
    return {...referenceInterior(lot),ordinary:true,localizedDecay:true};
  }
  if (lot.colonia) return null;
  const {width,depth,kind,seed}=lot;
  const right=width/2, front=-depth/2, back=depth/2, division=depth*.19;
  const random=rng(seed), worn=random()<.59;
  const large=width>=9 && depth>=8;
  const bedDepth=Math.min(1.97,back-division-.26);
  const side=seed%2?1:-1, centerZ=(front+division)/2, rearZ=(division+back)/2;
  const rooms=[];
  function zone(id,role,bounds,sockets,focus,fixtures,finish,sign) {
    const [x0,z0,x1,z1]=bounds;
    const room={id,role,bounds,sockets,focus,fixtures,finish,sign};
    if (finish==='carpet') room.carpet=carpetHistory({
      width:x1-x0,depth:z1-z0,seed:hash(seed,rooms.length,887),fire:{x:.18,z:.20,strength:worn?.63:.12},
      breach:{x:.11,z:.22},traffic:{x:.52,z:.60},
    });
    rooms.push(room);
  }
  const street=entry(doorX,front,entryWidth,'street');
  const rearDoor=to=>entry(0,division,1.72,to);
  const frontBounds=[-right,front,right,division];
  const rearBounds=[-right,division,right,back];
  if (kind==='cottage' || kind==='duplex') {
    zone('sitting','domestic',frontBounds,[street,rearDoor('sleep')],[0,centerZ],[
      fit('sofa',side*(right-.62),centerZ,.87,1.93,-side*Math.PI/2),
      fit('coffee-table',side*(right-1.65),centerZ,.60,.99,-side*Math.PI/2),
      fit('side-table',side*(right-.57),front+.73,.54,.55),
      fit('sink',-side*(right-.48),division-.85,.65,1.25,-side*Math.PI/2),
      fit('range',-side*(right-.49),division-2.02,.66,.62,-side*Math.PI/2),
      ...(large?[fit('dining',-side*(right-1.44),front+1.32,1.13,.73)]:[]),
    ],'carpet');
    zone('sleep','private',rearBounds,[rearDoor('sitting')],[0,rearZ],[
      fit('bed',side*(right-1.24),back-.14-bedDepth/2,1.46,bedDepth,Math.PI),
      fit('dresser',-side*(right-1.15),back-.46,1.11,.56,Math.PI),
      ...(large?[fit('cabinet',-side*(right-.51),rearZ-.29,.49,.82,side*Math.PI/2)]:[]),
    ],'carpet');
  } else if (kind==='diner' || kind==='tavern') {
    zone('dining','public',frontBounds,[street,rearDoor('kitchen')],[0,centerZ],[
      fit('checkout',right-.84,centerZ,.72,2.42,-Math.PI/2),
      ...[-1,1].slice(0,large?2:1).flatMap(offset=>{
        const z=centerZ+offset*depth*.12;
        return [
          {...fit('dining',-right+1.39,z,.87,.63),slot:`booth-${offset<0?'front':'rear'}`},
          {...fit('stool',-right+.61,z,.34,.35),slot:`seat-${offset<0?'front':'rear'}`},
        ];
      }),
    ],'tile');
    zone('kitchen','wet',rearBounds,[rearDoor('dining')],[0,rearZ],[
      fit('sink',-right+1.12,back-.49,1.36,.64),
      fit('range',-right+2.29,back-.50,.72,.67),
      fit('fridge',right-1,back-.51,.69,.68),
      fit('stockRack',right-.46,division+.53,.52,.88,-Math.PI/2),
    ],'tile','KITCHEN');
  } else if (['hardware','market','pharmacy'].includes(kind)) {
    zone('counter','retail',frontBounds,[street,rearDoor('inventory')],[0,centerZ],[
      fit('checkout',right-1.5,front+1.54,1.83,.71),
      fit('wallShelf',-right+.5,centerZ,.58,depth*.38,Math.PI/2),
      fit('wallShelf',right-.5,division-1.05,.48,1.68,-Math.PI/2),
      ...(large?[fit('gondola',-1.97,division-1.35,.88,1.82)]:[]),
    ],'tile');
    zone('inventory','service',rearBounds,[rearDoor('counter')],[0,rearZ],[
      fit('stockRack',-right+1.45,back-.48,2.21,.64,Math.PI),
      fit('table',right-1.62,back-.56,1.86,.72),
      fit('crate',-right+.66,division+.62,.60,.54),
    ],'concrete','STOCKROOM');
  } else if (kind==='clinic' || kind==='post') {
    zone('reception','public',frontBounds,[street,rearDoor('office')],[0,centerZ],[
      fit('checkout',right-1.5,centerZ,1.89,.69),
      fit('sofa',-right+.50,centerZ,.77,1.89,Math.PI/2),
      fit('side-table',-right+.48,front+.68,.55,.53),
    ],'tile');
    zone('office','service',rearBounds,[rearDoor('reception')],[0,rearZ],[
      ...(kind==='clinic'?[fit('exam-bed',right-.99,rearZ,1.08,Math.min(1.82,depth*.25),Math.PI)]:
        [fit('stockRack',right-1.4,back-.47,2.01,.60,Math.PI)]),
      fit(kind==='clinic'?'sink':'table',-right+1.34,back-.45,1.41,.61),
    ],'tile',kind==='clinic'?'EXAM ROOM':'SORTING');
  } else {
    zone('work','trade',frontBounds,[street,rearDoor('service')],[0,centerZ],[
      fit('workbench',right-.69,centerZ,.69,depth*.45,-Math.PI/2),
      ...(kind==='garage' && depth>=10?[fit('serviceCar',-1.74,centerZ-.08,1.77,3.72,Math.PI/2)]:[]),
      fit('stockRack',-right+.53,centerZ,.58,depth*.39,Math.PI/2),
      fit('crate',-right+1.56,division-.72,.66,.59),
    ],'concrete');
    zone('service','service',rearBounds,[rearDoor('work')],[0,rearZ],[
      fit('workbench',-right+1.75,back-.51,2.51,.70,Math.PI),
      fit('cabinet',right-1.33,back-.50,1.76,.58,Math.PI),
      fit('crate',right-.65,division+.62,.62,.58),
    ],'concrete','SERVICE');
  }
  return {rooms,worn,ordinary:true};
}
