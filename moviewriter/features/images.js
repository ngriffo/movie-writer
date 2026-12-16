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
    img.title='Format picture';img.draggable=false;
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
picker.onchange=async()=>{
  const file=picker.files[0];picker.value='';if(!file)return;
  try{
    if(!['image/png','image/jpeg','image/gif'].includes(file.type))throw Error();
    const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
    const img=new Image();img.src=src;await img.decode();
    if(scriptID!==mw.state.id)return;
    const aspect=img.naturalWidth/img.naturalHeight,width=Math.min(432,500*aspect,img.naturalWidth*.75);
    const b=mw.mk('action','',{picture:{src,width,height:width/aspect}});
    mw.commit();if(insertion?.isConnected)insertion.after(b);else mw.ed.append(b);
    mw.refreshNow();mw.commit();mw.saveNow();mw.jumpTo(b);show(b);
  }catch{mw.toast('Choose a readable PNG, JPEG, or GIF picture');}
};
mw.addCommand('Insert picture…',()=>{insertion=mw.curBlock();scriptID=mw.state.id;picker.click();},'','Pictures');
mw.addCommand('Format picture…',()=>show(mw.curBlock()),'','Pictures');
mw.on('refresh',paint);
mw.pictures={arrange,show};
})();
