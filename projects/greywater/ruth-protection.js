import * as T from 'three';
import { microDetail } from './fog-walk/micro-detail.js';

export function sleeveWeights(mesh) {
  const {skinIndex,skinWeight}=mesh.geometry.attributes;
  if (!mesh.isSkinnedMesh || !skinIndex || !skinWeight) return;
  const joints=mesh.skeleton.bones.map(bone=>/hand|thumb|index|middle|ring|pinky/i.test(bone.name)?2:
    /(?:forearm|leftarm|rightarm)/i.test(bone.name)?1:0);
  const coverage=new Float32Array(skinIndex.count*2);
  for (let vertex=0;vertex<skinIndex.count;vertex++) {
    for (let influence=0;influence<4;influence++) {
      const kind=joints[skinIndex.getComponent(vertex,influence)];
      if (kind) coverage[vertex*2+kind-1]+=skinWeight.getComponent(vertex,influence);
    }
  }
  mesh.geometry=mesh.geometry.clone();
  mesh.geometry.setAttribute('fieldCoverage',new T.BufferAttribute(coverage,2));
}

export function attachProtection(root,head,neck) {
  const hood=new T.Group(), respirator=new T.Group();
  hood.name='Ruth’s storm hood';
  respirator.name='Ruth’s respirator';
  root.add(hood,respirator);
  const grain=microDetail();
  const finish=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({
    color,roughness,metalness,bumpMap:grain,bumpScale:.006,
  });
  const canvas=finish('#584c35',.91), seam=finish('#797054',.90);
  const rubber=finish('#292b25',.95), filter=finish('#6c614a',.83,.14);
  function part(group,geometry,material,x,y,z,sx=1,sy=1,sz=1) {
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.scale.set(sx,sy,sz);
    group.add(mesh);
    return mesh;
  }

  // A fabric shell with an open front. The back extends over the hair and the nape.
  const rings=[
    [1.401,.112,.120,-.075,1.18],[1.458,.111,.151,-.085,1.07],
    [1.521,.112,.171,-.093,.99],[1.593,.113,.157,-.070,.88],
    [1.654,.105,.116,-.029,.66],[1.706,.085,.086,-.027,.43],
    [1.743,.052,.051,-.035,.20],[1.754,.006,.010,-.040,0],
  ];
  const vertices=[],uv=[],indices=[],seams=[[],[]];
  const sides=26;
  for (const [row,[y,width,depth,crown,opening]] of rings.entries()) {
    for (let i=0;i<=sides;i++) {
      const u=i/sides, angle=opening+(Math.PI*2-2*opening)*u;
      const fold=1+.048*Math.sin(angle*8+row*.92)+.019*Math.cos(angle*13-row*.55);
      const x=Math.sin(angle)*width*fold, z=crown+Math.cos(angle)*depth*fold;
      vertices.push(x,y,z);
      uv.push(u*2,row/(rings.length-1));
      if (i===0||i===sides) seams[i===0?0:1].push(new T.Vector3(x,y,z));
      if (row&&i) {
        const a=row*(sides+1)+i;
        indices.push(a,a-1,a-sides-1,a-1,a-sides-2,a-sides-1);
      }
    }
  }
  const fabric=new T.BufferGeometry();
  fabric.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  fabric.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  fabric.setIndex(indices);
  fabric.computeVertexNormals();
  canvas.side=T.DoubleSide;
  hood.add(new T.Mesh(fabric,canvas));
  for (const points of seams) {
    hood.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),22,.0038,6),seam));
  }
  part(hood,new T.BoxGeometry(.136,.012,.041),canvas,0,1.672,.080).rotation.x=-.20;
  if (head) head.attach(hood);

  // Ruth keeps the half-mask on its lanyard in the lee of the tarp.
  const straps=new T.MeshStandardMaterial({color:'#51493b',roughness:.95});
  for (const s of [-1,1]) {
    const path=new T.CatmullRomCurve3([
      new T.Vector3(s*.070,1.453,.032),new T.Vector3(s*.072,1.377,.086),
      new T.Vector3(s*.048,1.304,.152),
    ]);
    respirator.add(new T.Mesh(new T.TubeGeometry(path,10,.005,6),straps));
  }
  part(respirator,new T.SphereGeometry(1,22,12),rubber,0,1.301,.147,.059,.049,.035);
  const canister=new T.CylinderGeometry(.021,.023,.023,20);
  for (const s of [-1,1]) {
    const fitting=part(respirator,canister,filter,s*.045,1.288,.171);
    fitting.rotation.set(Math.PI/2,0,s*.16);
    part(respirator,new T.TorusGeometry(.016,.0022,6,20),rubber,s*.045,1.288,.183);
    for (let i=-1;i<=1;i++) part(respirator,new T.BoxGeometry(.018,.0023,.002),rubber,s*.045,1.288+i*.005,.186);
  }
  if (neck) neck.attach(respirator);
}
