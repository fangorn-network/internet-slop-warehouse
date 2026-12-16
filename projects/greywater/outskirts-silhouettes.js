import * as T from 'three';

const shared=asset=>{asset.userData.shared=true;return asset;};
const box=shared(new T.BoxGeometry());
const triangle=new T.Shape().moveTo(-.5,0).lineTo(.5,0).lineTo(0,1).closePath();
const gable=shared(new T.ExtrudeGeometry(triangle,{depth:1,bevelEnabled:false}).translate(0,0,-.5).rotateY(Math.PI/2));
const tank=shared(new T.CylinderGeometry(1,1,1,16));
const bowl=shared(new T.SphereGeometry(1,16,6,0,Math.PI*2,Math.PI/2,Math.PI/2));
const cap=shared(new T.ConeGeometry(1,1,16));
const surface=shared(new T.MeshStandardMaterial({roughness:.94}));
const siding=['#777962','#6e7268','#897d6d','#727d76'];
const masonry={market:'#736051',school:'#867057',diner:'#8e8471',hardware:'#848172',clinic:'#938e7f'};
const commerceHeight={market:3.52,diner:3.1,hardware:4.23};

export function districtSilhouettes(data) {
  const {terrain,lots}=data;
  const root=new T.Group();
  root.name='Distant buildings';
  const batch=new Map(), shape=new T.Object3D(), color=new T.Color();
  function part(geometry,paint,x,y,z,w,h,d,tilt=0) {
    if (!batch.has(geometry)) batch.set(geometry,[]);
    batch.get(geometry).push([paint,x,y,z,w,h,d,tilt]);
  }
  if (terrain.inn) {
    part(box,'#8f8171',terrain.ox,terrain.base+3.1,terrain.oz-16,54,6.2,19);
    part(box,'#4d504a',terrain.ox,terrain.base+6.28,terrain.oz-16,55,.25,19.5);
  }
  for (const lot of lots) {
    const {x,z,width:w,depth:d}=lot, y=terrain.base;
    if (lot.civic==='park') continue;
    if (lot.civic==='waterTower') {
      const center=z+lot.side*.55;
      const metal='#697471', frame='#545d55';
      part(tank,metal,x,y+20.18,center,3.04,2.10,3.04);
      part(bowl,metal,x,y+19.13,center,3.04,2.91,3.04);
      part(cap,metal,x,y+21.84,center,3.12,1.08,3.12);
      for (const dx of [-1.87,1.87]) for (const dz of [-1.87,1.87]) {
        part(box,frame,x+dx,y+9.28,center+dz,.24,18.56,.24);
      }
      part(tank,frame,x,y+18.65,center,3.42,.10,3.42);
      part(box,frame,x,y+8.3,center,.38,16.6,.38);
      continue;
    }
    if (lot.fireScar) {
      const char='#524b40';
      const side=lot.side;
      part(box,char,x,y+.27,z,w*.88,.54,d*.83);
      if(lot.fireScar==='collapse') {
        part(box,char,x-w*.43*side,y+1.08,z+d*.13*side,.31,2.16,d*.53);
        part(box,char,x+w*.21*side,y+.76,z+d*.42*side,w*.37,1.52,.28);
      } else part(box,char,x-w*.35*side,y+1.12,z+d*.31*side,.55,2.24,.61);
      continue;
    }
    const home=lot.kind==='cottage'||lot.kind==='duplex';
    const paint=home?siding[Math.floor(lot.tint*siding.length)]:masonry[lot.civic??lot.kind]??'#77786b';
    const h=lot.civic==='kennel'?2.9:lot.civic==='school'?3.39:lot.floors>1||lot.landmark?
      3*lot.floors+(lot.tower?.44:0):commerceHeight[lot.kind]??(w>11?3.6:2.78);
    part(box,paint,x,y+(h-.06)*.5,z,w,h+.06,d);
    if (home&&!lot.colonia&&!lot.tower) {
      const rise=lot.kind==='duplex'?(lot.floors>1?1.40:2.15):1.58;
      const run=d/2+.23;
      part(gable,paint,x,y+h,z,w,rise,d);
      for (const side of [-1,1]) part(box,'#464b46',x,y+h+rise/2,z+side*run/2,w+.45,.14,
        Math.hypot(run,rise),side*Math.atan2(rise,run));
    } else {
      part(box,'#50544f',x,y+h,z,w+.18,.14,d+.18);
    }
    const windowCount=w>=10?3:2;
    for (let level=0;level<lot.floors;level++) {
      const ey=y+level*3+1.64, front=z-lot.side*(d/2+.018);
      for (let i=0;i<windowCount;i++) {
        part(box,'#454d49',x+w*((i+.5)/windowCount-.5),ey,front,w/(windowCount*2.45),.85,.052);
      }
    }
  }
  for (const [geometry,rows] of batch) {
    const mesh=new T.InstancedMesh(geometry,surface,rows.length);
    for (const [i,[paint,x,y,z,w,h,d,tilt]] of rows.entries()) {
      shape.position.set(x,y,z);
      shape.scale.set(w,h,d);
      shape.rotation.x=tilt;
      shape.updateMatrix();
      mesh.setMatrixAt(i,shape.matrix);
      mesh.setColorAt(i,color.set(paint));
    }
    root.add(mesh);
  }
  return root;
}
