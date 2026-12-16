import { rng } from '../../parts/worldgen.js';

const fixture = (kind,x,z,width,depth,yaw=0) => ({kind,x,z,width,depth,yaw});
const room = (id,role,bounds,sockets,focus,fixtures) => ({id,role,bounds,sockets,focus,fixtures});

// Coordinates use the shell's front-to-back axis. Sockets are pinned openings or open-plan
// transitions, in metres. Solid fixtures reserve their footprints inside each room.
export function referenceInterior(lot, floor=0) {
  const {width:w,depth:d,seed} = lot;
  const front=-d/2, back=d/2, right=w/2;
  const random=rng(seed+floor*173+18);
  const worn=random()<.57;
  const entry=(edge,x,z,width,to)=>({edge,x,z,width,to});
  if (lot.kind==='market') {
    const line=d*.19;
    const bayZ=worn?-1.24:-.84;
    return {worn,rooms:[
      room('sales','retail',[-right,front,right,line],[
        entry('north',0,front,1.3,'street'),entry('south',0,line,1.72,'stock'),
      ],[0,-.45],[
        fixture('checkout',right-2.27,front+1.93,1.94,.73),
        fixture('gondola',-2.20,bayZ,.94,2.27),
        fixture('produce',2.27,-.14,1.37,1.34),
        fixture('wallShelf',-right+.47,front+1.93,.53,2.44,Math.PI/2),
        fixture('wallShelf',-right+.47,line-1.48,.53,2.65,Math.PI/2),
        fixture('wallShelf',right-.48,line-1.24,.55,2.08,-Math.PI/2),
        fixture('wallShelf',-1.94,line-.34,1.65,.48,Math.PI),
        fixture('cooler',2.43,line-.46,2.14,.69,Math.PI),
      ]),
      room('stock','service',[-right,line,right,back],[
        entry('north',0,line,1.72,'sales'),
      ],[0,back-.65],[
        fixture('stockRack',-right+1.83,back-.52,2.89,.64,Math.PI),
        fixture('stockRack',right-1.84,line+.53,2.55,.61),
        fixture('table',right-1.76,back-.73,2.19,.86),
        {...fixture('crate',-right+3.72,back-.46,.76,.67),slot:'rear-crate'},
        {...fixture('crate',-right+.71,line+1.14,.76,.67),slot:'receiving-crate'},
      ]),
    ]};
  }
  return null;
}
