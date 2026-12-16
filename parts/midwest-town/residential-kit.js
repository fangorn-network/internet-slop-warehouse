// SPDX-License-Identifier: MIT
import * as THREE from 'three';

export const houseTypes = {
  century: { width:10.4, depth:9.8, eave:4.08, rise:2.69, base:0.65, siding:0, roof:0, garage:'detached' },
  ranch: { width:13.2, depth:8.5, eave:2.77, rise:1.39, base:0.36, siding:1, roof:1, garage:'left' },
  cape: { width:8.8, depth:7.3, eave:3.23, rise:2.54, base:0.46, siding:2, roof:2, garage:'detached' },
  split: { width:12.9, depth:9.3, eave:3.20, rise:1.47, base:0.44, siding:3, roof:0, garage:'lower' },
  box: { width:10.9, depth:8.7, eave:2.73, rise:1.08, base:0.33, siding:4, roof:1, garage:'right' },
};

export function buildHouse(parts, m, { type, x, y, z, yaw = 0, width, depth, seed = 1, terrain = () => y, garage = true, walkable = false }) {
  const def = houseTypes[type];
  const w = width ?? def.width, d = depth ?? def.depth;
  const left = -w/2, right = w/2, front = d/2;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const house = new THREE.Matrix4().makeRotationY(yaw).setPosition(x,y,z);
  const world = (px,pz) => [x + px*c + pz*s, z - px*s + pz*c];
  const local = (wx,wz) => [(wx-x)*c-(wz-z)*s,(wx-x)*s+(wz-z)*c];
  const rooms=[], doors=[], solids=[], floors=[];
  function surface(x0,x1,z0,z1,y1,roomHeight=0,kind='room') {
    const floor={x0,x1,z0,z1,y0:y1-.14,y1,floor:true};
    floors.push(floor);
    if (roomHeight) rooms.push({...floor,top:y1+roomHeight,kind});
  }
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const walls = m.siding[seed % 7 === 0 ? 5 : def.siding];
  const roofing = m.roof[def.roof];
  roofing.side = THREE.DoubleSide;
  m.felt.side = THREE.DoubleSide;

  function box(px,py,pz,sx,sy,sz,mat, turn=0) {
    if (sx < 0.003 || sy < 0.003 || sz < 0.003) return;
    const g = new THREE.BoxGeometry(sx,sy,sz);
    const uv = g.getAttribute('uv'), n = g.getAttribute('normal'), p = g.getAttribute('position');
    for (let i=0;i<p.count;i++) {
      const up = Math.abs(n.getY(i)) > 0.5;
      const side = Math.abs(n.getX(i)) > 0.5;
      const [uRepeat,vRepeat]=mat.userData.facadeScan?mat.userData.tileSize:[1/.74,1/(up?.74:.57)];
      uv.setXY(i,(side?p.getZ(i)+pz:p.getX(i)+px)/uRepeat,(up?p.getZ(i)+pz:p.getY(i)+py)/vRepeat);
    }
    g.rotateY(turn);
    g.translate(px,py,pz);
    parts.queue(g,mat,house);
  }
  function skin(points, mat, uvs) {
    const vertices = [], uv = [];
    const indices = points.length === 3 ? [0,1,2] : [0,1,2,0,2,3];
    for (const i of indices) {
      vertices.push(...points[i]);
      const [vx, vy, vz] = points[i];
      const tile=mat.userData.facadeScan?mat.userData.tileSize:null;
      if (mat.userData.facadeScan && mat!==roofing) {
        const side=points.every(([x])=>Math.abs(x-points[0][0])<.01);
        uv.push((side?vz:vx)/tile[0],vy/tile[1]);
      } else if (tile && mat===roofing) uv.push(vx/tile[0],(vz+vy*.24)/tile[1]);
      else uv.push(...(uvs ? uvs[i] : [(vx+vz)*0.58, vy*0.53+vz*0.60]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    parts.queue(g,mat,house);
  }
  const collisions=[];
  const footprint = (x0,x1,z0,z1) => collisions.push([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([px,pz])=>world(px,pz)));

  function facade(x0,x1,base,top,edge,turn,openings, finish=walls, physical=false) {
    const cs=Math.cos(turn), sn=Math.sin(turn);
    const point=(px,py,offset)=>[px*cs+(edge+offset)*sn,py,-px*sn+(edge+offset)*cs];
    const strip=(lx,rx,ly,hy,mat=finish,offset=0,thickness=0.16)=>{
      box(...point((lx+rx)/2,(ly+hy)/2,offset),rx-lx,hy-ly,thickness,mat,turn);
    };
    function panel(a,b,bottom,head) {
      strip(a,b,bottom,head);
      if (physical && m.plaster) strip(a,b,bottom,head,m.plaster,-.086,.018);
    }
    function wall(a,b,bottom,head) {
      if (!physical || b<=a || head<=bottom) return;
      const [ax,,az]=point(a,bottom,-.082), [bx,,bz]=point(b,head,.082);
      const [cx,,cz]=point(a,bottom,.082), [dx,,dz]=point(b,head,-.082);
      solids.push({x0:Math.min(ax,bx,cx,dx),x1:Math.max(ax,bx,cx,dx),
        z0:Math.min(az,bz,cz,dz),z1:Math.max(az,bz,cz,dz),y0:bottom,y1:head});
    }
    let cursor=x0;
    for (const [px, bottom, desired, hh, style] of openings.toSorted((a,b)=>a[0]-b[0])) {
      const door=style==='door' || style==='garage';
      const ww=physical&&door?Math.min(desired,2*Math.min(px-cursor-.04,x1-px-.04)):desired;
      const a=px-ww/2, b=px+ww/2, up=bottom+hh;
      if((physical&&door&&ww<.58) || a<cursor+0.03 || b>x1-0.03 || up>top-0.015) continue;
      panel(cursor,a,base,top);
      panel(a,b,base,bottom);
      panel(a,b,up,top);
      wall(cursor,a,base,top);
      wall(a,b,door?up:base,top);
      cursor=b;
      if (!physical) strip(a,b,bottom,up,m.dark,-0.14,0.072);
      const condition=door?1:random();
      for(const edge of [a,b]) strip(edge-0.034,edge+0.034,bottom-0.03,up+0.055,m.trim,0.079,0.068);
      strip(a-0.04,b+0.04,up-0.018,up+0.054,m.trim,0.081,0.075);
      strip(a-0.07,b+0.07,bottom-0.07,bottom+0.013,m.trim,0.107,0.16);
      if (physical && !door) {
        for(const edge of [a,b]) strip(edge-.037,edge+.037,bottom,up,m.trim,-.101,.043);
        strip(a-.06,b+.06,bottom-.06,bottom+.017,m.trim,-.114,.133);
        strip(a-.045,b+.045,up-.013,up+.047,m.trim,-.101,.043);
      }
      if (physical && door) {
        const [doorX,doorY,doorZ]=point(px,bottom,0);
        doors.push({x:doorX,y:doorY,z:doorZ,width:ww,height:hh,kind:style});
      } else if (style==='garage') {
        for(let j=0;j<5;j++) {
          const lower=bottom+hh*j/5;
          strip(a+0.018,b-0.018,lower+0.005,lower+hh/5-0.012,m.darkTrim,0.004,0.07);
        }
      } else if (door) {
        strip(a+0.025,b-0.025,bottom+0.01,up-0.018,m.darkTrim,0.004,0.078);
        strip(a+0.16,b-0.16,bottom+0.26,bottom+0.81,m.trim,0.052,0.025);
        strip(a+0.13,b-0.13,bottom+1.02,up-0.18,m.glass,0.052,0.021);
        strip(b-0.12,b-0.07,bottom+0.94,bottom+0.98,m.gutter,0.075,0.036);
      } else if (condition<0.24) {
        const boards=style==='picture'?4:3;
        for(let j=0;j<boards;j++) {
          const low=bottom+0.015+j*hh/boards;
          strip(a-0.035,b+0.04,low,low+hh/boards-0.015,m.plywood,0.135,0.029);
        }
      } else {
        if(condition>=0.48) strip(a+0.027,b-0.027,bottom+0.035,up-0.027,
          physical?m.clearGlass??m.glass:m.glass,-0.015,0.03);
        else {
          skin([point(a+0.04,up-0.059,0.014),point(a+0.05,bottom+hh*0.45,0.014),
            point(a+ww*0.50,up-0.055,0.014)],m.shard);
          strip(a+0.027,b-0.027,bottom+0.02,bottom+0.14,m.glass,-0.015,0.027);
        }
        const middle=bottom+hh*(style==='picture'?0.74:0.48);
        strip(a+0.022,b-0.022,middle,middle+0.049,m.trim,0.051,0.034);
        if(style==='picture' || style==='porch') {
          const split=style==='picture'?[a+ww*0.24,b-ww*0.24]:[px];
          for(const post of split) strip(post-0.024,post+0.024,bottom+0.02,up-0.02,m.trim,0.056,0.034);
        }
      }
      if (!door) {
        const drip=0.31+random()*0.62, sy=bottom-0.075;
        skin([point(a-0.11,sy-drip,0.086),point(b+0.11,sy-drip,0.086),
          point(b+0.11,sy,0.086),point(a-0.11,sy,0.086)],m.runoff,[[0,0],[1,0],[1,1],[0,1]]);
      }
    }
    panel(cursor,x1,base,top);
    wall(cursor,x1,base,top);
  }

  function roof(px, z0,z1, span,eave,rise, frontExtension=0) {
    const overhang=0.33;
    const a=px-span/2-overhang, b=px+span/2+overhang, mid=(z0+z1)/2;
    const depth=(z1-z0)/2;
    const slope=rise/depth;
    for(const side of [-1,1]) {
      const extension=side>0 ? frontExtension : 0;
      const edge=side<0?z0-overhang:z1+overhang+extension;
      const ey=eave-(overhang+extension)*slope;
      const at=t=>[eave+rise-Math.abs(t-mid)*slope,t];
      const plane=(xa,xb,za,zb,offset,mat)=> {
          const [ya]=at(za), [yb]=at(zb);
        const sag=(x,z)=>extension>0 ? 0.085*Math.sin(Math.PI*(x-a)/(b-a)) *
          THREE.MathUtils.smoothstep(z,z1-0.20,edge) : 0;
        skin([[xa,ya+offset-sag(xa,za),za],[xb,ya+offset-sag(xb,za),za],
          [xb,yb+offset-sag(xb,zb),zb],[xa,yb+offset-sag(xa,zb),zb]],mat,
          [[xa*0.65,za*0.68],[xb*0.65,za*0.68],[xb*0.65,zb*0.68],[xa*0.65,zb*0.68]]);
      };
      const panels=extension>0?6:1;
      for(let i=0;i<panels;i++) {
        const xa=THREE.MathUtils.lerp(a,b,i/panels), xb=THREE.MathUtils.lerp(a,b,(i+1)/panels);
        plane(xa,xb,mid,edge,0,roofing);
        const cx=(xa+xb)/2, settle=extension>0?Math.sin((i+0.5)/panels*Math.PI)*0.075:0;
        box(cx,ey-0.022-settle,edge,xb-xa,0.135,0.093,m.darkTrim);
        box(cx,ey-0.077-settle,edge+side*0.057,xb-xa-0.008,0.081,0.091,i===1?m.rust:m.gutter);
      }
      for(let k=0;k<2;k++) {
        const xa=THREE.MathUtils.lerp(a+0.36,b-1.1,random()), za=mid+(edge-mid)*(0.33+random()*0.50);
        plane(xa,xa+0.26+random()*0.28,za,za+side*0.20,0.009,m.felt);
      }
      const down=(side<0?a:b)-side*0.13;
      box(down,ey/2,edge+side*0.038,0.075,ey,0.080,m.gutter);
      box(down,0.19,edge+side*0.053,0.076,0.17,0.084,m.rust);
    }
    skin([[a,eave+rise,mid],[b,eave+rise,mid],[b,eave+rise+0.036,mid+0.12],[a,eave+rise+0.036,mid+0.12]],roofing);
  }

  function body(px, xWidth,z0,z1,eave,rise,base,openings, finish=walls, { gableWindows=false, masonry=m.block, frontExtension=0 }={}) {
    const a=px-xWidth/2,b=px+xWidth/2;
    const start=Math.min(-0.22,...[[a,z0],[b,z0],[a,z1],[b,z1]].map(([tx,tz])=>terrain(...world(tx,tz))-y-0.13));
    box(px,(base+start)/2,(z0+z1)/2,xWidth,base-start,z1-z0,masonry);
    facade(a,b,base,frontExtension>0?eave-0.13:eave,z1,0,openings,finish,walkable);
    facade(-b,-a,base,eave,-z0,Math.PI,[[(-a-b)/2-0.85,base+0.60,0.64,0.92,'double']],finish,walkable);
    for(const side of [-1,1]) {
      const turn=side*Math.PI/2;
      const mx=-(z0+z1)/2*side;
      const depth=z1-z0;
      const sideEdge = side===1 ? b : -a;
      const windows = depth>4.5 ? [[mx-depth*0.24,base+0.59,0.75,1.18,'double'],[mx+depth*0.26,base+0.74,0.72,1.04,'double']] : [];
      facade(mx-depth/2,mx+depth/2,base,eave,sideEdge,turn,windows,finish,walkable);
      const back=side>0?z1:z0, ahead=side>0?z0:z1, x=side>0?b:a;
      const mid=(z0+z1)/2;
      const edge=x+side*0.003;
      skin([[edge,eave,back],[edge,eave,ahead],[edge,eave+rise,mid]],finish,[[0,eave*0.57],[depth*0.62,eave*0.57],[depth*0.31,(eave+rise)*0.57]]);
      if(gableWindows) {
        // Gable windows are mounted proud of the triangular end wall, with their own recess.
        for(const uz of [-0.63,0.63]) {
          box(x+side*0.06,eave+0.46,mid+uz,0.11,0.82,0.64,m.trim);
          box(x+side*0.122,eave+0.46,mid+uz,0.016,0.70,0.52,m.glass);
          box(x+side*0.137,eave+0.46,mid+uz,0.024,0.038,0.53,m.trim);
        }
      }
      for(const zz of [z0,z1]) box(x,eave/2+base/2,zz,0.105,eave-base,0.11,m.trim);
    }
    roof(px,z0,z1,xWidth,eave,rise,frontExtension);
    footprint(a,b,z0,z1);
    if (walkable) {
      const isGarage=openings.some(opening=>opening[4]==='garage');
      surface(a,b,z0,z1,base,eave-base,isGarage?'garage':'room');
      if (isGarage) {
        const door=doors.at(-1);
        if (door?.kind==='garage' && door.z===z1) entry(door.x,z1,base,door.width*.87);
      }
    }
  }

  const entry = (px, edge, height, width=1.18) => {
    if (walkable) {
      let low=terrain(...world(px,edge+1.2))-y;
      const count=Math.max(4,Math.ceil((height-low)/.146));
      const run=count*.28;
      low=Math.min(height,terrain(...world(px,edge+run+.10))-y);
      const door=doors.find(door=>Math.abs(door.x-px)<.12 && Math.abs(door.z-edge)<.02);
      if (door) door.approach={x:px,z:edge+run+.11};
      for(let i=count-1;i>=0;i--) {
        const z=edge+.14+i*.28;
        const h=height-(height-low)*i/count;
        const bed=Math.min(h-.045,terrain(...world(px,z))-y-.07);
        box(px,(h+bed)/2,z,width,h-bed,.30,m.stone);
        surface(px-width/2,px+width/2,z-.15,z+.15,h);
      }
      return count;
    }
    const steps=Math.max(1,Math.round(height/0.16));
    for(let i=0;i<steps;i++) {
      const h=height*(i+1)/steps;
      box(px,h/2,edge+0.14+(steps-i-1)*0.28,1.18,h,0.30,m.stone);
    }
    return steps;
  };
  if(type==='century') {
    const e=def.eave, r=def.rise;
    body(0,w,-front,front,e,r,def.base,[[-1.95,1.15,0.85,1.42,'double'],[0,0.65,0.89,2.07,'door'],[1.95,1.15,0.85,1.42,'double']],
      walls,{gableWindows:true,masonry:m.brick,frontExtension:2.16});
    const edge=front+2.16, l=left+0.16, h=right-0.16;
    box(0,0.16,(front+edge)/2,h-l,0.85,edge-front,m.block);
    const porchWindows=[[-0.06,0.62,0.93,2.12,'door']];
    for(const px of [-0.36,-0.25,-0.14,0.13,0.24,0.35]) porchWindows.push([px*w,1.51,w*0.095,1.17,'porch']);
    facade(l,h,0.58,2.80,edge,0,porchWindows,walls,walkable);
    for(const side of [-1,1]) {
      const a = side>0 ? -edge : front;
      facade(a,a+2.16,0.58,2.80,side>0?h:-l,side*Math.PI/2,[[a+1.08,1.51,1.52,1.13,'porch']],walls,walkable);
      const px=side>0?h:l;
      const frontZ=edge, backZ=front;
      const z0=side>0?frontZ:backZ,z1=side>0?backZ:frontZ;
      const roofAt=z=>e+r-r*z/front-0.045;
      skin([[px,2.80,z0],[px,2.80,z1],[px,roofAt(z1),z1],[px,roofAt(z0),z0]],walls);
    }
    const steps=entry(0,edge,0.62);
    for(const px of [-0.69,0.69]) {
      box(px,0.68,edge+0.10,0.07,1.19,0.07,m.darkTrim);
      box(px,0.40,edge+steps*0.28,0.07,0.80,0.07,m.darkTrim);
      const rail=new THREE.BoxGeometry(0.065,0.072,steps*0.32);
      rail.rotateX(0.36);
      rail.translate(px,1.05,edge+steps*0.15);
      parts.queue(rail,m.darkTrim,house);
    }
    footprint(l,h,front,edge);
    if (walkable) surface(l,h,front,edge,.62,2.18,'porch');
    const dz=front*0.58;
    const dormerBottom=e+r*(1-dz/front)-0.04;
    facade(-1.91,1.91,dormerBottom,dormerBottom+1.39,dz,0,
      [-1.32,-0.44,0.44,1.32].map(px=>[px,dormerBottom+0.23,0.66,0.91,'double']));
    for(const side of [-1,1]) skin([[side*1.91,dormerBottom,dz],[side*1.91,dormerBottom+1.39,dz],[side*1.91,dormerBottom+1.62,-0.28]],roofing);
    skin([[-2.05,dormerBottom+1.62,-0.29],[2.05,dormerBottom+1.62,-0.29],[2.05,dormerBottom+1.40,dz+0.25],[-2.05,dormerBottom+1.40,dz+0.25]],roofing);
    box(0,dormerBottom+1.41,dz+0.23,4.10,0.095,0.075,m.trim);
  } else if(type==='split') {
    body(-w*0.24,w*0.52,-front,front,def.eave+0.82,def.rise,def.base,
      [[-w*0.26,0.59,2.70,1.89,'garage']]);
    // The second bank of windows is independent of the garage bay beneath it.
    const splitTop=def.eave+0.82;
    box(-w*0.24,splitTop-0.65,front+0.092,1.64,0.69,0.057,m.trim);
    box(-w*0.24,splitTop-0.65,front+0.126,1.51,0.56,0.025,m.glass);
    box(-w*0.24,splitTop-0.65,front+0.143,0.045,0.59,0.021,m.trim);
    body(w*0.26,w*0.48,-front+0.48,front+0.12,def.eave,def.rise*0.86,0.66,
      [[w*0.12,0.66,0.90,2.08,'door'],[w*0.31,1.17,1.86,1.15,'picture']],m.siding[1]);
    entry(w*0.12,front+0.12,0.66);
  } else {
    const attached=garage && (type==='ranch'||type==='box');
    const wing=attached?w*0.29:0, sign=type==='ranch'?-1:1;
    const center=-sign*wing/2, houseWidth=w-wing;
    body(center,houseWidth,-front,front,def.eave,def.rise,def.base,[
      [center-houseWidth*0.32,def.base+0.65,houseWidth*0.27,type==='cape'?1.35:1.14,type==='cape'?'double':'picture'],
      [center+houseWidth*0.013,def.base,0.90,1.98,'door'],
      [center+houseWidth*0.33,def.base+0.72,houseWidth*0.14,1.14,'double'],
    ]);
    entry(center+houseWidth*0.013,front,def.base);
    if(attached) body(sign*(w-wing)/2,wing,-front+0.54,front-0.42,2.46,def.rise*0.56,0.19,
      [[sign*(w-wing)/2,0.20,Math.min(2.63,wing-0.22),1.98,'garage']]);
    if(type==='cape') {
      const face=front*0.57, roofY=def.eave+def.rise*(1-face/front);
      for(const px of [-w*0.24,w*0.24]) {
        const y=roofY+0.85, back=face-1.44, sill=roofY-0.06;
        facade(px-0.55,px+0.55,sill,y,face,0,[[px,roofY+0.12,0.55,0.59,'double']]);
        skin([[px-0.55,y,face],[px+0.55,y,face],[px,y+0.41,face]],walls);
        for(const side of [-1,1]) {
          const x=px+side*0.66;
          skin([[px,y+0.45,face+0.14],[x,y-0.02,face+0.14],[x,y+0.20,back],[px,y+0.56,back]],roofing);
          const wall=px+side*0.55;
          skin([[wall,sill,face],[wall,y,face],[wall,y+0.20,back]],walls);
        }
      }
    }
  }
  if(type==='century' || type==='cape' || type==='ranch') {
    const chimneyX=left+w*(type==='century'?0.79:0.78), chimneyZ=-front*(type==='century'?0.18:0.57);
    const top=def.eave+def.rise+0.67;
    box(chimneyX,top-0.89,chimneyZ,0.63,1.78,0.58,m.brick);
    box(chimneyX,top,chimneyZ,0.73,0.12,0.65,m.block);
    box(chimneyX,top+0.10,chimneyZ,0.38,0.11,0.34,m.dark);
  }
  if (garage && def.garage==='detached') {
    const px=right+2.55, z0=-front-0.14, z1=z0+5.95;
    body(px,4.16,z0,z1,2.62,0.93,0.19,[[px,0.20,2.72,2.11,'garage']],walls);
  }
  return { footprints:collisions, world, local, rooms, doors, solids, floors };
}

export function attach(parent, { finishes, ...layout }) {
  const root = new THREE.Group();
  parent.add(root);
  const result = buildHouse({
    queue(geometry, material, matrix) {
      const mesh = new THREE.Mesh(geometry.applyMatrix4(matrix), material);
      mesh.castShadow = mesh.receiveShadow = !material.transparent;
      root.add(mesh);
    },
  }, finishes, layout);
  return {
    root, ...result, update() {},
    dispose() {
      root.removeFromParent();
      for (const mesh of root.children) mesh.geometry.dispose();
    },
  };
}
