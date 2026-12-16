import { carpetHistory, fixtureIdentity, roomPersonality } from '../../parts/abandoned-interior.js';
import { hash } from '../../parts/worldgen.js';

const households = [
  {id:'shift-worker',carpet:[113,105,69],sofa:'sofa',bottle:'amber'},
  {id:'young-family',carpet:[126,98,78],sofa:'sofa',bottle:'green'},
];
const fixture=(kind,x,z,width,depth,yaw=0)=>({kind,x,z,width,depth,yaw});

export function duplexUnits(lot) {
  return [-1,1].map((hand,index)=>{
    const unit=index===0?'A':'B';
    return {...lot,parentId:lot.id,id:`${lot.id}/${unit}`,unit,hand,width:lot.width/2,
      x:lot.x+hand*lot.width/4*lot.side};
  });
}

export function duplexPlan(lot) {
  const {width:w,depth:d,unit,hand,seed}=lot;
  const front=-d/2, back=d/2, half=w/2, lane=1.14;
  const entryX=(half-.68)*-hand, hallWall=half-1.31, handIn=-hand;
  const stair={x:entryX,run:4.56,z0:-2.77,z1:1.79,width:lane};
  const kitchenDoor=w<6?.54:.76;
  stair.bounds={x0:entryX-lane/2,x1:entryX+lane/2,z0:stair.z0,z1:stair.z1};
  const household=roomPersonality(seed,unit==='A'?0:1,households);
  function room(id,role,x0,z0,x1,z1,focus,fixtures,sockets,finish) {
    const bounds=handIn===1?[x0,z0,x1,z1]:[-x1,z0,-x0,z1];
    const mirrored=fixtures.map(item=>({...item,x:item.x*handIn,yaw:item.yaw*handIn}));
    const floor={id,role,bounds,focus:[focus[0]*handIn,focus[1]],fixtures:mirrored,
      sockets:sockets.map(([to,x,z,width])=>({to,x:x*handIn,z,width})),finish,side:hand};
    if (finish==='carpet') {
      floor.carpet=carpetHistory({width:x1-x0,depth:z1-z0,seed:hash(seed,unit==='A'?5:6,z0*100),
        breach:{x:handIn===1?.13:.87,z:.13},fire:{x:handIn===1?.18:.82,z:.26,strength:unit==='A'?.79:.31},
        traffic:{x:handIn===1?.79:.21,z:.40}});
      floor.carpet.base=household.carpet;
    }
    return floor;
  }
  const living=room('living','domestic',-half,front,hallWall,.20,[.52,-2.21],[
    fixture(household.sofa,-half+.58,-2.63,.87,2.19,Math.PI/2),
    fixture('coffee-table',-half+1.62,-2.40,.61,1.06,Math.PI/2),
    fixture('side-table',-half+.59,front+.64,.49,.50),
    fixture('armchair',-.68,front+.69,.86,.84),
    fixture('cabinet',-half+.51,-.53,.58,1.11,Math.PI/2),
  ],[['hall',hallWall,-3.75,1.22],['kitchen',kitchenDoor,.20,1.25]],'carpet');
  const kitchen=room('kitchen','wet',-half,.20,hallWall,back,[.72,2.70],[
    fixture('sink',w<6?-.99:-1.26,back-.45,w<6?1.11:1.40,.65),
    fixture('range',-.12,back-.46,.73,.67),
    fixture('fridge',-half+.48,back-.50,.69,.69),
    fixture('dining',-half+1.06,2.28,1.18,.76),
    {...fixture('stool',-half+1.07,1.54,.40,.39),slot:'near-stool'},
    {...fixture('stool',-half+1.07,3.06,.39,.39),slot:'far-stool'},
  ],[['living',kitchenDoor,.20,1.25]],'tile');
  const bedroom=room('bedroom','private',-half,front,hallWall,2.94,[.55,2.26],[
    fixture('bed',-1.14,front+1.59,1.58,2.10),
    fixture('side-table',-half+.63,front+.69,.57,.57),
    fixture('dresser',-half+.46,.05,.56,1.19,Math.PI/2),
    fixture('armchair',-.25,.42,.85,.85),
  ],[['landing',hallWall,2.36,1.18]],'carpet');
  const bath=room('bath','wet',-half,2.94,-.40,back,[-1.34,3.56],[
    fixture('vanity',-.72,back-.42,.55,.59),
    fixture('toilet',-1.52,back-.44,.42,.62,Math.PI),
    fixture('tub',-half+.51,3.95,.72,1.51,Math.PI/2),
  ],[['landing',-.40,3.74,1.05]],'tile');
  const object=(floor,slot,x,z,kind)=>({id:fixtureIdentity(lot.parentId,unit,floor,slot),
    room:floor,slot,x:x*handIn,z,kind});
  return {entryX,hallWall,stair,kitchenDoor,handIn,household,levels:[
    {worn:unit==='A',rooms:[living,kitchen],objects:[
      object('living','window-bottle',.58,-3.17,household.bottle),
      object('kitchen','sink-bottle',.85,3.43,'amber'),
    ]},
    {worn:unit==='A',rooms:[bedroom,bath],objects:[object('bedroom','bedside-bottle',-.29,1.49,'green')]},
  ]};
}
