import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { material } from './buildings.js';
import { BLOCK } from './infinite-plan.js';
import { onRoad } from './outskirts-roads.js';

const models = [
  '../../parts/hearthwild/norway-spruce.glb',
  '../../parts/hearthwild/hawthorn-shrub.glb',
  './assets/streetlamp.glb',
  '../../parts/grab3d/g3-1990s-station-wagon.glb',
  '../../parts/grab3d/g3-1990s-pickup-truck.glb',
];

export async function loadVerges(birchModel) {
  const loader = new GLTFLoader();
  const [birch,...assets] = await Promise.all([
    birchModel,
    ...models.map(path=>loader.loadAsync(new URL(path,import.meta.url).href).then(model=>model.scene)),
  ]);
  const [spruce,shrub,streetlight,...cars] = assets;
  for (const scene of [birch,...assets]) scene.traverse(mesh=>{
    if (!mesh.isMesh) return;
    mesh.geometry.userData.shared = true;
    for (const mat of [mesh.material].flat()) mat.userData.shared = true;
  });
  const bounds = new T.Box3();
  const templates = cars.map(car=>{
    const pivot = new T.Group();
    pivot.rotation.y = Math.PI/2;
    pivot.add(car);
    bounds.setFromObject(pivot);
    pivot.scale.setScalar(1.88/(bounds.max.z-bounds.min.z));
    bounds.setFromObject(pivot);
    const center = bounds.getCenter(new T.Vector3());
    pivot.position.set(-center.x,-bounds.min.y,-center.z);
    pivot.updateMatrixWorld(true);
    const tires = [];
    pivot.traverse(mesh=>{
      if (!/_wheel_(?:fl|fr|rl|rr)$/i.test(mesh.name)) return;
      bounds.setFromObject(mesh);
      tires.push(bounds.getCenter(new T.Vector3()).setY(bounds.min.y));
    });
    return {pivot,tires};
  });
  const cube = new T.BoxGeometry(1,1,1);
  cube.userData.shared = true;
  const timber = material('#6b6050');
  const blacktop = material('#484b43');
  const iron = material('#4c534c',.62);
  const unpowered = material('#9e9690',.67);
  for (const mat of [timber,blacktop,iron,unpowered]) mat.userData.shared = true;

  return function dress(data,root,random,obstacles,ground=()=>0,road=ground,lamp=unpowered,hardware=[]) {
    const batches = new Map();
    const place = (mat,x,y,z,w,h,d)=>{
      if (!batches.has(mat)) batches.set(mat,[]);
      batches.get(mat).push([x,y+ground(x,z),z,w,h,d]);
    };
    function plant(model,x,z,scale,shiftX=0,shiftZ=0) {
      const clone = model.clone(true);
      clone.scale.multiplyScalar(scale);
      clone.rotation.y = random()*Math.PI*2;
      const fit=new T.Box3();
      for (const move of [0,.85,1.7,2.6,3.6]) {
        const px=x+move*shiftX,pz=z+move*shiftZ;
        if (onRoad(data.terrain.mask,px-data.ox,pz-data.oz,.68)) continue;
        if (data.lots.some(lot=>!lot.civic && ['garage','utility'].includes(lot.kind) &&
          Math.abs(px-lot.x)<(lot.width+1)/2+.3 && Math.abs(pz-lot.z-lot.side*(lot.depth/2+2.8))<2.6)) continue;
        clone.position.set(px,ground(px,pz)-.035,pz);
        fit.setFromObject(clone);
        if (fit.min.x<data.ox-BLOCK/2 || fit.max.x>data.ox+BLOCK/2 ||
          fit.min.z<data.oz-BLOCK/2 || fit.max.z>data.oz+BLOCK/2) continue;
        if (hardware.some(({x,z})=>fit.min.x<x+.65 && fit.max.x>x-.65 &&
          fit.min.z<z+.80 && fit.max.z>z-.80)) continue;
        if (data.lots.some(lot=>fit.min.x<lot.x+lot.width/2+.27 && fit.max.x>lot.x-lot.width/2-.27 &&
          fit.min.z<lot.z+lot.depth/2+.27 && fit.max.z>lot.z-lot.depth/2-.27)) continue;
        clone.name='Verge plant';
        root.add(clone);
        return {x:px,z:pz};
      }
    }
    for (const lot of data.lots) {
      if (lot.infill || data.depth>=2) continue;
      const {x,z,side,width,depth} = lot;
      const front = z-side*depth/2;
      const back = z+side*(depth/2+2.8);
      const industrial = !lot.civic && ['garage','utility'].includes(lot.kind);
      for (const direction of [-1,1]) {
        plant(shrub,x+direction*width*.33,front-side*(.16+random()*.25),.55+random()*.52,0,-side);
      }
      const treeX = x+(x>data.ox?1:-1)*(width*.50+2.2);
      const treeZ = front+side*(2+random()*7);
      if (lot.landmark!=='inn' && (!industrial || random()<.35)) {
        const tree=plant(data.colonia || random()<.53?birch:spruce,treeX,treeZ,.7+random()*.54,x>data.ox?1:-1,0);
        if (tree) obstacles.push({...tree,y:data.terrain?.base+ground(tree.x,tree.z),radius:.42});
        plant(shrub,treeX-.85,back,.9+random()*.47,0,side);
      }
      if (industrial) {
        place(blacktop,x,.003,back,width+1,.045,4.6);
        for (const dx of [-width*.36,width*.36]) place(iron,x+dx,.45,front-side*.57,.13,.9,.13);
      } else if (!lot.civic && data.depth<2) {
        const fenceW = width*.87;
        place(timber,x,.5,back,fenceW,.1,.09);
        place(timber,x,.84,back,fenceW,.1,.09);
        obstacles.push({x,z:back,y:data.terrain?.base+ground(x,back),w:fenceW+.48,d:.53});
        for (let i=0;i<=8;i++) place(timber,x+fenceW*(i/8-.5),.53,back,.12,1.06,.12);
      }
    }
    for (const side of [-1,1]) {
      const x = data.ox+side*(data.depth>=2?9.35:11.5+random()*2), z = data.oz+side*5.72;
      const light=streetlight.clone(true);
      const y=road(x,z)??ground(x,z);
      light.name='Cast-iron streetlamp';
      light.position.set(x,y-.012,z);
      light.rotation.y=side*Math.PI/2;
      light.traverse(mesh=>{
        if (mesh.isMesh && Array.isArray(mesh.material)) {
          mesh.material=mesh.material.map(mat=>mat.name.includes('_bulb')?lamp:mat);
        } else if (mesh.isMesh && mesh.material.name.includes('_bulb')) mesh.material=lamp;
      });
      root.add(light);
      obstacles.push({x,z,y:data.terrain?.base+y,radius:.22});
      if (random()<.82) {
        const carX = data.ox+side*(20+random()*6), carZ = data.oz+side*4.05;
        const holder = new T.Group();
        holder.name = 'Parked vehicle';
        const {pivot,tires} = templates[Math.floor(random()*templates.length)];
        if (tires.length!==4) continue;
        const yaw = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),side<0?Math.PI:0);
        const contacts = tires.map(tire=>tire.clone().applyQuaternion(yaw));
        const samples = contacts.map(tire=>road(carX+tire.x,carZ+tire.z));
        if (samples.some(height=>!Number.isFinite(height))) continue;
        const slope = axis => {
          const mean = contacts.reduce((sum,point)=>sum+point[axis],0)/contacts.length;
          let numerator=0,denominator=0;
          for (const [i,point] of contacts.entries()) {
            const offset=point[axis]-mean;
            numerator+=offset*samples[i];
            denominator+=offset**2;
          }
          return denominator ? numerator/denominator : 0;
        };
        const normal = new T.Vector3(-slope('x'),1,-slope('z')).normalize();
        holder.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),normal).multiply(yaw);
        const rotated = tires.map(tire=>tire.clone().applyQuaternion(holder.quaternion));
        const y = Math.max(...rotated.map(tire=>road(carX+tire.x,carZ+tire.z)-tire.y))+.009;
        if (!Number.isFinite(y)) continue;
        holder.position.set(carX,y,carZ);
        holder.add(pivot.clone(true));
        holder.userData.tires = rotated.map(tire=>[carX+tire.x,y+tire.y,carZ+tire.z]);
        root.add(holder);
        obstacles.push({x:carX,z:carZ,y:data.terrain.base+y,w:5.1,d:2.35});
      }
    }
    const transform = new T.Object3D();
    for (const [mat,boxes] of batches) {
      const mesh = new T.InstancedMesh(cube,mat,boxes.length);
      for (const [i,[x,y,z,w,h,d]] of boxes.entries()) {
        transform.position.set(x,y,z);
        transform.scale.set(w,h,d);
        transform.updateMatrix();
        mesh.setMatrixAt(i,transform.matrix);
      }
      root.add(mesh);
    }
  };
}
