import * as T from 'three';

// Reuse Heartland's receptacle model and its wall/outlet/plug relationships.
export function duplexServices(kit,palette,furnish,lot,plan) {
  const devices=[], {box,root}=kit;
  const {trim,hardware,dark,rubber}=palette;
  const width=lot.width/2, front=-lot.depth/2, back=-front;
  const {handIn,entryX}=plan;
  function baseboard(axis,normal,wall,lo,hi,y,openings=[],wallInset=.087) {
    const at=wall+normal*(wallInset+.014);
    const strip=(a,b)=>{
      if (b-a<.05) return;
      const mid=(a+b)/2;
      if (axis==='x') {
        box(trim,mid,y+.062,at,b-a,.116,.028);
        box(trim,mid,y+.121,at-normal*.003,b-a,.013,.033);
      } else {
        box(trim,at,y+.062,mid,.028,.116,b-a);
        box(trim,at-normal*.003,y+.121,mid,.033,.013,b-a);
      }
    };
    let edge=lo+.09;
    for (const [center,span,bottom] of openings) {
      if (bottom>0) continue;
      strip(edge,center-span/2-.03);
      edge=center+span/2+.03;
    }
    strip(edge,hi-.09);
  }
  function register(x,y,z,yaw,wall=false) {
    const vent=new T.Group();
    vent.name=wall?'Exhaust grille':'Heat register';
    vent.position.set(x,y,z);
    vent.rotation.y=yaw;
    if (!wall) vent.rotation.x=-Math.PI/2;
    root.add(vent);
    function plate(mat,x,y,z,w,h,d) {
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
      mesh.position.set(x,y,z);
      vent.add(mesh);
    }
    plate(hardware,0,0,0,.304,.127,.014);
    plate(dark,0,0,.008,.265,.088,.006);
    for (let i=0;i<8;i++) plate(rubber,-.109+i*.031,0,.014,.011,.079,.008);
  }
  function outlet(id,x,y,z,yaw) {
    furnish('outlet',root,x,y,z,
      Math.abs(Math.sin(yaw))>.5?.025:.073,Math.abs(Math.sin(yaw))>.5?.073:.025,yaw);
    const forward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const at=new T.Vector3(x,y+.033,z).addScaledVector(forward,.022);
    devices.push({kind:'outlet',id,at,forward,floor:Math.floor(y/3)*3});
  }
  function switchPlate(floor) {
    const x=floor?handIn*(width-.188):entryX-handIn*.73, y=floor*3+1.19;
    const z=floor?2.52:front+.101;
    const group=new T.Group();
    group.name='Wall switch';
    group.position.set(x,y,z);
    if (floor) group.rotation.y=-handIn*Math.PI/2;
    root.add(group);
    const plate=new T.Mesh(new T.BoxGeometry(.073,.116,.014),trim);
    const toggle=new T.Mesh(new T.BoxGeometry(.015,.027,.018),hardware);
    toggle.position.z=.014;
    group.add(plate,toggle);
    devices.push({kind:'switch',id:`lighting-${floor}`,at:group.position.clone(),toggle,floor:floor*3});
  }
  for (const floor of [0,1]) {
    const y=floor*3;
    const lamp=plan.levels[floor].rooms[0].fixtures.find(item=>item.kind==='side-table');
    outlet(`lamp-${floor}`,lamp.x+handIn*.38,y+.275,front+.101,0);
    outlet(`side-${floor}`,-handIn*(width-.102),y+.28,floor?.25:-1.18,handIn*Math.PI/2);
    register(-handIn*.79,y+.033,front+.26,0);
    switchPlate(floor);
  }
  outlet('kitchen',handIn*.75,1.02,back-.101,Math.PI);
  outlet('vanity',-handIn*1.12,4.08,back-.101,Math.PI);
  register(-handIn*1.15,5.42,back-.103,Math.PI,true);
  register(-handIn*1.96,2.47,back-.103,Math.PI,true);
  return {baseboard,devices};
}
