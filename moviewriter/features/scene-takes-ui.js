// Scene alternatives are auditioned in this dialog until the writer chooses Use in script.
(() => {
  const mw=window.MW;
  const el=document.createElement('dialog');
  el.className='scene-takes-dialog';
  el.setAttribute('aria-labelledby','takes-title');
  el.innerHTML=`
    <header><div><h2 id="takes-title">Scene takes</h2><p class="takes-scene"></p></div><button class="takes-x" data-action="close" aria-label="Close scene takes">×</button></header>
    <div class="takes-toolbar">
      <label for="takes-choice">Take</label><select id="takes-choice"></select>
      <button data-action="create">New take…</button>
      <label class="takes-compare"><input type="checkbox">Compare with script</label>
    </div>
    <form class="takes-form" hidden><label for="takes-name">Name this take</label><input id="takes-name" required maxlength="80" autocomplete="off"><button>Create from script</button><button type="button" data-action="cancel">Cancel</button></form>
    <div class="takes-headings" aria-hidden="true"><span>In script</span><span>Selected take</span></div>
    <div class="takes-preview" tabindex="0" aria-label="Scene take preview"></div>
    <footer><span role="status"></span><button data-action="copy">Copy line into script</button><button data-action="use">Use in script</button></footer>`;
  document.body.append(el);
  const $=selector=>el.querySelector(selector),select=$('select'),compare=$('.takes-compare input'),preview=$('.takes-preview'),status=$('[role=status]'),form=$('form');
  let sceneId=null,selectedLine=-1,previousFocus=null;
  function paragraph(block,index,selectable){
    const line=document.createElement(selectable?'button':'div');
    line.className='takes-line';
    if(!block){line.classList.add('takes-gap');line.setAttribute('aria-hidden','true');return line;}
    const type=document.createElement('small');type.textContent=mw.LABEL?.[block.t] || block.t;
    const text=document.createElement('span');text.textContent=block.m?.picture?'Illustration':(block.x || 'Blank line');
    line.append(type,text);
    if(selectable){
      line.type='button';line.dataset.line=index;
      line.setAttribute('aria-pressed',String(index===selectedLine));
    }
    return line;
  }
  // Align matching paragraphs around additions and cuts so one insert does not mark every later line.
  function align(a,b){
    const key=x=>JSON.stringify([x.t,x.x,x.r || [],x.m?.picture?.src || '']);
    const positions=new Map();
    b.forEach((v,j)=>{const k=key(v);if(!positions.has(k))positions.set(k,[]);positions.get(k).push(j);});
    const anchors=[];
    let next=0;
    a.forEach((v,i)=>{
      const offsets=positions.get(key(v));if(!offsets)return;
      let lo=0,hi=offsets.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(offsets[mid]<next)lo=mid+1;else hi=mid;}
      if(lo<offsets.length){const j=offsets[lo];anchors.push([i,j]);next=j+1;}
    });
    const rows=[];let i=0,j=0;
    for(const [ai,bj] of [...anchors,[a.length,b.length]]){
      while(i<ai || j<bj)rows.push([i<ai?i++:-1,j<bj?j++:-1,true]);
      if(ai<a.length){rows.push([ai,bj,false]);i++;j++;}
    }
    return rows;
  }
  function render(){
    const scene=mw.sceneTakes.list(sceneId);if(!scene){el.close();return;}
    const requested=select.value;
    select.replaceChildren(...scene.takes.map(t=>new Option(t.name+(t.id===scene.activeId?' · In script':''),t.id)));
    select.value=scene.takes.some(t=>t.id===requested)?requested:scene.activeId;
    const active=scene.takes.find(t=>t.id===scene.activeId), chosen=scene.takes.find(t=>t.id===select.value);
    const alternative=chosen.id!==active.id;
    $('.takes-scene').textContent=mw.tidyCase(scene.heading,true);
    compare.disabled=!alternative;
    const sideBySide=compare.checked && alternative;
    el.classList.toggle('takes-comparing',sideBySide);
    $('.takes-headings span:last-child').textContent=chosen.name;
    $('.takes-headings').hidden=!sideBySide;
    $('[data-action=use]').disabled=!alternative;
    $('[data-action=copy]').disabled=!alternative || selectedLine<0 || selectedLine>=chosen.blocks.length;
    preview.replaceChildren();
    const frag=document.createDocumentFragment();
    if(sideBySide){
      for(const [i,j,different] of align(active.blocks,chosen.blocks)){
        const row=document.createElement('div');row.className=different?'takes-pair takes-changed':'takes-pair';
        row.append(paragraph(active.blocks[i],i,false),paragraph(chosen.blocks[j],j,j>=0));frag.append(row);
      }
    }else for(const [i,block] of chosen.blocks.entries()) frag.append(paragraph(block,i,alternative));
    if(!frag.childNodes.length){const empty=document.createElement('p');empty.textContent='This scene is empty.';frag.append(empty);}
    preview.append(frag);
  }
  function followingPage(){
    let b=mw.sceneTakes.headingFor(sceneId)?.nextElementSibling;
    while(b && !mw.isSceneHeading(b))b=b.nextElementSibling;
    return b?mw.pageOf?.get(b):null;
  }
  function open(){
    const scene=mw.sceneTakes?.list();
    if(!scene){mw.toast('Place the cursor in a scene to see its takes.');return;}
    previousFocus=document.activeElement;sceneId=scene.sceneId;selectedLine=-1;
    select.replaceChildren();compare.checked=false;form.hidden=true;status.textContent='';
    if(!el.open)el.showModal();
    render();select.focus();
  }
  el.addEventListener('close',()=>{sceneId=null;if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});});
  el.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation();});
  select.onchange=()=>{selectedLine=-1;status.textContent='';render();preview.scrollTop=0;};
  compare.onchange=render;
  el.onclick=e=>{
    const target=e.target.closest('button');if(!target)return;
    if(target.dataset.line!=null){
      selectedLine=Number(target.dataset.line);preview.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
      target.setAttribute('aria-pressed','true');$('[data-action=copy]').disabled=false;return;
    }
    switch(target.dataset.action){
      case 'close':el.close();break;
      case 'create':form.hidden=false;$('#takes-name').value='';$('#takes-name').focus();break;
      case 'cancel':form.hidden=true;select.focus();break;
      case 'use':{
        const before=followingPage();
        if(mw.sceneTakes.switchTo(select.value,sceneId)){
          const after=followingPage();selectedLine=-1;render();
          status.textContent=before && after && before!==after?'Next scene moved from page '+before+' to '+after+'.':'Take is in the script.';
        }
        break;
      }
      case 'copy':
        if(selectedLine>=0 && mw.sceneTakes.restoreLine(select.value,selectedLine,sceneId)){
          status.textContent='Line copied into the active take.';render();
        }
    }
  };
  form.onsubmit=e=>{
    e.preventDefault();const name=$('#takes-name').value.trim();if(!name)return;
    const id=mw.sceneTakes.create(name,sceneId);
    if(id){form.hidden=true;render();select.value=id;selectedLine=-1;render();status.textContent='New take is in the script.';select.focus();}
  };
  mw.on('takes',()=>{if(el.open)render();});
  mw.on('load',()=>{if(el.open)el.close();});
  mw.sceneTakesUI={open};
  mw.addCommand('Scene Takes…',open,'','Scenes');
})();
