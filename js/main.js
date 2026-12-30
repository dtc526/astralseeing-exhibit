import {createInteraction} from './interaction.js';

const $=id=>document.getElementById(id);
const status=$('entry-status'), roomStatus=$('room-status');
let data,interaction,engine=null,mode='entrance',generation=0,roomAvailable=true,modalOpen=false;
const websiteRoot=new URL('../',import.meta.url);
const str=(v,fallback='')=>typeof v==='string'&&v.trim()?v.trim():fallback;
const num=(v,def,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(v,max)):def;

function localURL(value){
  if(typeof value!=='string'||!value.trim()||value.startsWith('/')||/^([a-z][a-z0-9+.-]*:|\\)/i.test(value))return null;
  const url=new URL(value,websiteRoot);
  if(url.origin!==websiteRoot.origin||!url.pathname.startsWith(websiteRoot.pathname))return null;
  return url.href;
}
function validate(raw){
  if(!raw||!Array.isArray(raw.artworks))throw Error('The exhibition data is missing its artwork list.');
  const r=raw.room||{};
  const room={
    width:num(r.width,14,8,30),depth:num(r.depth,14,8,30),height:num(r.height,4,3,8),
    eyeHeight:num(r.eyeHeight,1.65,1.2,2.1),artCenter:num(r.artCenter,1.65,1.3,2.3),
    speed:num(r.speed,1.5,.5,3),bench:r.bench!==false
  };
  const ids=new Set(),slots=new Set(),artworks=[],warnings=[];
  raw.artworks.forEach((a,i)=>{
    const id=str(a?.id),wall=a?.wall,pos=a?.position;
    const slot=`${wall}:${pos}`;
    if(!id||ids.has(id)||!['left','back','right'].includes(wall)||!Number.isInteger(pos)||pos<0||pos>3||slots.has(slot)){
      warnings.push(`Artwork record ${i+1} skipped: invalid/duplicate ID or wall slot.`);return;
    }
    const image=localURL(a.image);
    if(!image)warnings.push(`Artwork ${id}: invalid or missing image path.`);
    ids.add(id);slots.add(slot);
    artworks.push({
      id,wall,position:pos,title:str(a.title,'Untitled'),artist:str(a.artist),
      year:(typeof a.year==='number'&&Number.isFinite(a.year))||typeof a.year==='string'?a.year:null,
      image:image||new URL('assets/photographs/unavailable.webp',websiteRoot).href,
      thumbnail:localURL(a.thumbnail),alt:str(a.alt,str(a.title,'Untitled artwork')),
      description:str(a.description),location:str(a.location),width:num(a.width,1.8,.45,5)
    });
  });
  if(!artworks.length)throw Error('The exhibition has no valid artwork records.');
  return {title:str(raw.title,'The Astral Room'),edition:str(raw.edition),artist:str(raw.artist),description:str(raw.description,'An immersive photographic exhibition.'),placeholderMode:raw.placeholderMode===true,room,artworks,warnings};
}
function setMode(next){
  mode=next;
  for(const section of ['entrance','room','flat'])$(section).hidden=section!==next;
  engine?.controls?.clear();
  if(next==='room'){
    requestAnimationFrame(()=>{if(mode==='room'){engine?.resize();engine?.canvas.focus({preventScroll:true});}});
  }else{
    if(next==='entrance')$('enter').focus({preventScroll:true});
    if(next==='flat')$('flat-room').focus({preventScroll:true});
  }
}
function showFlat(message=''){
  generation++;$('room-loading').hidden=true;setMode('flat');
  $('flat-status').textContent=message|| (data?.warnings.length?data.warnings.join(' '):'');
}
function showEntrance(){
  generation++;$('room-loading').hidden=true;setMode('entrance');
}
function fallback(reason){
  roomAvailable=false;$('enter').disabled=true;$('flat-room').disabled=true;
  const msg=`3D viewing is unavailable. ${reason} The 2D exhibition is still available.`;
  status.textContent=msg;showFlat(msg);
  engine?.destroy();engine=null;
}
async function setup(){
  try {
    const response=await fetch(new URL('data/exhibition.json',websiteRoot));
    if(!response.ok)throw Error(`Exhibition data could not be loaded (HTTP ${response.status}).`);
    data=validate(await response.json());
    document.title=`${data.title} — Astral Seeing`;
    $('exhibit-title').textContent=data.title;
    $('edition').textContent=data.edition;$('edition').hidden=!data.edition;
    $('exhibit-description').textContent=data.description;
    document.querySelectorAll('[data-exhibition-title]').forEach(e=>e.textContent=data.title);
    const hero=document.querySelector('.entrance-visual img');hero.src=data.artworks[0].image;
    hero.addEventListener('error',()=>hero.hidden=true,{once:true});
    document.querySelector('.visual-caption').textContent=data.placeholderMode?'Prototype artwork · 01':data.artworks[0].title;
    interaction=createInteraction(data,open=>{modalOpen=open;engine?.controls.clear();});
    status.textContent=data.placeholderMode?`Prototype · ${data.artworks.length} synthetic placeholder works`:`${data.artworks.length} works`;
    if(data.warnings.length)status.textContent+=` · ${data.warnings.length} data warning(s)`;
    $('enter').disabled=false;$('enter-flat').disabled=false;
  }catch(err){
    status.textContent=`${err.message} Refresh to try again, or return to Astral Seeing.`;
    console.error(err);
  }
}
async function enterRoom(){
  if(!data||!roomAvailable)return;
  const token=++generation;
  setMode('room');$('room-loading').hidden=false;$('loading-label').textContent='Opening the room…';
  if(engine){
    $('room-loading').hidden=true;engine.resize();engine.canvas.focus({preventScroll:true});return;
  }
  let partial=null;
  try{
    const [THREE,{createGallery,disposeScene},{createControls}]=await Promise.all([
      import('../vendor/three.module.js'),import('./gallery.js'),import('./controls.js')
    ]);
    if(token!==generation)return;
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.NoToneMapping;
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(70,1,.08,80);
    camera.position.set(0,data.room.eyeHeight,data.room.depth/2-1.35);
    const canvas=renderer.domElement;canvas.tabIndex=0;
    canvas.setAttribute('aria-label','3D photography gallery. Drag or Q / E to look, WASD or arrows to move. A keyboard-accessible 2D gallery is available.');
    canvas.setAttribute('role','img');
    $('viewport').append(canvas);
    let disposed=false,dirty=true;
    const destroy=()=>{
      if(disposed)return;disposed=true;renderer.setAnimationLoop(null);
      partial?.controls?.dispose();window.removeEventListener('resize',resize);
      observer.disconnect();disposeScene(scene);renderer.dispose();canvas.remove();
    };
    const resize=()=>{
      if(mode!=='room'||disposed)return;
      const el=$('viewport');const w=el.clientWidth,h=el.clientHeight;
      if(!w||!h)return;
      camera.aspect=w/h;camera.fov=w<h?Math.min(88,70+(1-w/h)*25):70;camera.updateProjectionMatrix();
      renderer.setSize(w,h,false);dirty=true;
    };
    const observer=new ResizeObserver(resize);observer.observe($('viewport'));
    window.addEventListener('resize',resize);
    partial={destroy,resize,canvas};
    resize();
    // Render immediately; photos then populate while the loading status is visible.
    const {selectable,blockers}=await createGallery(scene,data,(count,total)=>{
      if(token===generation)$('loading-label').textContent=`Preparing photographs · ${count} of ${total}`;
    });
    if(token!==generation){destroy();return;}
    const raycaster=new THREE.Raycaster(),vec=new THREE.Vector2();
    const getIndex=e=>{
      const r=canvas.getBoundingClientRect();
      vec.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
      raycaster.setFromCamera(vec,camera);
      const hit=raycaster.intersectObjects(selectable,false)[0];
      return hit?.object.userData.artIndex??null;
    };
    const controls=createControls({
      camera,canvas,room:data.room,blockers,
      isActive:()=>mode==='room'&&!modalOpen&&$('room-loading').hidden&&!document.hidden,
      onSelect:e=>{const idx=getIndex(e);if(idx!==null)interaction.open(idx);},
      onHover:e=>{const idx=e?getIndex(e):null;canvas.classList.toggle('selectable',idx!==null);}
    });
    partial.controls=controls;engine=partial;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(engine===partial)fallback('The graphics context was lost.');},{once:true});
    let last=performance.now();
    const lastPosition=camera.position.clone(),lastRotation=camera.quaternion.clone();
    renderer.setAnimationLoop(now=>{
      const dt=(now-last)/1000;last=now;
      if(mode!=='room'||document.hidden||disposed)return;
      controls.update(dt);
      if(dirty||!lastPosition.equals(camera.position)||!lastRotation.equals(camera.quaternion)){
        renderer.render(scene,camera);dirty=false;lastPosition.copy(camera.position);lastRotation.copy(camera.quaternion);
      }
    });
    $('room-loading').hidden=true;roomStatus.textContent='';
    canvas.focus({preventScroll:true});
  }catch(err){
    partial?.destroy();console.warn('3D unavailable:',err);
    if(token===generation)fallback('Your browser or graphics device could not open the room.');
  }
}
$('enter').addEventListener('click',enterRoom);
$('enter-flat').addEventListener('click',()=>showFlat());
$('show-flat').addEventListener('click',()=>showFlat());
$('exit-room').addEventListener('click',showEntrance);
$('cancel-load').addEventListener('click',showEntrance);
$('flat-room').addEventListener('click',enterRoom);
$('flat-exit').addEventListener('click',showEntrance);
setup();
