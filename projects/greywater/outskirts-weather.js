import { hash } from '../../parts/worldgen.js';

const clamp=value=>Math.max(0,Math.min(1,value));
function smooth(low,high,value) {
  const t=clamp((value-low)/(high-low));
  return t*t*(3-2*t);
}
function noise(seed,index,salt) {
  return (hash(seed,index,salt)>>>0)/0x100000000;
}
function field(seed,hours,period,salt) {
  const interval=hours/period;
  const index=Math.floor(interval), blend=smooth(0,1,interval-index);
  const start=noise(seed,index,salt);
  return start+(noise(seed,index+1,salt)-start)*blend;
}

export function countyWeather(seed,hours,night) {
  const clock=night*24+hours;
  const front=field(seed,clock,9,7281);
  const gust=field(seed,clock,2.7,572);
  const breakInCloud=smooth(.68,.92,front*.80+gust*.20);
  const daylight=smooth(6,8,hours)*(1-smooth(16.9,20,hours));
  const moisture=noise(seed,night,658);
  const rain=smooth(.16,.43,moisture)*smooth(16.85,18.45,hours)*(1-smooth(19,20.5,hours));
  const clearing=breakInCloud*(1-rain);
  const arc=clamp((hours-5.7)/14.45);
  const altitude=.12+.75*Math.sin(arc*Math.PI);
  const bearing=1.16+3.95*arc;
  return {
    rain, sun:clearing*daylight,
    haze:1+.13*(.5-front)+rain*.27-clearing*.43,
    drift:clock*.65+gust*.44,
    direction:[Math.sin(bearing)*Math.cos(altitude),Math.sin(altitude),-Math.cos(bearing)*Math.cos(altitude)],
  };
}
