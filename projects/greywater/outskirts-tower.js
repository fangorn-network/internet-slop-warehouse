export function finishTowerRoof(kit,rect,y,outer,palette) {
  const {x0,x1,z0,z1} = rect;
  const w = x1-x0, d = z1-z0;
  for (const x of [x0,x1]) kit.box(outer,x,y+.56,0,.20,1.12,d,'wall');
  kit.box(outer,0,y+.56,z0,w,1.12,.20,'wall');
  const wing = (w-1.62)/2;
  for (const side of [-1,1]) kit.box(outer,side*(.81+wing/2),y+.56,z1,wing,1.12,.20,'wall');
  const equipment = w*.31;
  kit.box(palette.steel,equipment,y+.52,d*.27,1.19,1.04,1.08,'wall');
  kit.box(palette.dark,equipment,y+1.07,d*.27,1.28,.09,1.15);
  kit.board('ROOF LIFT',0,y+2.29,z1-.14,Math.PI,{width:1.38});
}
