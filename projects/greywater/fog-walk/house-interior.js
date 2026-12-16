import * as T from 'three';
import { BODY_RADIUS, contains, resolveFoot } from '../outskirts-stairs.js';
import { structureKit, wallOpening } from '../outskirts-structure.js';

const doorBox=new T.BoxGeometry();
const within=(v,a,b)=>Math.max(a,Math.min(b,v));

export function furnishSurveyHouse(parent,house,layout,m,furnish) {
  const {x,y,z,yaw,type}=layout;
  const {rooms,solids,floors}=house;
  const shell=new T.Group();
  shell.name=`${type} home`;
  shell.position.set(x,y,z);
  shell.rotation.y=yaw;
  parent.add(shell);

  const kit=structureKit('Rooms');
  const {box}=kit;
  shell.add(kit.root);
  function prop(id,px,py,pz,w,d,yaw=0) {
    const height=furnish(id,kit.root,px,py,pz,w,d,yaw);
    solids.push({x0:px-w/2,x1:px+w/2,z0:pz-d/2,z1:pz+d/2,y0:py,y1:py+height});
  }
  for (const {x0,x1,z0,z1,y1,top,kind} of rooms) {
    const width=x1-x0, depth=z1-z0, mx=(x0+x1)/2, mz=(z0+z1)/2;
    box(kind==='garage'?m.stone:m.plywood,mx,y1-.006,mz,width-.12,.029,depth-.10);
    box(m.plaster,mx,top-.15,mz,width-.13,.07,depth-.13);
    for (const x of [x0+.105,x1-.105]) box(m.darkTrim,x,y1+.069,mz,.033,.13,depth-.19);
    box(m.darkTrim,mx,y1+.069,z0+.105,width-.20,.13,.033);
    if (kind==='porch') {
      if (width>3) prop('cabinet',x0+.52,y1,z0+.49,.66,.56);
      continue;
    }
    if (kind==='garage') {
      prop('shelf',x1-.48,y1,z0+.92,.58,1.4,Math.PI/2);
      prop('crate',x0+.64,y1,z0+.48,.58,.55);
      continue;
    }
    const partition=width>3.65 && depth>5.5;
    const divider=z0+depth*.46;
    if (partition) {
      wallOpening(kit,m.plaster,'x',divider,x0+.06,x1-.06,y1,top-y1-.14,
        [[mx,1.36,0,2.04]],.13);
      prop('bed',x0+1.01,y1,z0+1.02,1.49,1.77,Math.PI);
      prop('cabinet',x1-.60,y1,z0+.47,.84,.59);
      prop('sofa',x1-.50,y1,(divider+z1)/2,.76,Math.min(1.78,(z1-divider)*.7),-Math.PI/2);
      prop('sideTable',x0+.51,y1,divider+.59,.55,.54);
      if (width>5.4) prop('coffeeTable',x1-1.57,y1,(divider+z1)/2,.57,1.04,-Math.PI/2);
    } else {
      prop('cabinet',x1-.50,y1,z0+.51,.58,.56);
      prop('armchair',x0+.53,y1,z0+Math.min(1.32,depth*.31),.68,.69,.24);
    }
  }
  solids.push(...kit.solids);
  kit.finish();
  kit.root.visible=false;

  const doorways=house.doors.map(door=>{
    const garage=door.kind==='garage';
    const leaf=new T.Group();
    const head=garage?door.height:0;
    leaf.position.set(door.x-door.width/2,door.y+head,door.z);
    shell.add(leaf);
    function panel(mat,x,y,z,w,h,d) {
      const mesh=new T.Mesh(doorBox,mat);
      mesh.position.set(x,y-head,z);
      mesh.scale.set(w,h,d);
      leaf.add(mesh);
    }
    panel(m.darkTrim,door.width/2,door.height/2,0,door.width-.044,door.height-.035,.061);
    if (garage) {
      for(let i=1;i<5;i++) panel(m.dark,door.width/2,door.height*i/5,.032,door.width-.074,.018,.012);
    } else {
      panel(m.trim,door.width*.5,.53,.034,door.width-.27,.55,.018);
      panel(m.glass,door.width*.5,door.height-.55,.034,door.width-.27,.58,.018);
      panel(m.gutter,door.width-.12,1,.054,.061,.046,.061);
    }
    let open=false;
    function distance(x,z,angle) {
      const dx=x-leaf.position.x,dz=z-door.z, vx=Math.cos(angle),vz=-Math.sin(angle);
      const along=within(dx*vx+dz*vz,0,door.width);
      return Math.hypot(dx-along*vx,dz-along*vz);
    }
    return {...door,garage,
      get open(){return open;},
      blocks(x,y,z) {
        return (!garage||!open) && y>=door.y-.30 && y<door.y+door.height &&
          distance(x,z,leaf.rotation.y)<BODY_RADIUS+.032;
      },
      toggle(px,pz) {
        if (!garage) {
          for(let i=0;i<=8;i++) if(distance(px,pz,i*Math.PI/16)<BODY_RADIUS+.045) return false;
          leaf.rotation.y=open?0:Math.PI/2;
        } else {
          if (open && distance(px,pz,0)<BODY_RADIUS+.045) return false;
          leaf.rotation.x=open?0:Math.PI/2;
        }
        open=!open;
        return true;
      },
    };
  });
  const radius=Math.max(...floors.map(f=>Math.hypot(Math.max(-f.x0,f.x1),Math.max(-f.z0,f.z1))))+1.5;
  return {
    x,y,z,type,radius,doorways,rooms,world:house.world,
    detail:kit.root,
    addPorchLamp() {
      const entry=doorways.find(door=>!door.garage);
      if (!entry) return () => {};
      const fixture=new T.Group();
      fixture.name='Voss porch light';
      fixture.position.set(entry.x+entry.width/2+.20,entry.y+1.89,entry.z+.13);
      shell.add(fixture);
      const glass=new T.MeshStandardMaterial({
        color:'#93836a', roughness:.58, emissive:'#ffb969', emissiveIntensity:0,
      });
      const shade=new T.Mesh(doorBox,glass);
      shade.scale.set(.18,.16,.11);
      fixture.add(shade);
      for (const height of [-.085,.085]) {
        const edge=new T.Mesh(doorBox,m.darkTrim);
        edge.scale.set(.204,.032,.127);
        edge.position.y=height;
        fixture.add(edge);
      }
      const spill=new T.PointLight('#ffbc75',0,5.5,2);
      spill.position.set(0,-.072,.24);
      fixture.add(spill);
      return on=>{
        glass.emissiveIntensity=on?2.0:0;
        spill.intensity=on?12:0;
      };
    },
    inside(px,py,pz) {
      const [ax,az]=house.local(px,pz);
      return rooms.find(room=>contains(room,ax,az) && py-y>=room.y1-.16 && py-y<room.top);
    },
    support(px,py,pz,ground) {
      const [ax,az]=house.local(px,pz), ay=py-y;
      if (doorways.some(door=>door.blocks(ax,ay,az))) return null;
      const inside=rooms.some(room=>contains(room,ax,az));
      const height=resolveFoot(ax,az,ay,[{x:ax,y:ay,z:az,solids,floors}],
        inside?[]:Math.abs(ground-py)>.195?[T.MathUtils.clamp(ground-py,-.19,.19)+ay]:[ground-y]);
      return height===undefined?null:height+y;
    },
    nearby(px,py,pz) {
      const [ax,az]=house.local(px,pz);
      const door=doorways.find(door=>Math.abs(py-y-door.y)<.55 &&
        Math.hypot(Math.max(0,Math.abs(door.x-ax)-door.width/2),door.z-az)<1.23);
      return door && {door,toggle:()=>door.toggle(ax,az)};
    },
  };
}
