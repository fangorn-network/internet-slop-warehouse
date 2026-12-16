// SPDX-License-Identifier: CC0-1.0
import * as T from 'three';

export function makeTower({height=34,color='#a3b5b7',radius=7.5,legs=4,lettering}={}) {
  height=Math.max(14,Math.min(80,height));
  const root=new T.Group();
  root.name='Municipal water tower';
  const enamel=new T.MeshStandardMaterial({color,metalness:.29,roughness:.72});
  const steel=new T.MeshStandardMaterial({color:'#515e5b',metalness:.32,roughness:.78});
  const concrete=new T.MeshStandardMaterial({color:'#8d8a7c',roughness:1});
  const add=(geometry,material,x,y,z,name)=>{
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.name=name;
    root.add(mesh);
    return mesh;
  };
  function member(a,b,r,material=steel) {
    const axis=b.clone().sub(a);
    const midpoint=a.clone().addScaledVector(axis,.5);
    const mesh=add(new T.CylinderGeometry(r,r,axis.length(),6),material,midpoint.x,midpoint.y,midpoint.z,'Steel member');
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
  }

  const bottom=height-9.5;
  const wall=5.8;
  add(new T.CylinderGeometry(radius,radius,wall,24),enamel,0,bottom+wall/2,0,'Riveted tank');
  add(new T.CylinderGeometry(radius,.61*radius,2.1,24),enamel,0,bottom-1.05,0,'Tank sump');
  const dome=add(new T.SphereGeometry(radius,24,8,0,Math.PI*2,0,Math.PI/2),enamel,0,bottom+wall,0,'Tank roof');
  dome.scale.y=.40;
  for (const y of [bottom+.18,bottom+wall-.12]) {
    add(new T.CylinderGeometry(radius+.03,radius+.03,.12,24),steel,0,y,0,'Tank seam');
  }
  if (lettering) {
    const canvas=document.createElement('canvas');
    canvas.width=512;
    canvas.height=96;
    const ink=canvas.getContext('2d');
    ink.fillStyle='#343e3b';
    ink.font='700 56px sans-serif';
    ink.textAlign='center';
    ink.textBaseline='middle';
    ink.fillText(lettering,256,48,475);
    ink.globalCompositeOperation='destination-out';
    for (let i=0;i<68;i++) ink.fillRect(i*53%511,(i*373+i*i)%95,2+(i%5),1+(i%3));
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.94});
    add(new T.CylinderGeometry(radius+.014,radius+.014,1.12,20,1,true,Math.PI-.65,1.30),
      mat,0,bottom+wall*.59,0,'Municipal stencil');
  }
  const hoopY=bottom+wall-.85;
  const gangway=add(new T.RingGeometry(radius-.04,radius+.52,24),steel,0,hoopY,0,'Inspection catwalk');
  gangway.rotation.x=-Math.PI/2;
  const guard=new T.TorusGeometry(radius+.47,.038,5,32);
  for (const y of [.51,.98]) {
    add(guard,steel,0,hoopY+y,0,'Catwalk guardrail').rotation.x=Math.PI/2;
  }
  const posts=new T.InstancedMesh(new T.CylinderGeometry(.027,.027,1,5),steel,16);
  const transform=new T.Matrix4();
  for (let i=0;i<16;i++) {
    const a=i/16*Math.PI*2;
    transform.makeTranslation(Math.cos(a)*(radius+.47),hoopY+.5,Math.sin(a)*(radius+.47));
    posts.setMatrixAt(i,transform);
  }
  posts.name='Catwalk posts';
  root.add(posts);
  const ladderZ=radius+.29;
  for (const x of [-.23,.23]) {
    member(new T.Vector3(x,2.45,ladderZ),new T.Vector3(x,hoopY+1,ladderZ),.031);
    member(new T.Vector3(x,2.45,ladderZ),new T.Vector3(x,2.45,radius*.56),.060);
  }
  const rungs=new T.InstancedMesh(new T.BoxGeometry(.43,.027,.029),steel,Math.floor((hoopY-2.5)/.32));
  for (let i=0;i<rungs.count;i++) {
    transform.makeTranslation(0,2.52+i*.32,ladderZ);
    rungs.setMatrixAt(i,transform);
  }
  rungs.name='Inspection ladder rungs';
  root.add(rungs);

  const bent=Array.from({length:legs},(_,i)=>{
    const angle=i/legs*Math.PI*2+Math.PI/4;
    return new T.Vector2(Math.cos(angle)*radius*.8,Math.sin(angle)*radius*.8);
  });
  function at(foot,y) {
    const batter=1-.12*(y/bottom);
    return new T.Vector3(foot.x*batter,y,foot.y*batter);
  }
  for (const [i,foot] of bent.entries()) {
    const next=bent[(i+1)%bent.length];
    add(new T.BoxGeometry(.77,.19,.77),concrete,foot.x,.067,foot.y,'Concrete footing');
    member(at(foot,.14),at(foot,bottom),.18,enamel);
    for (const [low,high] of [[.9,(bottom-1)*.52],[(bottom-1)*.52,bottom-.75]]) {
      member(at(foot,low),at(next,high),.056);
      member(at(next,low),at(foot,high),.056);
      member(at(foot,high),at(next,high),.077);
    }
  }
  const riser=bent[0].clone().multiplyScalar(.76);
  const supplyTop=bottom-2.03;
  member(new T.Vector3(riser.x,.12,riser.y),new T.Vector3(riser.x,supplyTop,riser.y),.11);
  member(new T.Vector3(riser.x,supplyTop,riser.y),new T.Vector3(0,supplyTop,0),.11);
  add(new T.CylinderGeometry(.17,.17,.18,12),steel,riser.x,.17,riser.y,'Supply flange');
  return root;
}

export function attach(parent,opts={}) {
  const root=makeTower(opts);
  parent.add(root);
  return {root,update(){},dispose(){
    root.removeFromParent();
    const geometries=new Set(),materials=new Set();
    root.traverse(object=>{
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    geometries.forEach(geometry=>geometry.dispose());
    materials.forEach(material=>{material.map?.dispose();material.dispose();});
  }};
}
