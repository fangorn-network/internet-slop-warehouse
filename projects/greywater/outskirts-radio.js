import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { material } from './buildings.js';

const rubber=material('#242726',.91);
const housing=material('#494d46',.78);
const sleeve=material('#575b54',.57,{metalness:.44});
const aluminum=material('#a5a899',.52,{metalness:.58});
const inset=material('#171b18',.82);
const screen=material('#809868',.42,{emissive:'#879f67',emissiveIntensity:.13});
const powerLed=material('#559e47',.55,{emissive:'#72de58',emissiveIntensity:.82});
const box=new T.BoxGeometry();
const knob=new T.CylinderGeometry(1,1,1,14);
const casework=new RoundedBoxGeometry(.094,.178,.049,2,.009);
for (const resource of [rubber,housing,sleeve,aluminum,inset,screen,powerLed,box,knob,casework]) resource.userData.shared=true;

function boxPart(root,mat,w,h,d,x,y,z,geometry=box) {
  const mesh=new T.Mesh(geometry,mat);
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  root.add(mesh);
  return mesh;
}

export function radioModel({display=false}={}) {
  const root=new T.Group();
  root.name='Portable VHF field radio';
  boxPart(root,housing,1,1,1,0,0,0,casework);
  boxPart(root,rubber,.092,.031,.052,0,-.073,0);
  boxPart(root,rubber,.028,.038,.008,-.047,.035,0);
  for (const x of [-.032,.032]) boxPart(root,rubber,.025,.019,.019,x,.08,-.015);
  boxPart(root,inset,.069,.025,.004,0,.043,.026);
  boxPart(root,powerLed,.005,.004,.002,.023,.066,.023);
  let draw;
  if (display) {
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=86;
    const ctx=canvas.getContext('2d'), texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    const lcd=screen.clone();
    lcd.map=texture;
    lcd.color.set('#c6d2ac');
    lcd.emissiveIntensity=.33;
    lcd.emissiveMap=texture;
    boxPart(root,lcd,.061,.020,.004,0,.043,.029);
    let shown;
    draw=frequency=>{
      if (frequency===shown) return;
      shown=frequency;
      ctx.fillStyle='#87986e';ctx.fillRect(0,0,256,86);
      ctx.fillStyle='#222d22';ctx.font='bold 59px monospace';
      ctx.fillText(frequency.toFixed(2),11,65);
      texture.needsUpdate=true;
    };
    draw(145.5);
  } else boxPart(root,screen,.061,.020,.004,0,.043,.029);
  for (let row=0;row<6;row++) boxPart(root,inset,.053-row*.003,.002,.006,0,.013-row*.005,.028);
  for (let row=0;row<2;row++) for (let i=-1;i<=1;i++) {
    boxPart(root,rubber,.014,.010,.007,i*.021,-.035-row*.015,.028);
  }
  const dial=new T.Group();
  dial.position.set(.026,.102,-.004);
  boxPart(dial,rubber,.031,.024,.031,0,0,0,knob);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    boxPart(dial,sleeve,.002,.018,.003,Math.cos(a)*.015,.001,Math.sin(a)*.015);
  }
  boxPart(dial,aluminum,.003,.001,.009,0,.012,.007);
  root.add(dial);
  boxPart(root,sleeve,.023,.016,.023,-.026,.096,-.006,knob);
  const antenna=new T.Group();
  antenna.position.set(-.026,.105,-.006);
  root.add(antenna);
  const segments=[.018,.014,.010,.007].map((width,i)=>boxPart(antenna,i===0?rubber:aluminum,width,.085,width,0,.041,0,knob));
  boxPart(root,aluminum,.019,.102,.007,0,0,-.029);
  return {
    root, dial, antenna,
    set(frequency,extended) {
      draw?.(frequency);
      dial.rotation.y=-(frequency-144)*1.8;
      for (const [i,segment] of segments.entries()) segment.position.y=.041+i*(extended?.075:.005);
    },
  };
}

export const radioChannel=146.70;
export function radioSignal(player,radio,source) {
  const distance=Math.hypot(player.x-source.x,player.z-source.z);
  if (!radio.antenna || distance>650) return 0;
  const tuning=Math.abs(radio.frequency-radioChannel);
  return Math.max(0,1-tuning/.28)*Math.max(.46,1-distance/650);
}
