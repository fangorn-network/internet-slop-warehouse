import { C, DIRS, generate } from '../night-audit/maze.js';

export function addBasement(kit,lot,palette,y,rect) {
  const maze = generate({w:5,h:5,seed:lot.seed});
  const span = maze.w*C;
  const startX = rect.x0, startZ = rect.z0+1.1-span/2;
  const room = {x0:startX-span,x1:startX,z0:startZ,z1:startZ+span};
  kit.slab(palette.rubber,room,y);
  kit.box(palette.plaster,startX-span/2,y+2.9,startZ+span/2,span,.18,span,'wall');
  const center = i => ({x:startX-(i%maze.w+.5)*C,z:startZ+(Math.floor(i/maze.w)+.5)*C});
  const wet=[];
  for (const [i,open] of maze.open.entries()) {
    const c = center(i);
    DIRS.forEach(([dx,dz],side)=>{
      if (open&(1<<side) || (side===0&&i>=maze.w) || (side===3&&(i%maze.w!==0||i===maze.start))) return;
      kit.box(palette.masonry.brown,c.x-dx*C/2,y+1.4,c.z+dz*C/2,dx?.14:C+.14,2.8,dz?.14:C+.14,'wall');
    });
    if (i%3===0) kit.light(palette,c.x,y+2.76,c.z);
    if (i!==maze.start && i!==maze.exit && (i+lot.seed)%6===2) {
      kit.box(palette.doorGlass,c.x,y+.014,c.z,1.62,.02,1.52);
      wet.push({...c,y});
    }
  }
  const entrance = center(maze.start), exit = center(maze.exit);
  const [dx,dz] = DIRS[maze.exitSide];
  kit.board('STAIRS',entrance.x+.79,y+2.16,entrance.z,-Math.PI/2);
  kit.board('LOST PROPERTY',exit.x-dx*(C/2-.09),y+1.67,exit.z+dz*(C/2-.09),Math.atan2(dx,-dz),
    {subtitle:'Items return to the place they miss most.'});
  const breaker={id:`${lot.id}/sump-feed`,kind:'feed',...entrance,y};
  kit.box(palette.steel,entrance.x+.78,y+1.03,entrance.z,.16,.64,.56);
  kit.box(palette.hardware,entrance.x+.686,y+1.10,entrance.z,.045,.17,.075);
  kit.board('LOCKER FEED',entrance.x+.68,y+1.58,entrance.z,-Math.PI/2,{width:1.20});
  const bin={id:`${lot.id}/repair-locker`,kind:'parts',...exit,y};
  kit.box(palette.steel,exit.x-dx*.58,y+.43,exit.z+dz*.58,.56,.86,.53);
  kit.box(palette.hardware,exit.x-dx*.58,y+.872,exit.z+dz*.58,.60,.055,.57);
  kit.board('WATER DAMAGE',entrance.x-.71,y+1.47,entrance.z,Math.PI/2,
    {subtitle:'KEEP FLOOR DRAINS CLEAR',width:1.18,color:'#655548'});
  return {maze,center,entrance:{...entrance,y},exit:{...exit,y},fixtures:[breaker,bin],wet};
}
