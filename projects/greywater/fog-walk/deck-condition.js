import * as THREE from 'three';

export const deckFailures = [
  [-156.2,5.92,1.13,.51,.073],[-139.6,-4.71,1.25,.56,.081],[-122.5,8.31,.88,.47,.10],
  [-109.3,-5.54,.91,.42,.073],[-100.7,7.73,1.16,.49,.061],[-94.4,-12.22,.68,.41,.055],
  [-73.7,8.44,1.15,.44,.089],[-63.35,-9.84,.79,.46,.075],[-46.3,4.31,1.29,.51,.098],
  [-25.5,-6.83,1.10,0.51,0.074],[-17.8,-8.11,0.71,0.43,0.065],[-8.72,-3.72,1.05,0.64,0.115],
  [-3.41,6.85,1.33,0.71,0.081],[5.46,-7.74,0.77,0.40,0.074],[13.7,-4.61,1.25,.54,.125],
  [19.2,-2.54,0.72,0.39,0.085],[27.88,1.22,0.91,0.62,0.123],[33.43,7.94,1.18,0.47,0.081],
  [49.31,-6.39,0.91,0.79,0.074],[55.77,4.43,1.37,0.69,0.102],[72.20,7.10,1.13,0.61,0.097],
  [100.74,-7.22,1.08,0.61,.104],[170.4,4.43,1.37,.69,.103],[266.2,-6.35,1.22,.61,.094], [434.6,-4.2,1.17,.60,.105], [459.7,4.86,1.21,.68,.09], [485.3,-6.33,.82,.48,.084],
];

export function wornDeck(grade,x,z,center=0) {
  let sink=0;
  for (const [cx,cz,l,w,depth] of deckFailures) {
    if (Math.abs(x-cx)>=l*1.15 || Math.abs(z-cz)>=w*1.15) continue;
    const xx=(x-cx)/l, zz=(z-cz)/w;
    const edge=1.0+0.13*Math.sin(8.1*xx+4.8*zz)*Math.cos(3.4*xx-8.3*zz);
    const d=Math.hypot(xx,zz)/edge;
    sink=Math.max(sink,(1-THREE.MathUtils.smoothstep(d,0.29,0.99))*depth);
  }
  const offset=Math.abs(z-center);
  const lane=Math.min(Math.abs(offset-5.83),Math.abs(offset-2.15));
  const rut=(1-THREE.MathUtils.smoothstep(lane,0.17,0.78))*(0.012+0.006*Math.sin(x*0.65));
  return grade(x)+0.02-sink-rut;
}

export function deckMesh(start,end,north,south,elevation,{step,columns=54}={}) {
  const vertices=[],uv=[],triangles=[];
  const rows=[];
  const cols=columns;
  for(let x=start;x<end;x+=step ?? (x< -36?0.46:x<89?0.29:x<125?0.57:2.15)) rows.push(x);
  rows.push(end);
  for(const [i,x] of rows.entries()) {
    const a=north(x),b=south(x);
    for(let j=0;j<=cols;j++) {
      const z=THREE.MathUtils.lerp(a,b,j/cols);
      vertices.push(x,elevation(x,z),z);
      uv.push(x*0.31,z*0.31);
      if(i===0 || j===0) continue;
      const end=i*(cols+1)+j, previous=end-cols-1;
      triangles.push(previous-1,previous,end-1,previous,end,end-1);
    }
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  return mesh;
}
