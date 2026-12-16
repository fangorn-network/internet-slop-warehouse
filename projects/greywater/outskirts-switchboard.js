import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { material,sign } from './buildings.js';

const paint=material('#737b68',.81,{metalness:.29});
const edge=material('#4e5751',.65,{metalness:.42});
const zinc=material('#8b8d7f',.59,{metalness:.45});
const rubber=material('#2c312e',.88);
const concrete=material('#88877d',.91);
const enamel=material('#9d593e',.68);
const cube=new T.BoxGeometry();
const skin=new RoundedBoxGeometry(1,1,1,2,.026);
const conduit=new T.CylinderGeometry(1,1,1,12);
for (const asset of [paint,edge,zinc,rubber,concrete,enamel,cube,skin,conduit]) asset.userData.shared=true;

export function switchboard(fixture,network) {
  const root=new T.Group();
  root.name=fixture.name;
  root.position.set(fixture.x,fixture.y,fixture.z);
  root.rotation.y=fixture.id==='annex'?0:Math.PI;
  function part(m,x,y,z,w,h,d,geometry=cube) {
    const mesh=new T.Mesh(geometry,m);
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }
  part(concrete,0,.060,0,.84,.15,.63,skin);
  part(edge,0,.29,-.01,.64,.33,.48,skin);
  part(paint,0,.88,0,.72,.93,.46,skin);
  part(edge,0,1.35,.008,.78,.10,.52,skin);
  part(rubber,0,.87,.231,.669,.825,.019,skin);
  part(paint,0,.87,.247,.641,.803,.030,skin);
  for (const y of [.62,1.10]) {
    part(zinc,-.33,y,.274,.027,.085,.027,conduit);
    part(edge,.312,y,.274,.029,.036,.030,skin);
  }
  for (const x of [-.208,.19]) {
    part(rubber,x,.24,.243,.034,.31,.034,conduit);
    part(zinc,x,.381,.243,.050,.062,.049,conduit);
  }
  for (let vent=0;vent<5;vent++) {
    const y=.52+vent*.025;
    part(rubber,-.145,y,.267,.22,.012,.009);
    part(edge,-.145,y+.005,.272,.223,.010,.018);
  }
  const label=sign(fixture.id==='annex'?'ANNEX BRANCH':fixture.id==='tie'?'FEEDER TIE':'COUNTY SERVICE',
    .47,.112,'#b5afa0',{ink:'#37382f',subtitle:'DISCONNECT',font:'bold 76px Arial'});
  label.position.set(-.038,1.130,.268);
  root.add(label);
  const warning=sign('HIGH VOLTAGE',.216,.071,'#7d4839',{ink:'#e8d6b8',font:'bold 84px Arial'});
  warning.position.set(-.135,.775,.267);
  root.add(warning);
  const mount=part(rubber,.185,.823,.280,.036,.032,.021,conduit);
  mount.rotation.x=Math.PI/2;
  const latch=part(enamel,.185,.823,.298,.17,.031,.031,skin);
  const lamp=material('#716b50',.6,{emissive:'#e8ab68',emissiveIntensity:0});
  const jewel=part(lamp,.197,1.013,.270,.025,.012,.025,conduit);
  jewel.rotation.x=Math.PI/2;
  function update() {
    const closed=network.isOn(fixture), signAngle=closed?.65:-.65;
    latch.rotation.z=signAngle;
    latch.position.set(.185-Math.cos(signAngle)*.034,.823-Math.sin(signAngle)*.034,.298);
    const bus=fixture.id==='tie'?'far-bus':fixture.id==='annex'?'annex-bus':fixture.town;
    lamp.emissiveIntensity=closed&&network.live(bus)?1.1:0;
  }
  update();
  return {root,update};
}
