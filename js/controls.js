import * as THREE from '../vendor/three.module.js';

export function createControls({camera,canvas,room,blockers,onSelect,onHover,isActive}){
  const keyMap={KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyQ:'turnLeft',KeyE:'turnRight'};
  const keys=new Set(), touchMoves=new Map();
  let yaw=0,pitch=0,pointer=null;
  const yawPitch=()=>{camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0);};
  const look=(dx,dy)=>{yaw-=dx*.003;pitch=THREE.MathUtils.clamp(pitch-dy*.003,-1.18,1.18);yawPitch();};
  const clear=()=>{keys.clear();touchMoves.clear();pointer=null;canvas.classList.remove('dragging','selectable');onHover?.(null);};
  const bindings=[];
  const listen=(el,name,fn,opts)=>{el.addEventListener(name,fn,opts);bindings.push(()=>el.removeEventListener(name,fn,opts));};
  listen(window,'keydown',e=>{
    if(!isActive()||!keyMap[e.code]||e.altKey||e.ctrlKey||e.metaKey||/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName))return;
    e.preventDefault();keys.add(e.code);
  });
  listen(window,'keyup',e=>keys.delete(e.code));
  listen(window,'blur',clear);listen(document,'visibilitychange',()=>{if(document.hidden)clear();});
  listen(canvas,'blur',clear);
  listen(canvas,'pointerdown',e=>{
    if(!isActive()||pointer||e.button!==0)return;
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,y:e.clientY,total:0};
    e.preventDefault();
  });
  listen(canvas,'pointermove',e=>{
    if(!isActive())return;
    if(!pointer){
      if(e.pointerType==='mouse')onHover?.(e);return;
    }
    if(e.pointerId!==pointer.id)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    pointer.x=e.clientX;pointer.y=e.clientY;pointer.total+=Math.hypot(dx,dy);
    if(pointer.total>6){canvas.classList.add('dragging');look(-dx,-dy);}
  });
  listen(canvas,'pointerup',e=>{
    if(!pointer||e.pointerId!==pointer.id)return;
    const click=pointer.total<=6;pointer=null;canvas.classList.remove('dragging');
    if(click&&isActive())onSelect(e);
  });
  for(const ev of ['pointercancel','lostpointercapture'])listen(canvas,ev,()=>{pointer=null;canvas.classList.remove('dragging');});
  for(const btn of document.querySelectorAll('[data-move]')){
    listen(btn,'pointerdown',e=>{
      if(!isActive())return;e.preventDefault();btn.setPointerCapture(e.pointerId);touchMoves.set(e.pointerId,btn.dataset.move);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])listen(btn,event,e=>touchMoves.delete(e.pointerId));
    listen(btn,'keydown',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();touchMoves.set('keyboard-'+btn.dataset.move,btn.dataset.move);}});
    listen(btn,'keyup',e=>{if(e.code==='Space'||e.code==='Enter')touchMoves.delete('keyboard-'+btn.dataset.move);});
    listen(btn,'blur',()=>touchMoves.delete('keyboard-'+btn.dataset.move));
  }
  for(const btn of document.querySelectorAll('[data-look]'))listen(btn,'click',()=>{if(isActive())look(btn.dataset.look==='left'?-150:150,0);});
  const radius=.28;
  const legal=(x,z)=>!blockers.some(b=>x>b.minX-radius&&x<b.maxX+radius&&z>b.minZ-radius&&z<b.maxZ+radius);
  const update=dt=>{
    if(!isActive())return;
    dt=Math.min(Math.max(dt,0),.2);
    const active=new Set([...keys].map(k=>keyMap[k]).concat([...touchMoves.values()]));
    if(active.has('turnLeft')||active.has('turnRight')){yaw+=((active.has('turnLeft')?1:0)-(active.has('turnRight')?1:0))*dt*1.5;yawPitch();}
    const lateral=(active.has('right')?1:0)-(active.has('left')?1:0);
    const forward=(active.has('forward')?1:0)-(active.has('back')?1:0);
    if(!lateral&&!forward)return;
    const length=Math.hypot(lateral,forward);
    const steps=Math.max(1,Math.ceil(dt/.04));
    const distance=dt*room.speed/(length*steps);
    const dx=(lateral*Math.cos(yaw)-forward*Math.sin(yaw))*distance;
    const dz=(-lateral*Math.sin(yaw)-forward*Math.cos(yaw))*distance;
    for(let i=0;i<steps;i++){
      const x=THREE.MathUtils.clamp(camera.position.x+dx,-room.width/2+radius,room.width/2-radius);
      const z=THREE.MathUtils.clamp(camera.position.z+dz,-room.depth/2+radius,room.depth/2-radius);
      if(legal(x,camera.position.z))camera.position.x=x;
      if(legal(camera.position.x,z))camera.position.z=z;
    }
  };
  yawPitch();
  return {update,clear,dispose:()=>{clear();bindings.forEach(fn=>fn());}};
}
