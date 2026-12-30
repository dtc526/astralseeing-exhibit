import * as THREE from '../vendor/three.module.js';
import { wallCenters } from './layout.mjs';

const colorTexture=(canvas)=>{
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  return t;
};
function surfaceCanvas(w,h,draw){
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);return c;
}
function material(color){return new THREE.MeshBasicMaterial({color});}
function box(parent,w,h,d,color,x,y,z){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),Array.isArray(color)?color:material(color));
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function plane(parent,w,h,mat,x,y,z,ry=0,rx=0){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
  mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0);parent.add(mesh);return mesh;
}
function seeded(seed=17){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function wallMaterial(centers){
  const canvas=surfaceCanvas(1536,440,(ctx,w,h)=>{
    const bg=ctx.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,'#292b2c');bg.addColorStop(.13,'#3b3d3d');bg.addColorStop(.55,'#333638');bg.addColorStop(1,'#1e2223');
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    for(const center of centers){
      const x=w*center,y=h*.36;
      ctx.save();ctx.translate(x,y);ctx.scale(1,.92);
      const g=ctx.createRadialGradient(0,0,3,0,0,w*.168);
      g.addColorStop(0,'rgba(201,172,126,.47)');g.addColorStop(.36,'rgba(201,172,126,.31)');g.addColorStop(.7,'rgba(201,172,126,.08)');g.addColorStop(1,'rgba(201,172,126,0)');
      ctx.fillStyle=g;ctx.fillRect(-w*.18,-h,w*.36,h*2);ctx.restore();
    }
    const rng=seeded(14);
    for(let i=0;i<18000;i++){
      ctx.fillStyle=rng()>.5?'rgba(255,255,255,.018)':'rgba(0,0,0,.026)';
      ctx.fillRect(rng()*w,rng()*h,1+rng()*2,1+rng()*2);
    }
  });
  return new THREE.MeshBasicMaterial({map:colorTexture(canvas)});
}
function floorMaterial(){
  const c=surfaceCanvas(1024,1024,(ctx,w,h)=>{
    ctx.fillStyle='#484c4c';ctx.fillRect(0,0,w,h);
    const rng=seeded(98);
    for(let i=0;i<25000;i++){
      const x=rng()*w,y=rng()*h,r=1+rng()*5;
      ctx.fillStyle=rng()>.5?'rgba(255,255,255,.018)':'rgba(8,10,10,.020)';ctx.fillRect(x,y,r,r);
    }
    for(let i=0;i<8;i++){
      ctx.fillStyle='#3e4242';ctx.fillRect(i*w/8,0,1,h);ctx.fillRect(0,i*h/8,w,1);
    }
  });
  return new THREE.MeshBasicMaterial({map:colorTexture(c)});
}
function floorGlow(){
  return new THREE.MeshBasicMaterial({map:colorTexture(surfaceCanvas(128,128,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(210,185,138,.24)');g.addColorStop(1,'rgba(210,185,138,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  })),transparent:true,depthWrite:false});
}
function labelTexture(title,index){
  const c=surfaceCanvas(640,196,(ctx,w,h)=>{
    ctx.fillStyle='#d3cfc2';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#494945';ctx.font='22px sans-serif';ctx.fillText(String(index+1).padStart(2,'0'),24,43);
    ctx.fillStyle='#181a19';ctx.font='34px Georgia';let t=title;
    while(ctx.measureText(t).width>w-48&&t.length>2)t=t.slice(0,-2)+'…';
    ctx.fillText(t,24,102);
    ctx.fillStyle='#555752';ctx.font='19px sans-serif';ctx.fillText('ASTRAL SEEING',24,155);
  });
  return new THREE.MeshBasicMaterial({map:colorTexture(c)});
}
function unavailableTexture(){
  return colorTexture(surfaceCanvas(1024,680,(ctx,w,h)=>{
    ctx.fillStyle='#323638';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#656a69';ctx.lineWidth=3;ctx.strokeRect(30,30,w-60,h-60);
    ctx.fillStyle='#d5d6cc';ctx.font='40px sans-serif';ctx.textAlign='center';ctx.fillText('Image unavailable',w/2,h/2);
  }));
}
async function loadTexture(url){
  try{
    const t=await new THREE.TextureLoader().loadAsync(url);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
    return {texture:t,ratio:t.image.width/t.image.height,failed:false};
  }catch{
    return {texture:unavailableTexture(),ratio:1024/680,failed:true};
  }
}
export async function createGallery(scene,data,onProgress=()=>{}){
  const {width:W,depth:D,height:H,artCenter,bench}=data.room;
  const walls={
    left:{length:D,x:-W/2+.025,z:0,ry:Math.PI/2},
    back:{length:W,x:0,z:-D/2+.025,ry:0},
    right:{length:D,x:W/2-.025,z:0,ry:-Math.PI/2}
  };
  // Center each work within an equal-width segment of its occupied wall.
  // Use the same normalized centers for the frames and their spotlights.
  for(const [key,wall] of Object.entries(walls)){
    wall.centers=wallCenters(data.artworks,key);
  }
  scene.background=new THREE.Color('#212424');
  // Architectural surfaces with baked warm wall washes; prints intentionally unlit.
  plane(scene,W,D,floorMaterial(),0,0,0,0,-Math.PI/2);
  plane(scene,W,D,material('#232526'),0,H,0,0,Math.PI/2);
  for (const [key,wall] of Object.entries(walls)){
    plane(scene,wall.length,H,wallMaterial(wall.centers.values()),wall.x,H/2,wall.z,wall.ry);
    const base=new THREE.Group();base.position.set(wall.x,.065,wall.z);base.rotation.y=wall.ry;scene.add(base);
    box(base,wall.length,.13,.045,'#181a1b',0,0,.018);
    const track=new THREE.Group();track.position.set(wall.x,H-.11,wall.z);track.rotation.y=wall.ry;scene.add(track);
    box(track,wall.length-.75,.11,.12,'#111313',0,0,.68);
    for(const center of wall.centers.values()){
      const x=(center-.5)*wall.length;
      box(track,.28,.13,.25,'#101213',x,-.02,.68);
      box(track,.22,.018,.20,'#f0d7a3',x,-.095,.68);
      plane(track,.24,.24,new THREE.MeshBasicMaterial({color:'#f0d7a3',transparent:true,opacity:.08}),x,-.105,.68,0,-Math.PI/2);
      const wx=wall.x+Math.cos(wall.ry)*x+Math.sin(wall.ry)*1.85;
      const wz=wall.z-Math.sin(wall.ry)*x+Math.cos(wall.ry)*1.85;
      plane(scene,3.8,3.8,floorGlow(),wx,.012,wz,0,-Math.PI/2);
    }
  }
  // Rear wall and a simple recessed entrance motif.
  plane(scene,W,H,wallMaterial([]),0,H/2,D/2-.025,Math.PI);
  const door=new THREE.Group();door.position.set(0,0,D/2-.05);door.rotation.y=Math.PI;scene.add(door);
  box(door,2.42,2.91,.045,'#151718',0,1.455,.015);
  box(door,2.23,2.74,.035,'#333738',0,1.37,.048);
  box(door,.025,2.74,.026,'#171a1a',0,1.37,.071);
  box(door,.12,.045,.055,'#8c8d83',-.18,1.05,.08);
  box(door,.12,.045,.055,'#8c8d83',.18,1.05,.08);
  const sign=surfaceCanvas(1024,160,(ctx,w,h)=>{ctx.fillStyle='#bcb6a9';ctx.font='52px Georgia';ctx.textAlign='center';ctx.fillText(data.title,w/2,90,w-25);});
  plane(door,2.5,.39,new THREE.MeshBasicMaterial({map:colorTexture(sign),transparent:true}),0,3.3,.08);
  const blockers=[];
  if(bench){
    const benchGroup=new THREE.Group();scene.add(benchGroup);
    box(benchGroup,2.9,.105,.83,'#292c2c',0,.46,0);
    box(benchGroup,2.84,.032,.77,'#424441',0,.528,0);
    for(const x of [-1.12,1.12])box(benchGroup,.16,.41,.67,'#17191a',x,.205,0);
    const shadow=new THREE.MeshBasicMaterial({map:colorTexture(surfaceCanvas(256,128,(ctx,w,h)=>{const g=ctx.createRadialGradient(w/2,h/2,6,w/2,h/2,w/2);g.addColorStop(0,'rgba(3,5,5,.7)');g.addColorStop(.55,'rgba(3,5,5,.45)');g.addColorStop(1,'rgba(3,5,5,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);})),transparent:true,depthWrite:false});
    plane(scene,3.7,1.45,shadow,0,.016,0,0,-Math.PI/2);
    blockers.push({minX:-1.45,maxX:1.45,minZ:-.415,maxZ:.415});
  }
  let complete=0;
  const selectable=[];
  await Promise.all(data.artworks.map(async(a,index)=>{
    const info=await loadTexture(a.image);
    const wall=walls[a.wall];
    let w=Math.min(a.width,wall.length/wall.centers.size-.45);
    let h=w/info.ratio;
    const maxH=Math.min(2.1,2*(Math.min(artCenter-.31,H-artCenter-.40)));
    if(h>maxH){h=maxH;w=h*info.ratio;}
    const x=(wall.centers.get(a.position)-.5)*wall.length;
    const group=new THREE.Group();group.position.set(wall.x+Math.cos(wall.ry)*x,artCenter,wall.z-Math.sin(wall.ry)*x);
    group.rotation.y=wall.ry;scene.add(group);
    // Tight matte border, shallow depth and a subtly offset shadow.
    const shadow=new THREE.MeshBasicMaterial({color:'#111313',transparent:true,opacity:.38});
    plane(group,w+.16,h+.16,shadow,.035,-.045,.008);
    const frame=box(group,w+.082,h+.082,.075,'#101212',0,0,.055);
    frame.userData.artIndex=index;selectable.push(frame);
    const print=plane(group,w,h,new THREE.MeshBasicMaterial({map:info.texture,toneMapped:false}),0,0,.096);
    print.userData.artIndex=index;selectable.push(print);
    plane(group,.39,.12,labelTexture(a.title,index),Math.max(0,w/2-.16),-h/2-.17,.025);
    if(info.failed) group.userData.imageFailed=true;
    onProgress(++complete,data.artworks.length);
  }));
  return {selectable,blockers};
}
export function disposeScene(scene){
  const resources=new Set();
  scene.traverse(o=>{
    if(o.geometry)resources.add(o.geometry);
    for(const mat of (Array.isArray(o.material)?o.material:[o.material])){
      if(!mat)continue;if(mat.map)resources.add(mat.map);resources.add(mat);
    }
  });
  resources.forEach(r=>r.dispose());
}

