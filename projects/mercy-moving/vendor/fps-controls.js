// SPDX-License-Identifier: CC0-1.0
export function attach(canvas,{onFire=()=>{},onInteract=()=>{},onMenu=()=>{},sensitivity=.0025}={}){let yaw=0,pitch=0,fire=false,drag=null,move={x:0,z:0,run:false},dead=false;const keys=new Set(),listeners=[];const on=(e,n,f,o)=>{e.addEventListener(n,f,o);listeners.push(()=>e.removeEventListener(n,f,o));};
 const api={look(dx,dy){yaw-=dx*sensitivity;pitch=Math.max(-1.2,Math.min(1.2,pitch-dy*sensitivity));},setLook(y,p=0){yaw=y;pitch=p;},setMove(x,z,run=false){move={x,z,run};},setFire(value){fire=value;},clear(){keys.clear();move={x:0,z:0,run:false};fire=false;drag=null;},get input(){const sx=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+move.x,forward=(keys.has('KeyW')?1:0)-(keys.has('KeyS')?1:0)+move.z;return{x:sx*Math.cos(yaw)-forward*Math.sin(yaw),z:-sx*Math.sin(yaw)-forward*Math.cos(yaw),yaw,pitch,run:move.run||keys.has('ShiftLeft'),fire};},async lock(){try{await canvas.requestPointerLock?.();}catch{}},get driving(){
   const forward=Number(keys.has('KeyW'))+Math.max(0,move.z);
   const left=Number(keys.has('KeyS')||keys.has('KeyA'));
   const right=Number(keys.has('KeyD'));
   return {forward,steer:left-right-move.x};
 },update(){},dispose(){dead=true;api.clear();listeners.forEach(f=>f());if(document.pointerLockElement===canvas)document.exitPointerLock();}};
 on(window,'keydown',e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName))return;if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft'].includes(e.code)){keys.add(e.code);e.preventDefault();}if(e.code==='KeyE'&&!e.repeat)onInteract();if(e.code==='Escape'||e.code==='KeyC')onMenu();});on(window,'keyup',e=>keys.delete(e.code));on(window,'blur',api.clear);on(document,'visibilitychange',api.clear);
 // The world owns right-drag: cancel native menus and selection without affecting UI inputs.
 on(canvas,'contextmenu',e=>e.preventDefault());
 on(document,'selectstart',e=>{if(drag)e.preventDefault();});
 on(canvas,'dragstart',e=>e.preventDefault());
 on(canvas,'pointerdown',e=>{if(e.pointerType==='mouse'){if(e.button!==0&&e.button!==2)return;fire=e.button===0;drag={id:e.pointerId,x:e.clientX,y:e.clientY};}else if(e.clientX>canvas.getBoundingClientRect().width*.35)drag={id:e.pointerId,x:e.clientX,y:e.clientY};else return;e.preventDefault();window.getSelection()?.removeAllRanges();if(document.pointerLockElement!==canvas&&canvas.isConnected)canvas.setPointerCapture(e.pointerId);});on(window,'pointermove',e=>{if(dead)return;if(document.pointerLockElement===canvas)api.look(e.movementX,e.movementY);else if(drag&&e.pointerId===drag.id){api.look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;}});on(window,'pointerup',e=>{if(drag?.id===e.pointerId)drag=null;if(e.pointerType==='mouse')fire=false;});on(canvas,'pointercancel',api.clear);on(canvas,'lostpointercapture',e=>{if(drag?.id===e.pointerId)api.clear();});return api;
}
