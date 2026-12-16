const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
const bound=(value,low,high)=>Math.max(low,Math.min(high,value));

export function parkedCar(spawn,saved) {
  return {
    x:finite(saved?.x,spawn.x),y:finite(saved?.y,spawn.y),z:finite(saved?.z,spawn.z),
    yaw:finite(saved?.yaw,Math.PI),fuel:bound(finite(saved?.fuel,.32),0,1),
    speed:0,seated:false,pitch:0,roadRoll:0,
  };
}

export function axlePoints(x,z,yaw) {
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  return [-1,1].flatMap(axle=>[-1,1].map(side=>({
    x:x-axle*1.47*sin+side*.78*cos,
    z:z-axle*1.47*cos-side*.78*sin,
  })));
}

export function advanceCar(car,dt,throttle,steer,sample) {
  if (!car.seated || dt<=0) return false;
  const gas=car.fuel>0?bound(throttle,-1,1):0;
  const drag=Math.abs(gas)>.05?.85:car.fuel>0?2.7:1.04;
  car.speed=bound((car.speed+gas*dt*8.5)*Math.exp(-dt*drag),-4.9,13.4);
  if (Math.abs(car.speed)<.045) car.speed=0;
  const yaw=car.yaw+bound(steer,-1,1)*Math.sign(car.speed)*dt*Math.min(1.06,Math.abs(car.speed)*.40);
  if (!car.speed) return false;
  const distance=car.speed*dt;
  const steps=Math.max(1,Math.ceil(Math.abs(distance)/.25));
  let moved=0;
  for (let i=0;i<steps;i++) {
    const x=car.x-Math.sin(yaw)*distance/steps,z=car.z-Math.cos(yaw)*distance/steps;
    const bed=axlePoints(x,z,yaw).map(p=>sample(p.x,p.z));
    if (bed.some(y=>!Number.isFinite(y)) || Math.max(...bed)-Math.min(...bed)>.58) {
      car.speed=0;
      break;
    }
    const avg=bed.reduce((a,b)=>a+b,0)/4;
    if (Math.abs(avg-car.y)>.32) {
      car.speed=0;
      break;
    }
    Object.assign(car,{x,y:avg,z,yaw,pitch:-Math.atan2((bed[2]+bed[3]-bed[0]-bed[1])*.5,2.94),
      roadRoll:Math.atan2((bed[0]+bed[2]-bed[1]-bed[3])*.5,1.56)});
    moved+=Math.abs(distance/steps);
  }
  if (gas) car.fuel=Math.max(0,car.fuel-moved*.00078-dt*.00022);
  return moved>0;
}

export function carSave(car) {
  if (!car) return null;
  const {x,y,z,yaw,fuel}=car;
  return {x,y,z,yaw,fuel};
}
