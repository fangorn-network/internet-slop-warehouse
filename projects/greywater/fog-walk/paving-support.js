import * as THREE from 'three';

// Each query looks at the local part of the grade plan, independent of path length.
export function makePathBed(paths, bridgeSpan) {
  const tiles = new Map();
  const cellSize=8;
  for (const [i,{line,width}] of paths.entries()) {
    if(i===3) continue;
    const radius=width/2+1.5;
    for (let j=1;j<line.length;j++) {
      const a=line[j-1], b=line[j];
      if(i===4 && b[0]<bridgeSpan+2.5) continue;
      const minX=Math.floor((Math.min(a[0],b[0])-radius)/cellSize);
      const maxX=Math.floor((Math.max(a[0],b[0])+radius)/cellSize);
      const minZ=Math.floor((Math.min(a[1],b[1])-radius)/cellSize);
      const maxZ=Math.floor((Math.max(a[1],b[1])+radius)/cellSize);
      const dx=b[0]-a[0], dz=b[1]-a[1];
      const span=dx*dx+dz*dz;
      if(span<0.0001) continue;
      const segment={a,b,dx,dz,span,half:width/2,depth:i===2 || i===4 ? .093 : .019};
      for(let x=minX;x<=maxX;x++) for(let z=minZ;z<=maxZ;z++) {
        const key=x+':'+z;
        const nearby=tiles.get(key) ?? [];
        nearby.push(segment);
        tiles.set(key,nearby);
      }
    }
  }
  return (x,z,natural)=>{
    const segments=tiles.get(Math.floor(x/cellSize)+':'+Math.floor(z/cellSize));
    if(!segments) return natural;
    let blend=0, bed=natural;
    for(const {a,b,dx,dz,span,half,depth} of segments) {
      const t=THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/span,0,1);
      const offset=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
      const amount=1-THREE.MathUtils.smoothstep(offset,half*.8,half+1.35);
      if(amount<=blend) continue;
      blend=amount;
      bed=THREE.MathUtils.lerp(a[2],b[2],t)-depth;
    }
    return THREE.MathUtils.lerp(natural,bed,blend);
  };
}

export function slabEdges(surface, support) {
  const top=surface.getAttribute('position');
  const uvTop=surface.getAttribute('uv');
  const columns=surface.getAttribute('pavingInset') ? 4 : 2;
  const rows=top.count/columns;
  const xyz=[], uv=[];
  function point(index,offset) {
    const x=top.getX(index), y=top.getY(index), z=top.getZ(index);
    xyz.push(x,y-offset,z);
    uv.push(uvTop.getX(index)+uvTop.getY(index)*.61,y*.75-offset*.75);
  }
  for (const column of [0,columns-1]) for(let row=1;row<rows;row++) {
    const a=(row-1)*columns+column,b=row*columns+column;
    const depth=index=>Math.max(.105,top.getY(index)-support(top.getX(index),top.getZ(index))+0.02);
    const downA=depth(a),downB=depth(b);
    if(column===0) {
      point(a,0); point(a,downA); point(b,0);
      point(b,0); point(a,downA); point(b,downB);
    } else {
      point(a,0); point(b,0); point(a,downA);
      point(b,0); point(b,downB); point(a,downA);
    }
  }
  const result=new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  result.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  result.computeVertexNormals();
  return result;
}
