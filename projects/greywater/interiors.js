import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const files = {
  sofa: 'haven/ph-sofa-02.glb',
  armchair: 'lite/ph-armchair-01-lite.glb',
  bed: 'lite/hotel-king-bed-lite.glb',
  table: 'haven/ph-woodentable-01.glb',
  cabinet: 'haven/ph-painted-wooden-cabinet-02.glb',
  cone: 'grab3d/g3-traffic-cone.glb',
  shelf: 'lite/g3-grocery-shelf-lite.glb',
  crate: 'haven/ph-wooden-crate-01.glb',
  stool: 'lite/ph-bar-chair-round-01-lite.glb',
  lamp: 'lite/ph-desk-lamp-arm-01-lite.glb',
  serviceCar: 'lite/g3-1990s-station-wagon-lite.glb',
};

const homeFiles = {
  rug: '../projects/roadside-inn/assets/hotel-area-rug.glb',
  vanity: '../projects/roadside-inn/assets/hotel-vanity.glb',
  toilet: '../projects/roadside-inn/assets/hotel-toilet.glb',
  tub: '../projects/roadside-inn/assets/hotel-tub-shower.glb',
  toiletPaper: '../projects/roadside-inn/assets/hotel-tp-holder.glb',
  outlet: '../projects/roadside-inn/assets/hotel-outlet.glb',
  coffeeTable: 'haven/ph-modern-coffee-table-01.glb',
  tableLamp: '../projects/roadside-inn/assets/hotel-table-lamp.glb',
  sideTable: 'haven/ph-side-table-01.glb',
  mug: 'haven/cc0-ceramic-mug.glb',
  kettle: 'haven/ph-vintage-electric-kettle.glb',
  book: 'haven/ph-thrift-book.glb',
  cashRegister: 'haven/ph-cashregister-01.glb',
  pickup: 'lite/g3-1990s-pickup-truck-lite.glb',
};

const hotelFiles = Object.fromEntries([
  'checkin-pod','lobby-sofa-2-mobile','ice-machine','snack-vending-mobile','pool-chaise',
  'pool-rail','king-bed','nightstand','market-shelf','market-cooler-mobile','breakfast-bar','luggage-cart-brass-mobile',
].map(name=>[name,`../projects/roadside-inn/assets/hotel-${name}.glb`]));

export function loadFurnishings({ home = false, reference = false } = {}) {
  const sources = {...files};
  if (home) Object.assign(sources,homeFiles);
  if (reference) {
    for (const id of ['coffeeTable','tableLamp','sideTable','mug','kettle','book','vanity','toilet','tub','outlet','cashRegister','pickup']) sources[id] = homeFiles[id];
  }
  return loadModels(sources);
}

export function loadHotelFurnishings() {
  return loadModels(hotelFiles);
}

async function loadModels(sources) {
  const loader = new GLTFLoader();
  const entries = await Promise.all(Object.entries(sources).map(async ([id, file]) => {
    const { scene } = await loader.loadAsync(new URL(`../../parts/${file}`, import.meta.url).href);
    scene.traverse(object => {
      if (!object.isMesh) return;
      object.geometry.userData.shared = true;
      for (const mat of [object.material].flat()) mat.userData.shared = true;
    });
    const box = new T.Box3().setFromObject(scene);
    const size = box.getSize(new T.Vector3());
    return [id, { scene, size, center: box.getCenter(new T.Vector3()), bottom: box.min.y }];
  }));
  const models = Object.fromEntries(entries);
  if (models.book) {
    const scene=new T.Group(), book=models.book.scene.clone(true);
    book.rotation.z=Math.PI/2;
    scene.add(book);
    const box=new T.Box3().setFromObject(scene);
    models.flatBook={scene,size:box.getSize(new T.Vector3()),center:box.getCenter(new T.Vector3()),bottom:box.min.y};
  }
  return (id, parent, x, y, z, width, depth, angle = 0, returnPlacement = false) => {
    const template = models[id];
    const rotated = Math.abs(Math.sin(angle)) > .5;
    const scale = Math.min(width / (rotated ? template.size.z : template.size.x),
      depth / (rotated ? template.size.x : template.size.z));
    const model = template.scene.clone(true);
    model.scale.multiplyScalar(scale);
    model.position.sub(new T.Vector3(template.center.x, template.bottom, template.center.z).multiplyScalar(scale));
    const pivot = new T.Group();
    pivot.name = id;
    pivot.position.set(x,y,z);
    pivot.rotation.y = angle;
    pivot.add(model);
    parent.add(pivot);
    const height = scale * template.size.y;
    return returnPlacement ? { root: pivot, height } : height;
  };
}
