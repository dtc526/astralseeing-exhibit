const $=id=>document.getElementById(id);

function credit(a){return [a.artist,a.year,a.location].filter(v=>v!==null&&v!==undefined&&v!=='').join(' · ');}

export function createInteraction(data,onDialogChange){
  const dialog=$('inspection'), image=$('art-image'), error=$('art-error');
  let index=0,previousFocus;
  const refresh=()=>{
    const a=data.artworks[index];
    $('art-count').textContent=`${String(index+1).padStart(2,'0')} / ${String(data.artworks.length).padStart(2,'0')}`;
    $('art-title').textContent=a.title;
    $('art-credit').textContent=credit(a);
    $('art-credit').hidden=!credit(a);
    $('art-description').textContent=a.description;
    $('art-description').hidden=!a.description;
    image.hidden=false;error.hidden=true;image.alt=a.alt;image.src=a.image;
    $('prev-art').disabled=index===0;$('next-art').disabled=index===data.artworks.length-1;
    // Do not strand keyboard focus on a button that became disabled.
    if(document.activeElement===$('prev-art')&&$('prev-art').disabled)$('next-art').focus();
    if(document.activeElement===$('next-art')&&$('next-art').disabled)$('prev-art').focus();
  };
  image.addEventListener('error',()=>{image.hidden=true;error.hidden=false;});
  image.addEventListener('load',()=>{image.hidden=false;error.hidden=true;});
  const open=(i)=>{
    if(!Number.isInteger(i)||!data.artworks[i])return;
    index=i;refresh();
    if(!dialog.open){
      previousFocus=document.activeElement;onDialogChange(true);dialog.showModal();$('close-art').focus();
    }
  };
  $('prev-art').addEventListener('click',()=>{if(index>0){index--;refresh();}});
  $('next-art').addEventListener('click',()=>{if(index<data.artworks.length-1){index++;refresh();}});
  $('close-art').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{onDialogChange(false);if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});});
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'&&index>0){e.preventDefault();index--;refresh();}
    if(e.key==='ArrowRight'&&index<data.artworks.length-1){e.preventDefault();index++;refresh();}
  });
  const grid=$('flat-grid');
  data.artworks.forEach((a,i)=>{
    const card=document.createElement('button');card.type='button';card.className='art-card';card.setAttribute('aria-label',`View ${a.title}. ${a.alt}`);
    const wrap=document.createElement('span');wrap.className='card-image';
    const img=document.createElement('img');img.src=a.thumbnail||a.image;img.alt=a.alt;img.loading='lazy';img.decoding='async';
    img.addEventListener('error',()=>{img.remove();wrap.textContent='Image unavailable';});
    wrap.append(img);
    const title=document.createElement('span');title.className='card-title';title.textContent=a.title;
    const desc=document.createElement('span');desc.className='card-caption';desc.textContent=credit(a)||'';
    card.append(wrap,title);if(desc.textContent)card.append(desc);
    card.addEventListener('click',()=>open(i));grid.append(card);
  });
  return {open,get isOpen(){return dialog.open;}};
}
