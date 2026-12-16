import * as T from 'three';
import { material, sign } from './buildings.js';
import { cutSlab } from './outskirts-stairs.js';
import { BLOCK, chunkAt } from './infinite-plan.js';
import { DIRECTIONS, GROUND_STEP, landTypes, onRoad, WATERLINE } from './outskirts-land.js';
import { failedRoad, fractureShift } from './outskirts-roads.js';
import { bridgeConcrete, deckSlab } from './outskirts-roadworks.js';

function shared(resource) {
  resource.userData.shared = true;
  return resource;
}

const soils = ['#8a8876','#7d7463','#586456','#8f8981'].map(color=>new T.Color(color));
const waterColor = new T.Color('#67828a');
const tint = new T.Color();
const position = new T.Vector3();
const dimensions = new T.Vector3();
const rotation = new T.Quaternion();
const transform = new T.Matrix4();
const basisX = new T.Vector3(1,0,0);
const direction = new T.Vector3();

function meshFrom(vertices,colors,uv,indices) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  if (colors) geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if (uv) geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if (indices) geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function clip(ring,axis,threshold,side) {
  return ring.flatMap((a,i)=>{
    const b = ring[(i+1)%ring.length], aIn = a[axis]*side<=threshold*side, bIn = b[axis]*side<=threshold*side;
    const next = aIn?[a]:[];
    if (aIn!==bIn) {
      const t = (threshold-a[axis])/(b[axis]-a[axis]);
      next.push(a.map((v,k)=>v+(b[k]-v)*t));
    }
    return next;
  });
}

function triangles(ring,emit) {
  for (let i=1;i+1<ring.length;i++) emit([ring[0],ring[i],ring[i+1]]);
}

export function landRenderer(turf,birch,scans) {
  const ground = shared(material('#f3eee5',.97,{vertexColors:true,map:turf}));
  const distant = shared(material('#ccc5b7',1,{vertexColors:true}));
  const water = shared(material('#c3d4d2',.46,{vertexColors:true,metalness:.16}));
  const time = {value:0};
  water.onBeforeCompile = shader=>{
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = 'varying vec2 vBankPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvBankPoint = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = 'uniform float uWaterTime;\nvarying vec2 vBankPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float swell = sin(vBankPoint.x*.51 + vBankPoint.y*.72 + uWaterTime*.88);
      float ripple = sin(vBankPoint.x*1.4 - vBankPoint.y*3.2 + uWaterTime*.64 + swell*.8);
      diffuseColor.rgb *= .93 + swell*.075 + ripple*.038;
    `);
  };
  const deadwood = shared(material('#625c50'));
  const reed = shared(material('#9a9473',1,{side:T.DoubleSide}));
  const steel = shared(material('#555957',.74));
  const concrete = bridgeConcrete;
  const rocks = scans.children.filter(node=>node.isMesh).map(node=>{
    const geometry = shared(node.geometry.clone());
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox, center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const footprint = Math.max(size.x,size.z);
    geometry.translate(-center.x,-bounds.min.y,-center.z).scale(1/footprint,1/footprint,1/footprint);
    return {geometry,mat:shared(node.material),height:size.y/footprint};
  });
  const cube = shared(new T.BoxGeometry());
  const stake = shared(new T.CylinderGeometry(.016,.055,1,5));
  const blade = shared(new T.PlaneGeometry(1,1));
  const roadShapes = new Map();

  function surface(rectangles,sample,{distance=false,waterVisible=true}={}) {
    const vertices=[], colors=[], uv=[], indices=[], waters=[], waterColors=[];
    const samples=new Map(), vertexAt=new Map();
    function soil(a,b,c) {
      const slope = Math.max(...[Math.abs(a[1]-b[1]),Math.abs(a[1]-c[1]),Math.abs(b[1]-c[1])])/
        Math.max(1,Math.hypot(a[0]-b[0],a[2]-b[2]),Math.hypot(a[0]-c[0],a[2]-c[2]));
      for (const [x,y,z] of [a,b,c]) {
        const key=`${x},${z}`;
        if (vertexAt.has(key)) {
          indices.push(vertexAt.get(key));
          continue;
        }
        const index=vertices.length/3;
        vertexAt.set(key,index);
        indices.push(index);
        vertices.push(x,y-.043,z);
        uv.push(x/BLOCK,z/BLOCK);
        const shade=.94+.07*Math.sin(x*.092+Math.cos(z*.08))+.045*Math.cos(z*.128-x*.047);
        tint.copy(y<WATERLINE+1.6 ? soils[2] : soils[0]);
        if (slope>.34) tint.lerp(soils[3],Math.min(.65,(slope-.34)*.85));
        if (Math.abs(y-WATERLINE)<.32) tint.lerp(soils[1],.72);
        tint.multiplyScalar(shade);
        colors.push(tint.r,tint.g,tint.b);
      }
      if (!waterVisible || Math.min(a[1],b[1],c[1])>=WATERLINE) return;
      triangles(clip([a,b,c],1,WATERLINE,1),face=>{
        for (const [x,y,z] of face) {
          waters.push(x,WATERLINE+.011,z);
          tint.copy(waterColor).lerp(soils[1],Math.max(0,1-(WATERLINE-y)/.84)*.23);
          waterColors.push(tint.r,tint.g,tint.b);
        }
      });
    }
    function point(x,z) {
      const key=`${x},${z}`;
      if (!samples.has(key)) samples.set(key,[x,sample(x,z),z]);
      return samples.get(key);
    }
    for (const {x0,x1,z0,z1} of rectangles) {
      const nw=point(x0,z0),ne=point(x1,z0),sw=point(x0,z1),se=point(x1,z1);
      soil(nw,sw,ne);
      soil(ne,sw,se);
    }
    const root = new T.Group();
    const geometry=meshFrom(vertices,colors,uv,indices);
    root.add(new T.Mesh(geometry,distance?distant:ground));
    if (waters.length) root.add(new T.Mesh(meshFrom(waters,waterColors),water));
    return root;
  }

  function terrain(grid,cuts) {
    const rectangles = [];
    for (let j=0;j<BLOCK;j+=GROUND_STEP) for (let i=0;i<BLOCK;i+=GROUND_STEP) {
      const cell = {x0:grid.x0+i,x1:grid.x0+i+GROUND_STEP,z0:grid.z0+j,z1:grid.z0+j+GROUND_STEP};
      if (!cuts.length) rectangles.push(cell);
      else rectangles.push(...cuts.reduce((parts,hole)=>parts.flatMap(part=>cutSlab(part,hole)),[cell]));
    }
    return surface(rectangles,grid.at);
  }

  function horizon(land,cx,cz) {
    const ox=cx*BLOCK, oz=cz*BLOCK, rectangles=[];
    const step=12, edge=BLOCK*1.5, extent=edge+step*8;
    for (let z=-extent;z<extent;z+=step) for (let x=-extent;x<extent;x+=step) {
      if (Math.max(Math.abs(x+step/2),Math.abs(z+step/2))<edge) continue;
      rectangles.push({x0:ox+x,x1:ox+x+step,z0:oz+z,z1:oz+z+step});
    }
    const root=surface(land.survey ? rectangles.flatMap(rect=>cutSlab(rect,land.survey)) : rectangles,
      (x,z)=>land.height(land.describe(chunkAt(x),chunkAt(z)),x,z),{distance:true});
    const skirts=new Map();
    for (let dz=-1;dz<=1;dz++) for (let dx=-1;dx<=1;dx++) {
      if (!dx && !dz) continue;
      const desc=land.describe(cx+dx,cz+dz);
      if (desc.surveyed) continue;
      const tiles=[];
      for (let z=-BLOCK/2;z<BLOCK/2;z+=8) for (let x=-BLOCK/2;x<BLOCK/2;x+=8) {
        tiles.push({x0:desc.ox+x,x1:desc.ox+x+8,z0:desc.oz+z,z1:desc.oz+z+8});
      }
      const skirt=surface(tiles,(x,z)=>land.height(desc,x,z),{distance:true});
      skirts.set(`${cx+dx},${cz+dz}`,skirt);
      root.add(skirt);
    }
    root.userData.skirts=skirts;
    return root;
  }

  function clipRoad(template,mask) {
    const key = `${template.name}/${mask}`;
    if (roadShapes.has(key)) return roadShapes.get(key);
    const source = template.geometry;
    const vertex = i=>[source.attributes.position.getX(i),source.attributes.position.getY(i),source.attributes.position.getZ(i),
      source.attributes.uv.getX(i),source.attributes.uv.getY(i)];
    const areas = [[-8,8,-6,6],[-8,8,-32,-6],[8,32,-6,6],[-8,8,6,32],[-32,-8,-6,6]]
      .filter((_,i)=>i===0 || Boolean(mask&(1<<(i-1))));
    const faces = [];
    for (let i=0;i<source.index.count;i+=3) {
      const ring = [0,1,2].map(at=>vertex(source.index.getX(i+at)));
      if (mask===15) faces.push(ring);
      else for (const [x0,x1,z0,z1] of areas) {
        const shape = clip(clip(clip(clip(ring,0,x0,-1),0,x1,1),2,z0,-1),2,z1,1);
        triangles(shape,face=>faces.push(face));
      }
    }
    const sample = [];
    // Long road triangles are divided before warping so the deck stays near its collision surface.
    function divide(face,pass=0) {
      const [a,b,c] = face;
      const sides = [[a,b,c],[b,c,a],[c,a,b]];
      const [i,j,k] = sides.reduce((best,side)=>length(side)>length(best)?side:best,sides[0]);
      if (length([i,j])<=4 || pass>=8) { sample.push(face); return; }
      const mid = i.map((value,n)=>(value+j[n])/2);
      divide([i,mid,k],pass+1);
      divide([mid,j,k],pass+1);
    }
    const length = ([a,b])=>Math.hypot(a[0]-b[0],a[2]-b[2]);
    for (const face of faces) divide(face);
    roadShapes.set(key,sample);
    return sample;
  }

  function street(template,land,block,mat) {
    const vertices=[], uvs=[];
    function emit(face) {
      for (const [x,y,z,u,v] of face) {
        const wx=block.ox+x,wz=block.oz+z;
        vertices.push(wx,y+template.position.y+land.grade(block,wx,wz),wz);
        uvs.push(u,v);
      }
    }
    const damage = block.washout;
    for (const face of clipRoad(template,block.mask)) {
      if (block.inn) {
        triangles(clip(face,2,17.60,-1),emit);
        continue;
      }
      if (!damage) {
        emit(face);
        continue;
      }
      triangles(clip(face,2,-6.25,1),emit);
      triangles(clip(face,2,6.25,-1),emit);
      const left=damage.left-block.ox,right=damage.right-block.ox;
      for (let i=1;i<damage.cuts.length;i++) {
        const a=damage.cuts[i-1], b=damage.cuts[i];
        const strip=clip(clip(face,2,a.z,-1),2,b.z,1)
          .map(([x,y,z,u,v])=>[x-fractureShift(a,b,z),y,z,u,v]);
        const unclipped=triangle=>emit(triangle.map(([x,y,z,u,v])=>[x+fractureShift(a,b,z),y,z,u,v]));
        triangles(clip(strip,0,left,1),unclipped);
        triangles(clip(strip,0,right,-1),unclipped);
      }
    }
    return new T.Mesh(meshFrom(vertices,null,uvs),mat);
  }

  function batches(root) {
    const objects = new Map();
    function save(geometry,mat) {
      const key = `${geometry.id}/${mat.id}`;
      let batch = objects.get(key);
      if (!batch) {
        batch = {geometry,mat,items:[]};
        objects.set(key,batch);
      }
      batch.items.push(transform.compose(position,rotation,dimensions).clone());
    }
    function add(geometry,mat,x,y,z,w,h,d,yaw=0,tilt=0) {
      position.set(x,y,z);
      dimensions.set(w,h,d);
      rotation.setFromEuler(new T.Euler(tilt,yaw,0));
      save(geometry,mat);
    }
    function beam(mat,x,y,z,dx,rise,dz,width,height) {
      position.set(x,y,z);
      direction.set(dx,rise,dz);
      dimensions.set(direction.length(),height,width);
      rotation.setFromUnitVectors(basisX,direction.normalize());
      save(cube,mat);
    }
    function flush() {
      for (const {geometry,mat,items} of objects.values()) {
        const mesh = new T.InstancedMesh(geometry,mat,items.length);
        items.forEach((instance,i)=>mesh.setMatrixAt(i,instance));
        root.add(mesh);
      }
    }
    return {add,beam,flush};
  }

  function bridges(root,land,grid,block,obstacles) {
    const {add,beam,flush} = batches(root);
    const {ox,oz,mask} = block;
    const hub = land.grade(block,ox,oz), below = grid.at(ox,oz);
    if (mask && hub-below>.8 && !failedRoad(block.washout,ox,oz)) {
      add(cube,concrete,ox,hub-.45,oz,14.9,.5,11.2);
      add(cube,concrete,ox,(hub+below)/2,oz,3.2,hub-below,3.2);
    }
    for (const [i,[dx,dz]] of DIRECTIONS.entries()) {
      if (!(mask&(1<<i))) continue;
      const width = dx?5.52:7.36;
      for (let offset=2;offset<32;offset+=2) {
        const center = offset+1, x=ox+dx*center, z=oz+dz*center;
        const a = dx ? x-1 : z-1, b = dx ? x+1 : z+1;
        if (failedRoad(block.washout,x,z) || (dx && z===0 && block.washout &&
          a<block.washout.right+1.25 && b>block.washout.left-1.25)) continue;
        const top=land.grade(block,x,z);
        const bottom = grid.at(x,z);
        for (const side of [-1,1]) {
          const bx=x+dz*width*side, bz=z+dx*width*side;
          const path = block.washout;
          if (dx && bz>0 && path &&
            Math.min(Math.abs(bx-path.west),Math.abs(bx-path.east))<path.width+1.01) continue;
          const y=land.grade(block,bx,bz);
          if (y-grid.at(bx,bz)<.8) continue;
          const low = land.grade(block,bx-dx,bz-dz), high = land.grade(block,bx+dx,bz+dz);
          const centerY = (low+high)/2;
          obstacles.push({x:bx,z:bz,w:dx?2.17:.19,d:dx?.19:2.17,bridge:true});
          beam(steel,bx,centerY+.85,bz,dx*2.02,high-low,dz*2.02,.086,.095);
          beam(steel,bx,centerY+.43,bz,dx*2.02,high-low,dz*2.02,.060,.071);
          add(cube,steel,bx,y+.43,bz,.095,.92,.095);
        }
        if (top-bottom>.8) {
          const around = dx ? z : x;
          const near = land.grade(block,dx?a:x,dx?z:a), far = land.grade(block,dx?b:x,dx?z:b);
          deckSlab(root,concrete,Boolean(dx),a,b,around-width,around+width,near-.10,far-.10,.40);
          if (offset%8===2) {
            for (const side of [-1,1]) {
              add(cube,concrete,x+dz*side*width*.64,(top+bottom)/2,z+dx*side*width*.64,
                1.25,top-bottom,1.25);
            }
          }
        }
      }
    }
    flush();
  }

  function wild(root,desc,grid,random,obstacles) {
    const {add,flush} = batches(root);
    const {type,ox,oz,mask} = desc;
    let marker, score = -Infinity, trees = 0, rocksPlaced = 0;
    const wet = ['lake','river','marsh'].includes(type);
    for (let i=0;i<200;i++) {
      const dx=(random()-.5)*59, dz=(random()-.5)*59, x=ox+dx, z=oz+dz, y=grid.at(x,z);
      if (onRoad(mask,dx,dz,1)) continue;
      if (desc.cutting && Math.abs(x-desc.cutting.x)<desc.cutting.width*.62 && z<-7 && z>-18) continue;
      const slope=Math.max(Math.abs(grid.at(x+.55,z)-y),Math.abs(grid.at(x,z+.55)-y));
      if (y>WATERLINE+.11 && slope<.32 && i<90) {
        const objective = wet ? -Math.abs(y-WATERLINE-.85)-Math.hypot(dx,dz)*.019 :
          type==='ridge' ? y*.12-Math.hypot(dx,dz)*.041 : -Math.hypot(dx,dz)*.058;
        if (objective>score) { marker={x,z,y}; score=objective; }
      }
      if (y<WATERLINE-.24) continue;
      if (y<WATERLINE+1.22) {
        for (let j=0;j<4;j++) {
          const h=.35+random()*.61;
          add(blade,reed,x+(random()-.5)*.72,y+h*.41,z+(random()-.5)*.72,.087,h,1,random()*6.28,(random()-.5)*.55);
        }
      } else if (rocksPlaced<(type==='ridge'?6:4) && (type==='ridge' || i%4===0) && (slope>.17 || random()<.24)) {
        rocksPlaced++;
        const width=.32+random()*(type==='ridge'?1.9:1.18), variation=random();
        const rock=rocks[i%rocks.length], scaleY=width*(.86+variation*.42);
        const yaw=random()*6.28, pitch=(random()-.5)*.42;
        add(rock.geometry,rock.mat,x,y-.12,z,width,scaleY,width,yaw,pitch);
        if (width>.92 && rock.height*scaleY>.45) obstacles.push({x,z,radius:width*.47});
      } else if (i<40 && trees<7 && random()<.31 && slope<.38) {
        trees++;
        const h = 2.6+random()*4.5;
        if (trees%3===0 && type!=='ridge') {
          const clone = birch.clone(true);
          clone.position.set(x,y-.10,z);
          clone.rotation.y = random()*6.28;
          clone.scale.multiplyScalar(.69+random()*.5);
          root.add(clone);
        } else {
          add(stake,deadwood,x,y+h/2,z,2.1,h,2.1,random()*6.28,.1);
          add(stake,deadwood,x+.17,y+h*.71,z,1.05,h*.44,1.05,random()*6.28,-.52);
          add(stake,deadwood,x-.12,y+h*.56,z,1.05,h*.34,1.05,random()*6.28,.69);
        }
        obstacles.push({x,z,radius:.33});
      }
    }
    if (marker) {
      const {x,y,z} = marker;
      const board = sign(landTypes[type].name.toUpperCase(),1.52,.42,'#373c38',
        {font:'bold 56px Arial',double:true,subtitle:'GREYWATER FIELD SURVEY'});
      board.position.set(x,y+1.25,z);
      board.rotation.y=.38;
      root.add(board);
      add(stake,steel,x,y+.58,z,1.9,1.22,1.9);
      obstacles.push({x,z,radius:.30});
    }
    flush();
    return marker;
  }

  function walkway(grid,land,block,{x1,z1,x2,z2,width},mat) {
    const x0=Math.min(x1,x2)-(x1===x2?width:.25)/2;
    const z0=Math.min(z1,z2)-(z1===z2?width:.25)/2;
    const maxX=Math.max(x1,x2)+(x1===x2?width:.25)/2;
    const maxZ=Math.max(z1,z2)+(z1===z2?width:.25)/2;
    const vertices=[], uvs=[];
    const tile = mat.userData.tileSize ?? [1.5,1.5];
    for (let x=x0;x<maxX-.001;x+=.7) for (let z=z0;z<maxZ-.001;z+=.7) {
      const east=Math.min(maxX,x+.7), south=Math.min(maxZ,z+.7);
      for (const [wx,wz] of [[x,z],[x,south],[east,z],[east,z],[x,south],[east,south]]) {
        const y = onRoad(block.mask,wx-block.ox,wz-block.oz) ? land.grade(block,wx,wz) : grid.at(wx,wz);
        vertices.push(wx,y+.035,wz);
        uvs.push(wx/tile[0],wz/tile[1]);
      }
    }
    return new T.Mesh(meshFrom(vertices,null,uvs),mat);
  }
  return {terrain,street,bridges,wild,horizon,walkway,rocks,cutRock:rocks[2],update:seconds=>{time.value=seconds;}};

}
