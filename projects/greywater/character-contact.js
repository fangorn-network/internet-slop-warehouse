export const playerBodyRadius=.24;

// The movement controller works with grounded feet. Keep the bridge deck and
// the underpass separate, and let an overlapping player step away from a body.
export function characterBlocks(body,radius,x,y,z,from) {
  const separation=radius+playerBodyRadius;
  const dx=x-body.x, dz=z-body.z;
  if (Math.abs(y-body.y)>.85 || Math.abs(dx)>=separation || Math.abs(dz)>=separation) return false;
  const distance=dx*dx+dz*dz;
  if (distance>=separation*separation) return false;
  if (!from) return true;
  const previousX=from.x-body.x, previousZ=from.z-body.z;
  return distance<=previousX*previousX+previousZ*previousZ;
}
