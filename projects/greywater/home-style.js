import { collapse, rng } from '../../parts/worldgen.js';

const colors = {
  cool: ['#777f7a','#b2b5a7','#67776e','#3d433e'],
  warm: ['#928676','#beb39d','#837867','#433d36'],
};
const finishes = [
  ['#c79362','#9f9079','#e1d0ad','#d8ceba'],
  ['#b68b70','#839082','#cdd0b2','#ccd3c4'],
  ['#d3a577','#b1a58d','#c8bf9f','#dfd5b6'],
];
const tiles = [];
for (const [tone, socket] of [['cool','c'],['warm','w']]) {
  for(let variant=0;variant<3;variant++){
    for(const [zone,west,east] of [['public','a',`${socket}1`],['service',`1${socket}`,`${socket}2`],['private',`2${socket}`,'b']]){
      tiles.push({ id:`${zone}-${tone}-${variant}`, sockets:['_',east,'_',west], style:{ tone,variant } });
    }
  }
}

export function homeStyle(seed) {
  const cells = collapse({ width:3,height:1,seed,tiles,edge:['_','b','_','a'] }).cells;
  const [publicStyle,serviceStyle,privateStyle]=cells.map(id=>tiles.find(tile=>tile.id===id).style);
  const [siding,paint,cabinets,roof]=colors[publicStyle.tone];
  const r=rng(seed ^ 0xd311);
  return {
    key:cells.join('/'), siding,paint,cabinets,roof,
    floors:{
      oak:finishes[publicStyle.variant][0], carpet:finishes[privateStyle.variant][1],
      vinyl:finishes[serviceStyle.variant][2], tile:finishes[serviceStyle.variant][3],
    },
    chair:publicStyle.variant, dresser:privateStyle.variant,
    diningShift:(r()-.5)*.25, woodPattern:seed % 997,
  };
}
