// SPDX-License-Identifier: MIT
import * as THREE from 'three';

export function verge(routes, terrain, parts, m, seed=916) {
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
  const coordinates = new Map([[m.grass,[]],[m.straw,[]]]);
  for (const { line, radius=0.22, density=3, accept=()=>true } of routes) {
    for (let j=1;j<line.length;j++) {
      const [ax,az]=line[j-1], [bx,bz]=line[j];
      const count=Math.ceil(Math.hypot(bx-ax,bz-az)*density);
      for(let i=0;i<count;i++) {
        const t=(i+random())/count;
        const x=THREE.MathUtils.lerp(ax,bx,t)+(random()-0.5)*radius;
        const z=THREE.MathUtils.lerp(az,bz,t)+(random()-0.5)*radius;
        if (!accept(x,z)) continue;
        const y=terrain(x,z);
        const blades=3+Math.floor(random()*6), length=0.14+random()*0.29;
        for(let k=0;k<blades;k++) {
          const a=random()*Math.PI*2, dx=Math.cos(a), dz=Math.sin(a);
          const h=length*(0.35+random()*0.66), lean=0.09+random()*0.10, width=0.011+random()*0.013;
          const baseX=x+dx*random()*0.11, baseZ=z+dz*random()*0.11;
          const p=[baseX+dz*width,y,baseZ-dx*width], q=[baseX-dz*width,y,baseZ+dx*width];
          const u=[baseX+dx*lean*0.44+dz*width*0.48,y+h*0.64,baseZ+dz*lean*0.44-dx*width*0.48];
          const v=[baseX+dx*lean*0.44-dz*width*0.48,y+h*0.64,baseZ+dz*lean*0.44+dx*width*0.48];
          const tip=[baseX+dx*lean,y+h,baseZ+dz*lean];
          coordinates.get(random()<0.67?m.straw:m.grass).push(...p,...q,...v,...p,...v,...u,...u,...v,...tip);
        }
      }
    }
  }
  for(const [material,positions] of coordinates) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
    geo.computeVertexNormals();
    parts.queue(geo,material);
  }
}


export function attach(parent, {routes, terrain, materials, seed}){
  const root = new THREE.Group();
  parent.add(root);
  verge(routes, terrain, {
    queue(geometry, material) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      root.add(mesh);
    },
  }, materials, seed);
  return {
    root, update() {},
    dispose() {
      root.removeFromParent();
      for (const mesh of root.children) mesh.geometry.dispose();
    },
  };
}
