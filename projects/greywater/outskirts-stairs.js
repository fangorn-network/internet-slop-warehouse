export const BODY_RADIUS = .25;
export const HEADROOM = 1.88;
const STEP = .195;
const EPSILON = .00001;

export function contains(rect,x,z) {
  return x>=rect.x0-EPSILON && x<=rect.x1+EPSILON && z>=rect.z0-EPSILON && z<=rect.z1+EPSILON;
}

export function resolveFoot(x,z,from,spaces,ground) {
  let foot;
  for (const height of Array.isArray(ground) ? ground : ground ? [0] : []) {
    if (Math.abs(height-from)<=STEP && height>(foot??-Infinity)) foot = height;
  }
  for (const space of spaces) {
    for (const floor of space.floors) {
      if (Math.abs(floor.y1-from)>STEP || floor.y1<=(foot??-Infinity)) continue;
      if (contains(floor,space.x,space.z)) foot = floor.y1;
    }
  }
  if (foot===undefined) return;
  for (const space of spaces) {
    for (const solid of space.solids) {
      if (solid.y0>=foot+HEADROOM || solid.y1<=foot+EPSILON) continue;
      // A tread just above a descending foot can reach the edge of its footprint
      // without stopping the player on the adjacent lower tread.
      if (solid.floor && solid.y1<=foot+STEP
          && !contains(solid,space.x,space.z)) continue;
      const dx = Math.max(solid.x0-space.x,0,space.x-solid.x1);
      const dz = Math.max(solid.z0-space.z,0,space.z-solid.z1);
      if (dx*dx+dz*dz<BODY_RADIUS*BODY_RADIUS) return;
    }
  }
  return foot;
}

const TREAD = .28;
const LANE = 1.28;
const DIVIDER = .12;
const TURN = 1.36;

export function stairOpening(x,z,rise=3) {
  const count = Math.ceil(rise/.175/2);
  const run = count*TREAD;
  return {x,z,run,count,x0:x-LANE-DIVIDER/2,x1:x+LANE+DIVIDER/2,z0:z,z1:z+run+TURN};
}

export function cutSlab(slab,opening) {
  const x0 = Math.max(slab.x0,opening.x0), x1 = Math.min(slab.x1,opening.x1);
  const z0 = Math.max(slab.z0,opening.z0), z1 = Math.min(slab.z1,opening.z1);
  if (x0>=x1 || z0>=z1) return [slab];
  return [
    {...slab,x1:x0},{...slab,x0:x1},
    {x0,x1,z0:slab.z0,z1:z0},{x0,x1,z0:z1,z1:slab.z1},
  ].filter(rect=>rect.x1>rect.x0 && rect.z1>rect.z0);
}

export function switchback(kit,opening,low,high,palette,{bottom=false,top=false}={}) {
  const {x,z,x0,x1,z1,run,count} = opening;
  const mid = (low+high)/2, riser = (mid-low)/count;
  const left = x-(LANE+DIVIDER)/2, right = x+(LANE+DIVIDER)/2;
  for (const [lane,start,direction,base] of [[left,z,1,low],[right,z+run,-1,mid]]) {
    for (let i=0;i<count;i++) {
      const top = base+(i+1)*riser;
      const at = start+direction*(i+.5)*TREAD;
      kit.box(palette.concrete,lane,top-.095,at,LANE,.19,TREAD,'floor');
      kit.box(palette.dark,lane,top-.022,at-direction*.105,LANE,.025,.045);
    }
  }
  kit.slab(palette.concrete,{x0,x1,z0:z+run,z1},mid,.18);
  // Walls occupy the outside of the opening. The center guard stops travel
  // between flights while the open ends share the turning and floor landings.
  kit.box(palette.plaster,x0-.065,mid+1.38,(z+z1)/2,.13,high-low+2.76,z1-z,'wall');
  kit.box(palette.plaster,x1+.065,mid+1.38,(z+z1)/2,.13,high-low+2.76,z1-z,'wall');
  kit.box(palette.plaster,x,mid+1.38,z1+.065,x1-x0+.26,high-low+2.76,.13,'wall');
  for (const [edge,base,direction] of [[x0+.035,low,1],[x1-.035,mid,-1],[x,low,1],[x+.045,mid,-1]]) {
    const centerZ = z+run/2;
    kit.rail(palette.steel,edge,base+(mid-low)/2+.91,centerZ,run,direction*(mid-low));
  }
  // A double-sided central guard follows the pitches. Its collision stays
  // inside the divider while leaving the full width of the turn clear.
  kit.box(palette.steel,x,mid+.03,z+run/2,DIVIDER,.94+high-low,run,'wall');
  for (const [end,lane,y] of [[bottom,right,low],[top,left,high]]) {
    if (!end) continue;
    kit.box(null,lane,y+.49,z,LANE,.98,.08,'wall');
    kit.box(palette.steel,lane,y+.98,z,LANE,.065,.075);
    for (const dx of [-.52,-.17,.17,.52]) kit.box(palette.steel,lane+dx,y+.47,z,.045,.94,.06);
  }
  return [
    {x:left,z:z-.32,y:low},
    {x:left,z:z+run+.56,y:mid},
    {x:right,z:z+run+.56,y:mid},
    {x:right,z:z-.32,y:high},
  ];
}
