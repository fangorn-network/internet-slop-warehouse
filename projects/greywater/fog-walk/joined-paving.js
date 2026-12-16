import * as T from 'three';

// Sample one footprint for the asphalt paths. Only the outer edge gets a
// shoulder, so a branch has the same height and texture as the main trail.
export function joinedPaving(paths,ground) {
  const step=.4, tiles=new Map(), vertices=new Map();
  const key=(i,j)=>i+','+j;
  for (const {line,width} of paths) for (let i=1;i<line.length;i++) {
    const [x,z,y]=line[i-1], [endX,endZ,endY]=line[i];
    const dx=endX-x, dz=endZ-z, length=dx*dx+dz*dz;
    if (length<.000001) continue;
    const radius=width/2, pad=radius+step*2+1;
    const segment={x,z,y,dx,dz,dy:endY-y,radius,length};
    const x0=Math.floor((Math.min(x,endX)-pad)/step), x1=Math.ceil((Math.max(x,endX)+pad)/step);
    const z0=Math.floor((Math.min(z,endZ)-pad)/step), z1=Math.ceil((Math.max(z,endZ)+pad)/step);
    for (let i=x0;i<=x1;i++) for (let j=z0;j<=z1;j++) {
      const id=key(i,j);
      if (!tiles.has(id)) tiles.set(id,{i,j,segments:[]});
      tiles.get(id).segments.push(segment);
    }
  }
  function sample(i,j) {
    const id=key(i,j);
    if (vertices.has(id)) return vertices.get(id);
    const x=i*step,z=j*step;
    let inside=-step*2, height=0, total=0;
    for (const leg of tiles.get(id)?.segments??[]) {
      const px=x-leg.x,pz=z-leg.z;
      const t=T.MathUtils.clamp((px*leg.dx+pz*leg.dz)/leg.length,0,1);
      const distance=Math.hypot(px-t*leg.dx,pz-t*leg.dz);
      const edge=leg.radius-distance;
      inside=Math.max(inside,edge);
      const weight=Math.max(0,1-distance/(leg.radius+1))**3;
      height+=(leg.y+t*leg.dy)*weight;
      total+=weight;
    }
    const natural=inside>-step*2?ground(x,z)+.028:height/Math.max(total,1e-6);
    const vertex={x,z,edge:inside,y:Math.max(natural,total?height/total+.029:natural)};
    vertices.set(id,vertex);
    return vertex;
  }
  const positions=[],uv=[],inset=[];
  function emit({x,y,z,edge}) {
    positions.push(x,y,z);
    uv.push(x*.31,z*.31);
    inset.push(edge);
  }
  function intersect(a,b) {
    const t=a.edge/(a.edge-b.edge);
    return {x:T.MathUtils.lerp(a.x,b.x,t),y:T.MathUtils.lerp(a.y,b.y,t),z:T.MathUtils.lerp(a.z,b.z,t),edge:0};
  }
  function clip(triangle) {
    const inside=[];
    for (let i=0;i<3;i++) {
      const a=triangle[i],b=triangle[(i+1)%3];
      if (a.edge>=0) inside.push(a);
      if ((a.edge>=0)!==(b.edge>=0)) inside.push(intersect(a,b));
    }
    for (let i=1;i+1<inside.length;i++) {
      emit(inside[0]);
      emit(inside[i]);
      emit(inside[i+1]);
    }
  }
  for (const {i,j} of tiles.values()) {
    const a=sample(i,j),b=sample(i,j+1),c=sample(i+1,j),d=sample(i+1,j+1);
    clip([a,b,c]);
    clip([c,b,d]);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.setAttribute('pavingInset',new T.Float32BufferAttribute(inset,1));
  mesh.computeVertexNormals();
  return mesh;
}
