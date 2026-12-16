import { facadeUV } from './facade-textures.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../parts/worldgen.js';
import { metricUV } from '../mercy-moving/materials.js';
import { ordinaryInterior } from './ordinary-interiors.js';
import { dressReferenceInterior } from './reference-interiors.js';
import { shatteredPane } from './reference-decay.js';

const unit = new T.BoxGeometry(1, 1, 1);
unit.userData.shared = true;
const radius = .26;

export function material(color, roughness = .9, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, ...extra });
}

export function sign(label, width, height, color, { ink = '#dfdcca', font = 'bold 62px Georgia', subtitle, eyebrow, frame = true, double = false } = {}) {
  const canvas = document.createElement('canvas');
  const w=768, h=Math.max(subtitle || eyebrow ? 120 : 96,Math.ceil(w*height/width));
  const resolution=width<2.5 ? 1/3 : 2/3;
  canvas.width=Math.ceil(w*resolution);
  canvas.height=Math.ceil(h*resolution);
  const ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/w,canvas.height/h);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  if (frame) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.min(4, h * .024);
    ctx.strokeRect(8, 8, w - 16, h - 16);
  }
  ctx.fillStyle = ink;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h * (subtitle ? .38 : eyebrow ? .68 : .53), w - 36);
  if (eyebrow) {
    ctx.font = 'bold 64px Arial';
    ctx.fillText(eyebrow, w / 2, h * .20, w - 36);
  }
  if (subtitle) {
    ctx.font = 'bold 29px Arial';
    ctx.fillText(subtitle, w / 2, h * .77, w - 34);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshStandardMaterial({
    map, roughness: .85, side: double ? T.DoubleSide : T.FrontSide,
  }));
}

const frontage = {
  hardware: { title: 'KRAUSE HARDWARE', line: 'KEYS CUT  •  BAIT  •  PAINT', color: '#28443a', ink: '#e0d5ac', skin: 'red', window: 3.5 },
  diner: { title: 'River Lunch', line: 'COFFEE  •  FRIDAY FISH FRY', color: '#692e27', ink: '#f1dcaa', skin: 'cream', window: 3.6 },
  tavern: { title: 'TAMARACK TAP', line: 'EST. 1954', color: '#252e29', ink: '#dfc88e', skin: 'brown', window: 2.3 },
  pharmacy: { title: 'Riverview Pharmacy', line: 'PRESCRIPTIONS  •  SUNDRIES', color: '#d3cec0', ink: '#304645', skin: 'cream', window: 3.2 },
  market: { title: 'GREYWATER GROCERY', line: 'MEAT  •  PRODUCE  •  DAIRY', color: '#315345', ink: '#e6ddbb', skin: 'ochre', window: 3.7 },
  post: { title: 'UNITED STATES POST OFFICE', line: 'GREYWATER STATION', color: '#8d8173', ink: '#f0e3be', skin: 'red', window: 2.62 },
};

export function buildBuilding(lot, palette, furnish, { sideWindows = false, referenceFinishes, houseExterior } = {}) {
  const r = rng(lot.seed), root = new T.Group();
  root.name = lot.name;
  const interiorDetail = new T.Group();
  interiorDetail.name = 'Interior furnishings';
  root.add(interiorDetail);
  const [w,d] = [lot.width, lot.depth];
  const details = frontage[lot.kind];
  const h = ({ hardware:4.23, diner:3.1, tavern:3.8, pharmacy:3.9, market:3.52, post:4.1, mill:4.18 })[lot.kind] ?? (w > 11 ? 3.6 : 2.78);
  const home = lot.kind === 'cottage' || lot.kind === 'duplex';
  const industrial = ['mill', 'garage', 'utility'].includes(lot.kind);
  const wall = home ? houseExterior?.siding[lot.seed%6] ?? palette.siding[Math.floor(lot.tint*palette.siding.length)] :
    lot.kind==='utility' ? palette.castWall : lot.kind==='garage' ? palette.steel : palette.masonry[details?.skin ?? 'red'];
  const { trim, plaster, rubber, glass, concrete, wood, dark, warm } = palette;
  const colliders = [], propSolids=[], propBodies=[], objects=[],devices=[];
  const front = -d/2;
  const entryWidth = industrial ? 1.38 : home ? 1.12 : 1.3;
  const doorX = lot.kind === 'post' ? -w*.19 : 0;
  const doorTop = 2.27;
  const t = .24;
  const interiorPlan = referenceFinishes ? ordinaryInterior(lot,{doorX,entryWidth}) : null;
  const brokenStorefront = lot.civic==='market' && interiorPlan;
  function propBarrier(x,y,z,w,h,d) {
    if (interiorPlan?.ordinary && w>0 && h>0 && d>0) propSolids.push({
      x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0:y-h/2,y1:y+h/2,
    });
  }

  function box(x,y,z,sx,sy,sz,mat,blocks=false,parent=root) {
    const geo=mat.userData.tileSize?new T.BoxGeometry(sx,sy,sz):unit;
    const geometry=mat.userData.facadeScan?facadeUV(geo,mat,x,y,z):metricUV(geo,mat);
    const mesh = new T.Mesh(geometry,mat);
    if (!mat.userData.tileSize) mesh.scale.set(sx,sy,sz);
    mesh.position.set(x,y,z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (blocks) {
      const [x0,z0,x1,z1]=[x-sx/2,z-sz/2,x+sx/2,z+sz/2];
      colliders.push([x0,z0,x1,z1]);
      propSolids.push({x0,x1,z0,z1,y0:y-sy/2,y1:y+sy/2});
    }
    return mesh;
  }

  // One opening inventory drives the masonry, the visible reveals and the ground collision.
  const openings = [{ x:doorX, width:entryWidth, low:0, high:doorTop, door:true }];
  for (const side of [-1,1]) {
    const x = side*w*(doorX ? .32 : .255) + (doorX ? w*.075 : 0);
    const width = details?.window ?? (home ? 1.7 : industrial ? 2.35 : 3.3);
    if (Math.abs(x-doorX) > (entryWidth+width)/2+.16) {
      openings.push({ x, width, low:industrial || lot.kind==='tavern' ? 1.37 : details ? .65 : .83, high:industrial ? 2.63 : 2.57 });
    }
  }
  openings.sort((a,b)=>a.x-b.x);
  const facade = (left,right,low,high,blocks) => {
    if (right-left < .001 || high-low < .001) return;
    box((left+right)/2,(low+high)/2,front,right-left,high-low,t,wall,blocks);
    if (!blocks) propBarrier((left+right)/2,(low+high)/2,front,right-left,high-low,t);
    box((left+right)/2,(low+high)/2,front+t/2+.009,right-left,high-low,.018,plaster);
  };
  function base(left, right) {
    if (right-left > .001) box((left+right)/2,.065,front+t/2+.018,right-left,.13,.029,rubber);
  }
  let cursor = -w/2;
  for (const o of openings) {
    const left=o.x-o.width/2, right=o.x+o.width/2;
    facade(cursor,left,0,h,true);
    base(cursor,left);
    facade(left,right,0,o.low,true);
    if (o.low) base(left,right);
    facade(left,right,o.high,h,false);
    cursor=right;
    const frame = houseExterior?.trim ?? (industrial ? dark : trim);
    for (const x of [left-.045,right+.045]) {
      box(x,(o.low+o.high)/2,front-.112,.095,o.high-o.low,.095,frame);
    }
    box(o.x,o.high+.044,front-.116,o.width+.17,.09,.103,frame);
    if (!o.door) {
      box(o.x,o.low-.013,front-.1,o.width+.19,.102,.36,concrete);
      const panes = lot.kind === 'tavern' ? 4 : lot.kind === 'hardware' ? 2 : 3;
      if (brokenStorefront) {
        const paneWidth=o.width/panes;
        for (let pane=0;pane<panes;pane++) {
          const x=left+(pane+.5)*paneWidth;
          if (pane===1 || (o.x<0 && pane===0)) {
            shatteredPane(root,x,(o.low+o.high)/2,front+.026,paneWidth-.037,o.high-o.low-.04,0,lot.seed+pane);
          } else box(x,(o.low+o.high)/2,front+.026,paneWidth-.04,o.high-o.low-.041,.025,glass);
        }
        if (o.x<0) {
          for (const fraction of [.27,.46]) box(o.x,o.low+(o.high-o.low)*fraction,front-.071,o.width*.90,.112,.037,wood);
        }
      } else {
        box(o.x,(o.low+o.high)/2,front+.026,o.width-.045,o.high-o.low-.041,.025,glass);
        propBarrier(o.x,(o.low+o.high)/2,front+.026,o.width,o.high-o.low,.026);
        if (houseExterior && (lot.seed+(o.x>0?3:0))%5<2) {
          const count=3;
          const height=(o.high-o.low)/count;
          for (let i=0;i<count;i++) box(o.x,o.low+(i+.5)*height,front-.144,o.width+.07,height-.02,.04,houseExterior.plywood);
        }
      }
      for (let k=1;k<panes;k++) box(left+k*o.width/panes,(o.low+o.high)/2,front-.008,.041,o.high-o.low,.077,frame);
      box(o.x,o.low+(o.high-o.low)*.64,front-.008,o.width,.045,.077,frame);
    }
  }
  facade(cursor,w/2,0,h,true);
  base(cursor,w/2);
  for (const side of [-1,1]) {
    const x = side*w/2;
    function section(z0,z1,y0,y1,blocks) {
      box(x,(y0+y1)/2,(z0+z1)/2,t,y1-y0,z1-z0,wall,blocks);
      if (!blocks) propBarrier(x,(y0+y1)/2,(z0+z1)/2,t,y1-y0,z1-z0);
      box(x-side*(t/2+.011),(y0+y1)/2,(z0+z1)/2,.022,y1-y0,z1-z0,plaster);
    }
    if (sideWindows && !industrial) {
      let end = -d/2;
      const span = home ? 1.38 : 1.66;
      const low = 1.02, high = Math.min(h-.29,2.41);
      const outer = x+side*t/2;
      for (const center of [-d*.26,d*.24]) {
        const z0 = center-span/2, z1 = center+span/2;
        section(end,z0,0,h,true);
        section(z0,z1,0,low,true);
        section(z0,z1,high,h,false);
        if (brokenStorefront && center<0) shatteredPane(root,x,(high+low)/2,center,span,high-low,Math.PI/2,lot.seed+Math.sign(side));
        else {
          box(x,(high+low)/2,center,.033,high-low,span,glass);
          propBarrier(x,(high+low)/2,center,.033,high-low,span);
        }
        for (const z of [z0,center,z1]) box(outer,(low+high)/2,z,.11,high-low,.073,trim);
        box(outer,high,center,.13,.083,span+.15,trim);
        box(outer,low,center,.27,.079,span+.22,concrete);
        end = z1;
      }
      section(end,d/2,0,h,true);
    } else {
      section(-d/2,d/2,0,h,true);
    }
    box(side*(w/2-t/2-.028),.065,0,.029,.13,d-.25,rubber);
  }
  if (lot.floors>1) {
    const wing = (w-1.5)/2;
    for (const side of [-1,1]) {
      box(side*(.75+wing/2),h/2,d/2,wing,h,t,wall,true);
      box(side*(.75+wing/2),h/2,d/2-t/2-.011,wing,h,.022,plaster);
    }
    box(0,(h+2.22)/2,d/2,1.50,h-2.22,t,wall);
  } else {
    box(0,h/2,d/2,w,h,t,wall,true);
    box(0,h/2,d/2-t/2-.011,w,h,.022,plaster);
  }
  box(0,-.037,0,w,.11,d,home?wood:concrete);
  box(doorX,.009,front,entryWidth,.026,.34,dark);
  box(doorX,-.035,front-2,1.63,.075,4,concrete);

  if (home && !lot.colonia) {
    const rise = houseExterior ? [1.12,1.42,2.14,2.69][lot.seed%4] : lot.kind === 'duplex' ? 2.15 : 1.58;
    const roofRun = d/2+.36;
    for (const side of [-1,1]) {
      const roof = box(0,h+rise/2,side*roofRun/2,w+.65,.14,Math.hypot(roofRun,rise),houseExterior?.roof[lot.seed%3] ?? palette.roofing);
      roof.rotation.x = side*Math.atan2(rise,roofRun);
      if (houseExterior) {
        const edge=side*roofRun, x=side*(w/2+.18);
        box(0,h-.11,edge,w+.67,.14,.11,houseExterior.darkTrim);
        box(0,h-.17,edge+side*.07,w+.69,.091,.093,houseExterior.gutter);
        box(x,h/2-.11,edge+side*.07,.072,h-.22,.076,houseExterior.gutter);
        box(x,.14,edge+side*.12,.081,.25,.11,houseExterior.rust);
      }
    }
    for (const side of [-1,1]) {
      const half=d/2*side;
      const gable = new T.BufferGeometry().setFromPoints([
        new T.Vector3(side*w/2,h,half),new T.Vector3(side*w/2,h,-half),new T.Vector3(side*w/2,h+rise,0),
      ]);
      gable.computeVertexNormals();
      const skin=houseExterior?wall:palette.gable[Math.floor(lot.tint*palette.gable.length)];
      const [tileWidth,tileHeight]=skin.userData.tileSize??[1/.74,1/.57];
      gable.setAttribute('uv',new T.Float32BufferAttribute([
        half/tileWidth,h/tileHeight,-half/tileWidth,h/tileHeight,0,(h+rise)/tileHeight,
      ],2));
      root.add(new T.Mesh(gable,skin));
    }
    if (houseExterior) {
      const wing=lot.seed%4;
      box(0,-.12,0,w+.14,.23,d+.14,houseExterior.block);
      if (wing>=2) {
        box(w*.29,h+rise*.83,d*.14,.59,1.58,.55,houseExterior.brick);
        box(w*.29,h+rise*.83+.8,d*.14,.71,.12,.66,houseExterior.block);
      }
      if (wing===3) {
        const awning=box(0,2.49,front-.64,2.36,.095,1.23,houseExterior.roof[0]);
        awning.rotation.x=-.16;
        for(const side of [-1,1]) box(side*.93,2.28,front-.38,.08,.39,.61,houseExterior.darkTrim);
      }
    }
    for (let y=.16;!houseExterior && y<h-.2;y+=.19) {
      let x=-w/2;
      for (const o of openings.filter(o=>y>=o.low-.03&&y<=o.high+.07)) {
        const end=o.x-o.width/2-.10;
        if(end>x) box((x+end)/2,y,front-.126,end-x,.017,.022,wall);
        x=o.x+o.width/2+.10;
      }
      if(x<w/2) box((x+w/2)/2,y,front-.126,w/2-x,.017,.022,wall);
    }
    const plate=sign(lot.address,1.03,.22,'#363f3a');
    plate.position.set(doorX,2.54,front-.135); plate.rotation.y=Math.PI; root.add(plate);
  } else if (lot.colonia) {
    box(0,h+.13,0,w+.32,.26,d+.32,palette.clay);
    box(0,h-.17,front-.16,w+.22,.18,.24,trim);
    for (const o of openings.filter(opening=>!opening.door)) {
      const ledge = o.width+.36;
      box(o.x,.78,front-.47,ledge,.14,.84,wood);
      box(o.x,1.49,front-.88,ledge,.065,.066,dark);
      for (let k=0;k<8;k++) box(o.x+ledge*(k/7-.5),1.14,front-.88,.041,.71,.041,dark);
      for (const side of [-1,1]) box(o.x+side*(o.width/2+.14),(o.low+o.high)/2,front-.139,.28,o.high-o.low,.11,palette.doorWood);
    }
    const plate = sign(lot.name,2.23,.24,'#3a5551');
    plate.position.set(0,2.53,front-.135);
    plate.rotation.y=Math.PI;
    root.add(plate);
  } else {
    box(0,h+.13,0,w+.13,.26,d+.16,dark);
    if (!details) box(0,h-.15,front-.155,w+.09,.17,.18,concrete);
    if (!industrial && !details) box(0,h-.45,front-.151,w-.5,.048,.12,concrete);
    for (const x of [-w/2+.15,w/2-.15]) box(x,h/2,front-.144,.26,h,.24,wall);
    if (['diner','market','hardware'].includes(lot.kind)) {
      const canopyWidth = w - .69;
      const canvas = lot.kind==='diner' ? palette.red : palette.green;
      const canopy=box(0,2.84,front-.55,canopyWidth,.10,.95,canvas);
      canopy.rotation.x=-.16;
      box(0,2.76,front-1,canopyWidth,.17,.082,canvas);
      for (let x=-canopyWidth/2+.18; x<canopyWidth/2; x+=.47) {
        if (lot.kind === 'diner') box(x,2.76,front-1.048,.20,.164,.012,trim);
      }
      for(const x of [-w*.37,w*.37])box(x,2.65,front-.52,.082,.089,.93,trim);
    }
    if (lot.kind === 'hardware' || lot.kind === 'pharmacy' || lot.kind === 'post') {
      const capY=h-.13;
      box(0,capY,front-.27,w+.18,.16,.28,concrete);
      for (const x of [-w*.42,w*.42]) box(x,(h+2.60)/2,front-.22,.24,h-2.6,.25,concrete);
      if (lot.kind==='hardware') {
        for (let x=-w*.43;x<w*.44;x+=.33) box(x,h-.31,front-.25,.14,.11,.25,wall);
      }
    }
    if (lot.kind === 'mill') {
      const stack = new T.Mesh(new T.CylinderGeometry(.64,.94,10.7,12),palette.siding[3]);
      stack.position.set(w*.35,h+5.31,d*.28);
      root.add(stack);
      const cap = new T.Mesh(new T.CylinderGeometry(.72,.71,.27,12), dark);
      cap.position.set(w*.35,h+10.68,d*.28);
      root.add(cap);
    }
    if (details) {
      const lowRoof=lot.kind==='diner'||lot.kind==='market';
      const boardWidth=Math.min(w*.78,lot.kind==='post'?7.6:6.05);
      const boardHeight=lowRoof?.47:.69;
      const boardY=lot.kind==='diner'?3.25:lot.kind==='market'?h-.25:h-.65;
      const board=sign(lot.civic==='market'?lot.name.toUpperCase():details.title,boardWidth,boardHeight,details.color,{
        ink:details.ink, subtitle:details.line, font:lot.kind==='diner'?'italic bold 71px Georgia':'bold 57px Georgia',
      });
      if (lowRoof) box(0,boardY,front-.182,boardWidth+.08,boardHeight+.055,.15,lot.kind==='diner'?palette.red:palette.green);
      board.name='Storefront sign';
      board.position.set(0,boardY,front-.276);
      board.rotation.y=Math.PI;
      root.add(board);
      if (lot.kind === 'hardware' || lot.kind === 'tavern') {
        const x=w*.34;
        box(x,2.85,front-.48,.055,.055,.87,dark);
        box(x,2.4,front-.73,.082,.78,.76,dark);
        for (const side of [-1,1]) {
          const blade=sign(lot.kind==='tavern'?'TAP':'HARDWARE',.72,.65,details.color,{ink:details.ink,font:'bold 86px Arial'});
          blade.rotation.y=side*Math.PI/2;
          blade.position.set(x+side*.044,2.40,front-.73);
          root.add(blade);
        }
      }
      if (lot.kind === 'diner' || lot.kind === 'pharmacy') {
        const message=lot.kind==='diner'?'OPEN 6–2':'RX';
        const decal=sign(message,lot.kind==='diner'?1.12:.58,.31,'#353d32',{ink:'#decda2',font:'bold 145px Arial',frame:false});
        decal.rotation.y=Math.PI;
        decal.position.set(w*.24,1.86,front-.065);
        root.add(decal);
      }
    } else {
      const board=sign(lot.name.toUpperCase(),Math.min(w-.8,6.9),.56,'#394541');
      board.position.set(0,h-.54,front-.26);
      board.rotation.y=Math.PI;
      root.add(board);
    }
    for (const x of [-w*.33,w*.33]) {
      box(x,h+.26,d*.24,.91,.44,.85,palette.steel);
      box(x,h+.5,d*.24,1.04,.09,.95,dark);
    }
  }
  box(0,h-.067,0,w-.28,.12,d-.28,plaster);

  // Separate stop, reveal, and hinged leaf. Hold the existing rough opening and hinge line.
  const pivot=new T.Group(), hinge=doorX-entryWidth/2+.027, length=entryWidth-.054;
  const doorY=.023, leafHeight=doorTop-doorY-.045;
  const storefront=!home&&!industrial&&lot.kind!=='tavern'&&lot.kind!=='post';
  const finish=storefront?palette.aluminum:home?palette.doorWood:palette.serviceDoor;
  pivot.position.set(hinge,doorY,front+.013);
  root.add(pivot);
  for (const side of [-1,1]) {
    const x=doorX+side*(entryWidth/2+.009);
    box(x,doorTop/2,front,.032,doorTop,.244,finish);
    box(x+side*.035,doorTop/2,front-.13,.061,doorTop,.042,trim);
    box(x,doorTop/2,front+.052,.045,doorTop,.032,dark);
  }
  box(doorX,doorTop+.013,front,entryWidth+.066,.035,.25,finish);
  box(doorX,.012,front,entryWidth,.021,.285,palette.aluminum);
  const leaf=(x,y,z,w,h,d,mat)=>box(x,y,z,w,h,d,mat,false,pivot);
  if (storefront) {
    for(const x of [.043,length-.043]) leaf(x,leafHeight/2,0,.086,leafHeight,.068,finish);
    leaf(length/2,.14,0,length,.28,.067,finish);
    leaf(length/2,leafHeight-.048,0,length,.096,.067,finish);
    leaf(length/2,1.0,0,length,.053,.071,finish);
    for (const [lo,hi] of [[.28,.974],[1.027,leafHeight-.096]]) {
      leaf(length/2,(lo+hi)/2,.006,length-.168,hi-lo,.015,palette.doorGlass);
    }
    for (const z of [-.073,.073]) {
      leaf(length-.17,1.065,z,.026,.37,.028,palette.hardware);
      for(const y of [.899,1.23]) leaf(length-.17,y,z/2,.026,.031,.067,palette.hardware);
    }
    leaf(length/2,leafHeight-.157,.052,.24,.051,.058,dark);
  } else {
    leaf(length/2,leafHeight/2,0,length,leafHeight,.063,finish);
    if (home) {
      for(const [low,high] of [[.19,.83],[1.15,1.96]]) {
        for (const z of [-.033,.033]) {
          leaf(length/2,(low+high)/2,z,length-.24,high-low,.020,wood);
          for(const y of [low,high]) leaf(length/2,y,z*1.35,length-.245,.033,.022,finish);
          for(const x of [.123,length-.123]) leaf(x,(low+high)/2,z*1.35,.032,high-low,.022,finish);
        }
      }
    } else {
      leaf(length/2,.134,-.035,length-.076,.22,.013,palette.aluminum);
      if(industrial) {
        const vision=leaf(length*.51,1.57,-.038,.34,.46,.015,palette.doorGlass);
        vision.material=palette.darkGlass;
        leaf(length*.51,1.322,-.043,.374,.025,.028,finish);
      }
    }
    for(const side of [-1,1]) {
      leaf(length-.112,1.02,side*.037,.076,.155,.023,palette.hardware);
      leaf(length-.165,1.046,side*.071,.15,.025,.055,palette.hardware);
    }
  }
  const hingePin = new T.CylinderGeometry(.013,.10,8);
  for(const y of [.26,1.08,1.89]) {
    const pin=new T.Mesh(hingePin,palette.hardware);
    pin.position.set(.012,y,.043);
    pivot.add(pin);
  }
  let open=false;

  // Back service rooms connect through a center doorway, aligned with the public circulation aisle.
  const partition=d*.19;
  for (const side of [-1,1]) {
    box(side*(w/4+.43),h/2,partition,w/2-.86,h,.14,plaster,true);
    box(side*(w/4+.43),.064,partition-.082,w/2-.86,.13,.026,rubber);
    box(side*.885,1.062,partition,.086,2.124,.18,trim);
  }
  box(0,(h+2.12)/2,partition,1.75,h-2.12,.14,plaster);
  box(0,2.14,partition,1.82,.078,.18,trim);

  function prop(id,x,z,width,depth,{ y=0, yaw=0, blocks=y===0 }={}) {
    const height=furnish(id,interiorDetail,x,y,z,width,depth,yaw);
    if(blocks) colliders.push([x-width/2,z-depth/2,x+width/2,z+depth/2]);
    return height;
  }
  if (interiorPlan) {
    const board = (label,x,y,z,yaw,width,height) => {
      const face=sign(label,width,height,'#424e43',{font:'bold 77px Arial'});
      face.position.set(x,y,z);
      face.rotation.y=yaw;
      interiorDetail.add(face);
    };
    dressReferenceInterior(interiorPlan,{
      box:(x,y,z,w,h,d,mat,blocks)=>box(x,y,z,w,h,d,mat,blocks,interiorDetail),
      root:interiorDetail,seed:lot.seed,palette,finishes:referenceFinishes,board,
      outlet(room,x,y,z,yaw) {
        furnish('outlet',interiorDetail,x,y,z,.073,.025,yaw);
        const forward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
        const at=new T.Vector3(x,y+.033,z).addScaledVector(forward,.022);
        devices.push({id:`outlet-${room}`,kind:'outlet',at,forward,floor:0});
      },
      prop(id,x,y,z,width,depth,yaw,blocks,path) {
        if (interiorPlan.ordinary && ['book','mug','kettle','tableLamp','stool','crt','crate'].includes(id) && path) {
          objects.push({id:`${lot.id}/${path}`,slot:path,kind:id,model:id,x,y:y+.008,z,width,depth,yaw});
          return 0;
        }
        const placement=furnish(id,interiorDetail,x,y,z,width,depth,yaw,true);
        if (blocks) {
          const [x0,z0,x1,z1]=[x-width/2,z-depth/2,x+width/2,z+depth/2];
          colliders.push([x0,z0,x1,z1]);
          if (interiorPlan.ordinary) {
            if (['table','coffeeTable','sideTable'].includes(id)) propBodies.push(placement.root);
            else propSolids.push({x0,x1,z0,z1,y0:y,y1:y+placement.height});
          }
        }
        return placement;
      },
    });
    const rear=interiorPlan.rooms[1].sign??(interiorPlan.rooms[1].id==='stock'?'STOCKROOM':null);
    if (rear) board(rear,0,2.42,partition-.085,Math.PI,1.38,.26);
    if (interiorPlan.ordinary) {
      propSolids.push({x0:-w/2,x1:w/2,z0:-d/2,z1:d/2,y0:-.15,y1:.027});
      propSolids.push({x0:-w/2,x1:w/2,z0:-d/2,z1:d/2,y0:h-.12,y1:h});
    }
  } else if (home) {
    prop('sofa',-w*.28,-d*.07,2.1,.9,{yaw:Math.PI});
    prop('armchair',w*.30,-d*.18,.91,.92,{yaw:-Math.PI/2});
    prop('bed',w*.292,d*.34,1.46,1.82);
    prop('cabinet',-w*.27,d*.35,1.35,.57);
  } else if (lot.kind === 'diner' || lot.kind === 'tavern') {
    for (const z of [-d*.25,d*.01]) {
      prop('table',-w*.32,z,1.37,.76);
      prop('stool',-w*.32,z+.71,.39,.41);
    }
    const barX=w*.28, barZ=-d*.065;
    box(barX,.52,barZ,2.6,1.04,.68,wood,true);
    box(barX,1.07,barZ,2.67,.071,.745,dark);
    prop('lamp',barX+.68,barZ,.38,.31,{y:1.108});
    prop('cabinet',-w*.29,d*.35,2.1,.58);
  } else if (['market','hardware','pharmacy'].includes(lot.kind)) {
    prop('shelf',-w*.31,-d*.10,2.15,.72);
    prop('shelf',w*.31,-d*.08,2.15,.72,{yaw:Math.PI});
    prop('table',w*.29,d*.35,1.8,.8);
    prop('crate',-w*.34,d*.36,.69,.61);
  } else if (industrial) {
    prop('shelf',-w*.30,-d*.04,2.16,.66);
    prop('table',w*.30,-d*.05,2.16,.79);
    prop('crate',-w*.33,d*.35,.89,.88);
    prop('crate',-w*.24,d*.39,.7,.66);
    prop('cabinet',w*.30,d*.33,1.77,.62);
  } else {
    const deskX=w*.30, deskZ=-d*.07;
    const deskY=prop('table',deskX,deskZ,2.06,.79);
    prop('lamp',deskX+.47,deskZ,.36,.38,{y:deskY});
    prop('armchair',-w*.29,-d*.08,.84,.83,{yaw:Math.PI/2});
    prop('cabinet',w*.29,d*.36,1.65,.67);
  }
  const lightPositions = [];
  for(const z of [-d*.19,d*.32]){
    box(0,h-.13,z,1.2,.078,.31,dark);
    if (!brokenStorefront || z>0) {
      box(0,h-.181,z,1.12,.03,.245,warm);
      lightPositions.push(new T.Vector3(0,h-.35,z));
    } else {
      box(-.31,h-.182,z,.43,.026,.232,trim);
      box(.22,h-.207,z+.075,.52,.029,.022,rubber);
    }
  }

  root.updateMatrixWorld(true);
  for (const group of [root,interiorDetail]) {
    const byMaterial = new Map();
    for (const child of [...group.children]) {
      if (!child.isMesh || Array.isArray(child.material) || child.material.map?.isCanvasTexture && child.geometry.type==='PlaneGeometry') continue;
      const geometry = child.geometry.clone().applyMatrix4(child.matrix);
      const batch = byMaterial.get(child.material) ?? [];
      batch.push(geometry);
      byMaterial.set(child.material, batch);
      child.removeFromParent();
      if (!child.geometry.userData.shared) child.geometry.dispose();
    }
    for (const [mat, batch] of byMaterial) {
      // Gable triangles are unindexed. Normalize the group so the same material can be merged.
      const flat = batch.map(g => g.index ? g.toNonIndexed() : g);
      for (const g of flat) if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
      const mesh = new T.Mesh(mergeGeometries(flat), mat);
      mesh.receiveShadow = true;
      mesh.castShadow = !mat.transparent;
      group.add(mesh);
      for (const g of new Set([...batch,...flat])) g.dispose();
    }
  }
  function doorDistance(x,z,angle) {
    const dx=x-hinge, dz=z-front-.013;
    const a=Math.cos(angle), b=-Math.sin(angle);
    const t=Math.max(0,Math.min(length,dx*a+dz*b));
    return Math.hypot(dx-t*a,dz-t*b);
  }
  return {
    root, interiorDetail, lightPositions, wallHeight:h, interiorPlan, propBodies,propSolids,objects,devices,doorBody:pivot,
    heightAt:()=>0,
    blocked(x,z) {
      return colliders.some(([x0,z0,x1,z1]) =>
        Math.hypot(Math.max(x0-x,0,x-x1),Math.max(z0-z,0,z-z1))<radius)
        || doorDistance(x,z,pivot.rotation.y)<radius+.035;
    },
    get doorOpen() { return open; },
    set doorOpen(value) {
      open = value;
      pivot.rotation.y = value ? -Math.PI/2 : 0;
    },
    nearbyDoor: p => doorDistance(p.x,p.z,0)<1.38 ? { angle:pivot.rotation.y } : undefined,
    interact(p) {
      const angle=open?0:-Math.PI/2;
      if (doorDistance(p.x,p.z,0)>=1.38) return false;
      for(let i=0;i<=12;i++) if(doorDistance(p.x,p.z,T.MathUtils.lerp(pivot.rotation.y,angle,i/12))<radius+.056) return false;
      open=!open;
      pivot.rotation.y=angle;
      return true;
    },
  };
}
