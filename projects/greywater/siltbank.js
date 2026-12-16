import * as T from 'three';
import { createCrossing } from './fog-walk/crossing.js';
import { haze } from './fog-walk/river.js';
import { look } from './fog-walk/look.js';
import { placeNames } from './fog-walk/place-names.js';
import { chunkAt } from './infinite-plan.js';
import { WATERLINE } from './outskirts-land.js';

// The surveyed district owns whole streaming tiles. The regional arterial meets
// its two approaches at tile edges, on the same datum as the procedural road.
export const siltbankBounds = {x0:160,x1:864,z0:-224,z1:224};
const offset = new T.Vector3(352,WATERLINE-.055,0);

export async function addSiltbank(scene,land,furnish) {
  const root=new T.Group();
  root.name='Siltbank surveyed crossing';
  root.position.copy(offset);
  scene.add(root);
  const {x0,x1,z0,z1}=siltbankBounds;
  const outside=(x,z)=>land.describe(chunkAt(x),chunkAt(z));
  const join={
    bounds:{x0:x0-offset.x,x1:x1-offset.x,z0,z1},
    grade(x) {
      const edge=x+offset.x;
      const block=outside(edge+(x<0?-.01:.01),0);
      return land.grade(block,edge,0)-offset.y-.014;
    },
    ground(x,z) {
      x+=offset.x;
      const edges=[x-x0,x1-x,z-z0,z1-z];
      switch (edges.indexOf(Math.min(...edges))) {
        case 0: return land.height(outside(x0-.01,z),x0,z)-offset.y+.022;
        case 1: return land.height(outside(x1+.01,z),x1,z)-offset.y+.022;
        case 2: return land.height(outside(x,z0-.01),x,z0)-offset.y+.022;
        default: return land.height(outside(x,z1+.01),x,z1)-offset.y+.022;
      }
    },
  };
  const crossing=await createCrossing(scene,{root,join,offset,furnish:await furnish});
  haze.hazeDatum.value=offset.y;
  crossing.water.material.uniforms.hazeDatum.value=offset.y;
  const planes=[
    new T.Plane(new T.Vector3(1,0,0),-x0),new T.Plane(new T.Vector3(-1,0,0),x1),
    new T.Plane(new T.Vector3(0,0,1),-z0),new T.Plane(new T.Vector3(0,0,-1),z1),
  ];
  const clipped=new Map(), bounds=new T.Box3();
  root.updateMatrixWorld(true);
  root.traverse(object=>{
    if (!object.isMesh || object===crossing.water || Array.isArray(object.material) || object.material.userData.shared) return;
    const source=object.isInstancedMesh?object:object.geometry;
    if (!source.boundingBox) source.computeBoundingBox();
    bounds.copy(source.boundingBox).applyMatrix4(object.matrixWorld);
    if (bounds.min.x<x0-.001 || bounds.min.z<z0-.001 || bounds.max.x>x1+.001 || bounds.max.z>z1+.001) {
      if (!clipped.has(object.material)) {
        const material=object.material, edge=material.clone();
        edge.onBeforeCompile=material.onBeforeCompile;
        edge.customProgramCacheKey=material.customProgramCacheKey.bind(material);
        edge.clippingPlanes=planes;
        clipped.set(material,edge);
      }
      object.material=clipped.get(object.material);
    }
  });
  const point=([x,z,y])=>({x:x+offset.x,y:y+offset.y,z});
  const spawn=point(crossing.spawn);
  const junction=point(crossing.model.paths[2].line.find(([x])=>x>=crossing.junction[0]));
  const westRoad={x:x0-9,z:0};
  const fork=crossing.model.paths[1].line.at(-1);
  const connector=point(fork);
  const connectorTop=point(crossing.model.paths[1].line[0]);
  const routes=[
    ...crossing.model.paths.map(path=>({line:path.line.map(point),trail:true})),
    ...crossing.model.roads.slice(6).map(road=>({line:road.line.map(point)})),
    {line:[{x:x0,z:0},{x:x1,z:0}]},
  ];
  const {model,water,roadSurface}=crossing;
  return {
    root,spawn,junction,westRoad,connector,connectorTop,routes,homes:crossing.homes,park:placeNames.park,expressway:placeNames.expressway,
    onStreet({x,y,z}) {
      const local=x-offset.x;
      return model.onCorridor(local,z,4) && Math.abs(y-model.deckAt(local,z)-offset.y)<.7;
    },
    inside({x,y,z}) {
      return crossing.homes.some(home=>Math.abs(x-offset.x-home.x)<home.radius &&
        Math.abs(z-home.z)<home.radius && home.inside(x-offset.x,y-offset.y,z));
    },
    nearby({x,y,z}) {
      for (const home of crossing.homes) {
        if (Math.abs(x-offset.x-home.x)>home.radius || Math.abs(z-home.z)>home.radius) continue;
        const entry=home.nearby(x-offset.x,y-offset.y,z);
        if (entry) return entry;
      }
    },
    drawRoutes(ctx,xAt,zAt) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(xAt(x0),zAt(z0),xAt(x1)-xAt(x0),zAt(z1)-zAt(z0));
      ctx.clip();
      for (const {line,trail} of routes) {
        ctx.strokeStyle=trail?'#aba58d':'#b3aa92';
        ctx.lineWidth=trail?1.5:2.5;
        ctx.setLineDash(trail?[3,2]:[]);
        ctx.beginPath();
        ctx.moveTo(xAt(line[0].x),zAt(line[0].z));
        for (let i=1;i<line.length;i++) ctx.lineTo(xAt(line[i].x),zAt(line[i].z));
        ctx.stroke();
      }
      ctx.restore();
    },
    ground:(x,z)=>model.groundFoot(x-offset.x,z)+offset.y,
    outdoorFloor(x,z) {
      const local=x-offset.x;
      return model.level(local,z,model.groundFoot(local,z))+offset.y;
    },
    road:(x,z)=>model.onCorridor(x-offset.x,z),
    paved:(x,z)=>crossing.isPaved(x-offset.x,z)||model.onCorridor(x-offset.x,z),
    move(x,z,y) {
      const next=crossing.move(x-offset.x,z,y-offset.y);
      if (next!==null) return next+offset.y;
    },
    drive(x,z) {
      const local=x-offset.x;
      if (!model.onCorridor(local,z)) return;
      const [north,south]=model.roadEdges(local);
      if (z<north+.55 || z>south-.55) return;
      return model.deckAt(local,z)+offset.y;
    },
    update(renderer,camera,now,fog,reflections) {
      const {x,z}=camera.position;
      haze.mistColor.value.copy(fog.color);
      haze.hazeShape.value.y=look.fog.scale*fog.thickness;
      root.visible=Math.hypot(Math.max(x0-x,x-x1,0),Math.max(z0-z,z-z1,0))<135;
      if (!root.visible) return;
      for (const home of crossing.homes) home.detail.visible=Math.hypot(x-offset.x-home.x,z-home.z)<26;
      water.material.uniforms.color.value.copy(fog.color);
      water.material.uniforms.hazeShape.value.copy(haze.hazeShape.value);
      water.material.uniforms.time.value=now/1000;
      water.material.uniforms.reflectionEnabled.value=Number(reflections && x>offset.x-31 && x<offset.x+440);
      if (reflections) roadSurface.update(renderer,camera,water,now);
    },
  };
}
