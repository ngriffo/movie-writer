(() => {
const mw=window.MW, left=108, column=432;
const memberships=new WeakMap();
function placement(alignment,width){
  return alignment==='left'?0:alignment==='right'?column-width:(column-width)/2;
}
function arrange(rows){
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(!r.picture || !r.b) continue;
    const group=[r];
    while(rows[i+1]?.picture && group.at(-1).b.nextElementSibling===rows[i+1].b){
      const next=rows[i+1];
      const measured=r.pointX!=null && next.pointX!=null && Math.abs(next.pointY-r.pointY)<3;
      const grouped=r.picture.pairId && r.picture.pairId===next.picture.pairId && next.y===r.y;
      if(!measured && !grouped) break;
      group.push(rows[++i]);
    }
    const startOf=item=>item.pointX ?? item.picture.pairOffset ?? 0;
    const base=startOf(group[0]),original=group.at(-1);
    const span=startOf(original)-base+original.picture.width;
    const members=group.map(item=>item.b);
    const meta=mw.getMeta(r.b), align=meta.picture.justify || meta.align || 'center';
    const scale=meta.picture.scale || 1;
    const factor=Math.min(scale,column/span, r.pointX!=null?1:Infinity);
    const origin=left+placement(align,span*factor);
    for(const item of group){
      const offset=(startOf(item)-base)*factor;
      item.pictureX=origin+offset;
      item.pictureDisplay={...item.picture,width:item.picture.width*factor,height:item.picture.height*factor};
      memberships.set(item.b,{members,x:item.pictureX-left,width:item.pictureDisplay.width,span,offset,
        measured:item.pointX!=null,baseWidth:item.picture.width});
    }
  }
}
function paint(){
  for(const img of mw.ed.querySelectorAll('.b > img')){
    const b=img.parentElement,m=memberships.get(b);
    if(!m)continue;
    b.classList.add('picture-block');
    const grouped=m.members.length>1;
    b.classList.toggle('picture-paired',grouped);
    const index=m.members.indexOf(b),prev=index>0?memberships.get(m.members[index-1]):null;
    const indent=prev?m.x-prev.x-prev.width:m.x;
    b.style.setProperty('--picture-indent',indent+'pt');
    img.style.width=m.width+'pt';
    img.title='Click to format · drag the corner to resize';img.draggable=false;
  }
}
const modal=document.createElement('div');modal.className='modal-bg';modal.id='pictureFormat';
modal.innerHTML='<div class="modal glass"><div class="m-head"><label>Picture</label><h2>Format picture</h2></div><div class="field"><label for="picture-align">Alignment</label><select id="picture-align"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></div><div class="field"><label for="picture-size">Scale</label><input id="picture-size" type="range" min="10" step="1"><output></output></div><div class="row"><button class="btn" data-reset>Reset</button><span class="spacer"></span><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-apply>Apply</button></div></div>';
document.body.append(modal);
let target=null,reset=false;
const alignment=modal.querySelector('select'),size=modal.querySelector('input'),output=modal.querySelector('output');
function show(b){
  if(!b || !mw.getMeta(b).picture){mw.toast('Select a picture first');return;}
  target=b;reset=false;
  const meta=mw.getMeta(b),group=memberships.get(b);
  alignment.value=meta.picture.justify || meta.align || 'center';
  size.max=group?.measured?100:Math.max(100,Math.floor(100*column/(group?.span || meta.picture.width)));
  size.value=Math.round(100*(meta.picture.scale || 1));output.value=size.value+'%';
  modal.querySelector('h2').textContent=group?.members.length>1?'Format picture group':'Format picture';
  mw.openModal('#pictureFormat');alignment.focus();
}
size.oninput=()=>{output.value=size.value+'%';reset=false;};
alignment.onchange=()=>{reset=false;};
modal.querySelector('[data-reset]').onclick=()=>{alignment.value=mw.getMeta(target).align || 'center';size.value=100;output.value='100%';reset=true;};
modal.querySelector('[data-cancel]').onclick=mw.closeModals;
modal.querySelector('[data-apply]').onclick=()=>{
  if(!target?.isConnected){mw.closeModals();return;}
  mw.commit();
  for(const b of memberships.get(target)?.members || [target]){
    const picture={...mw.getMeta(b).picture};
    if(reset){delete picture.justify;delete picture.scale;}
    else{picture.justify=alignment.value;picture.scale=Number(size.value)/100;}
    mw.setMeta(b,{picture});
  }
  mw.refreshNow();mw.commit();mw.saveNow();mw.closeModals();
};
mw.ed.addEventListener('click',e=>{if(e.target.matches('.b > img')){e.preventDefault();show(e.target.parentElement);}});
const picker=document.createElement('input');picker.type='file';picker.accept='image/png,image/jpeg,image/gif';picker.hidden=true;document.body.append(picker);
let insertion=null,scriptID=null;
const TYPES=['image/png','image/jpeg','image/gif'];
const isPicture=f=>f && TYPES.includes(f.type);
async function addPictures(files,after){
  const id=mw.state.id;let last=null,bad=0;
  for(const file of files){
    try{
      if(!isPicture(file))throw Error();
      const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
      const img=new Image();img.src=src;await img.decode();
      if(id!==mw.state.id)return;
      const aspect=img.naturalWidth/img.naturalHeight,width=Math.min(432,500*aspect,img.naturalWidth*.75);
      const b=mw.mk('action','',{picture:{src,width,height:width/aspect}});
      mw.commit();
      const anchor=last || after;
      if(anchor?.isConnected && anchor.parentElement===mw.ed)anchor.after(b);else mw.ed.append(b);
      last=b;
    }catch{bad++;}
  }
  if(last){mw.refreshNow();mw.commit();mw.saveNow();mw.jumpTo(last);}
  if(bad)mw.toast('Choose a readable PNG, JPEG, or GIF picture');
}
picker.multiple=true;
picker.onchange=()=>{
  const files=[...picker.files];picker.value='';
  if(files.length && scriptID===mw.state.id)addPictures(files,insertion).then(()=>{const b=mw.curBlock();if(files.length===1 && b && mw.getMeta(b).picture)show(b);});
};
// drag pictures straight onto the page
const blockAt=(x,y)=>{
  let node=null;
  if(document.caretRangeFromPoint)node=document.caretRangeFromPoint(x,y)?.startContainer;
  else if(document.caretPositionFromPoint)node=document.caretPositionFromPoint(x,y)?.offsetNode;
  let b=(node?.nodeType===1?node:node?.parentElement)?.closest?.('.b');
  if(b && b.parentElement===mw.ed)return b;
  const hit=document.elementFromPoint(x,y)?.closest?.('.b');
  return hit && hit.parentElement===mw.ed?hit:null;
};
const draggingPictures=e=>{
  const items=[...(e.dataTransfer?.items || [])].filter(i=>i.kind==='file');
  return items.length>0 && items.every(i=>TYPES.includes(i.type));
};
const veil=()=>document.querySelector('.imp-drop');
let veilText=null;
document.addEventListener('dragenter',e=>{
  const v=veil();if(!v)return;
  if(veilText==null)veilText=v.innerHTML;
  v.innerHTML=draggingPictures(e)?'<div><label>Drop to add</label><h3>Picture goes where you drop it</h3></div>':veilText;
},true);
document.addEventListener('drop',e=>{
  const files=[...(e.dataTransfer?.files || [])];
  if(!files.length || !files.every(isPicture) || mw.NATIVE && !mw.ed.contains(e.target))return;
  e.preventDefault();e.stopImmediatePropagation();
  document.body.classList.remove('dropping');
  if(document.querySelector('.modal-bg.open, dialog[open]')){mw.toast('Close this window first, then drop the picture');return;}
  addPictures(files,blockAt(e.clientX,e.clientY) || mw.curBlock() || mw.ed.lastElementChild);
},true);
// paste a copied picture
mw.ed.addEventListener('paste',e=>{
  const files=[...(e.clipboardData?.files || [])].filter(isPicture);
  if(!files.length)return;
  e.preventDefault();e.stopImmediatePropagation();
  addPictures(files,mw.curBlock());
},true);
// drag the corner to resize
const handle=document.createElement('div');handle.className='picture-handle';handle.title='Drag to resize';handle.hidden=true;document.body.append(handle);
let hoverImg=null,hideTimer=0,drag=null;
function place(img){
  const r=img.getBoundingClientRect();
  handle.style.left=(r.right-7)+'px';handle.style.top=(r.bottom-7)+'px';handle.hidden=false;hoverImg=img;
}
mw.ed.addEventListener('mouseover',e=>{if(drag)return;const img=e.target.closest?.('.b > img');if(img && memberships.get(img.parentElement)){clearTimeout(hideTimer);place(img);}});
mw.ed.addEventListener('mouseout',e=>{if(drag || !e.target.closest?.('.b > img'))return;hideTimer=setTimeout(()=>{if(!drag && !handle.hidden)handle.hidden=true;},400);});
handle.addEventListener('mouseenter',()=>clearTimeout(hideTimer));
handle.addEventListener('mouseleave',()=>{if(!drag)hideTimer=setTimeout(()=>{handle.hidden=true;},400);});
document.addEventListener('scroll',()=>{if(!drag && !handle.hidden)handle.hidden=true;},true);
handle.addEventListener('pointerdown',e=>{
  if(!hoverImg?.isConnected)return;
  const b=hoverImg.parentElement,m=memberships.get(b);if(!m)return;
  e.preventDefault();handle.setPointerCapture(e.pointerId);
  const r=hoverImg.getBoundingClientRect();
  const align=mw.getMeta(b).picture.justify || mw.getMeta(b).align || 'center';
  const factor=m.width/m.baseWidth,max=Math.min(m.measured?1:Infinity,column/m.span);
  drag={b,img:hoverImg,startX:e.clientX,startW:r.width,factor,max,dir:align==='right'?-1:align==='center'?2:1,scale:factor};
  document.body.classList.add('picture-resizing');
});
handle.addEventListener('pointermove',e=>{
  if(!drag)return;
  const w=Math.max(24,drag.startW+(e.clientX-drag.startX)*drag.dir);
  drag.scale=Math.max(.1,Math.min(drag.max,drag.factor*w/drag.startW));
  drag.img.style.width=(drag.scale/drag.factor*drag.startW)+'px';
  place(drag.img);
});
const finish=()=>{
  if(!drag)return;const d=drag;drag=null;document.body.classList.remove('picture-resizing');handle.hidden=true;
  if(!d.b.isConnected || Math.abs(d.scale-d.factor)<.005){mw.refreshNow();return;}
  mw.commit();
  for(const b of memberships.get(d.b)?.members || [d.b]){
    mw.setMeta(b,{picture:{...mw.getMeta(b).picture,scale:Math.round(d.scale*1000)/1000}});
  }
  mw.refreshNow();mw.commit();mw.saveNow();
};
handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
mw.addCommand('Insert picture…',()=>{insertion=mw.curBlock();scriptID=mw.state.id;picker.click();},'','Pictures');
mw.addCommand('Format picture…',()=>show(mw.curBlock()),'','Pictures');
mw.on('refresh',paint);
mw.pictures={arrange,show};
})();
