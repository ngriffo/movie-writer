(() => {
  const mw=window.MW, body=document.body;
  const parts={rail:document.querySelector('.rail'),tools:document.querySelector('.floating-tools'),dock:document.querySelector('.dock')};
  const key='moviewriter.workspace.v1';
  const defaults=()=>({side:'left',seamlessFocus:true,deskColor:'auto',paperColor:'auto',inkColor:'auto',caretColor:'auto',width:272,height:520,hidden:{rail:false,tools:false,dock:false},positions:{},toolbarOrder:[],tabOrder:[],hiddenControls:[],toolbarCustom:false,toolbarItems:[],toolbarRev:2});
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(Math.max(hi,lo),v));
  const widthRange=()=>[190,Math.min(520,Math.max(190,innerWidth-390))];
  let model=defaults(), arranging=false, frame=0;
  function sanitized(value){
    const next=defaults();
    if(!value || typeof value!=='object')return next;
    if(['auto','black','graphite','gray'].includes(value.deskColor))next.deskColor=value.deskColor;
    if(['auto','white','ivory','night'].includes(value.paperColor))next.paperColor=value.paperColor;
    for(const name of ['deskColor','paperColor','inkColor','caretColor']){
      if(typeof value[name]==='string' && /^#[0-9a-f]{6}$/i.test(value[name])) next[name]=value[name].toLowerCase();
    }
    if(['left','right','float'].includes(value.side))next.side=value.side;
    if(Number.isFinite(value.width)) next.width=clamp(value.width,190,520);
    if(Number.isFinite(value.height)) next.height=clamp(value.height,160,1800);
    next.seamlessFocus=value.seamlessFocus!==false;
    next.toolbarCustom=value.toolbarCustom===true;
    for(const name of ['toolbarOrder','tabOrder','hiddenControls','toolbarItems']){
      if(Array.isArray(value[name]))next[name]=[...new Set(value[name].filter(id=>typeof id==='string' && id.length<100))];
    }
    // Toolbars saved before the one-line bar listed every old button. Convert those once; keep the tools someone added.
    if(value.toolbarRev!==2){
      const old=['tabs','view','act:library','act:import','act:save','act:print','act:focus','act:glass','act:theme','workspace','act:palette','help'];
      if(old.filter(id=>next.toolbarItems.includes(id)).length>5){
        const added=next.toolbarItems.filter(id=>id==='element'||id.startsWith('cmd:'));
        next.toolbarCustom=next.toolbarCustom&&added.length>0;
        next.toolbarItems=next.toolbarCustom?['tabs',...added,'act:library','act:palette','workspace']:[];
      }
      next.toolbarOrder=[];next.hiddenControls=next.hiddenControls.filter(id=>!id.startsWith('tool:'));
    }
    for(const id of Object.keys(parts)){
      next.hidden[id]=value.hidden?.[id]===true;
      const p=value.positions?.[id];
      if(Number.isFinite(p?.x)&&Number.isFinite(p?.y))next.positions[id]={x:clamp(p.x,0,1),y:clamp(p.y,0,1)};
    }
    return next;
  }
  try{model=sanitized(JSON.parse(localStorage.getItem(key)));}catch{}
  const state=()=>({...structuredClone(model),arranging,...(mw.workspacePanels?.snapshot ? {windows:mw.workspacePanels.snapshot()}: {})});
  function customizeControls(){
    for(const [selector,attribute,order,prefix] of [['.top .tools','act',model.toolbarOrder,'tool'],['.tabs','tab',model.tabOrder,'tab']]){
      if(prefix==='tool' && model.toolbarCustom) continue;
      const container=document.querySelector(selector);const controls=[...container.querySelectorAll(':scope > [data-'+attribute+']')];
      for(const el of controls){
        if(!el.dataset.defaultOrder) el.dataset.defaultOrder=String(controls.indexOf(el)+1);
        const id=el.dataset[attribute], rank=order.indexOf(id);
        el.style.order=order.length ? String(rank<0?order.length+Number(el.dataset.defaultOrder):rank) : '';
        el.classList.toggle('workspace-control-hidden',model.hiddenControls.includes(prefix+':'+id));
      }
      if(prefix==='tab' && controls.length){
        if(controls.every(el=>el.classList.contains('workspace-control-hidden')))controls[0].classList.remove('workspace-control-hidden');
        if(container.querySelector('.on.workspace-control-hidden'))controls.find(el=>!el.classList.contains('workspace-control-hidden'))?.click();
      } else if(prefix==='tool'){
        container.classList.toggle('workspace-reordered',order.length>0 || model.hiddenControls.some(id=>id.startsWith('tool:')));
      }
    }
  }
  function goalPosition(){
    const popup=document.querySelector('.room-gp');
    if(!popup?.classList.contains('open'))return;
    const anchor=document.querySelector('.room-goal').getBoundingClientRect();
    if(!anchor.width)return;
    popup.style.left=clamp(anchor.right-popup.offsetWidth,8,innerWidth-popup.offsetWidth-8)+'px';
    popup.style.top=clamp(anchor.bottom+7,65,innerHeight-popup.offsetHeight-8)+'px';
    popup.style.right='auto';
  }
  function limits(part){
    return {x:8,y:62,dx:Math.max(0,innerWidth-part.offsetWidth-16),dy:Math.max(0,innerHeight-part.offsetHeight-70)};
  }
  function locate(id){
    const part=parts[id], pos=model.positions[id];
    if(!pos || (id==='rail' && model.side!=='float')){
      part.classList.remove('workspace-positioned');
      part.style.removeProperty('--panel-x');part.style.removeProperty('--panel-y');return;
    }
    part.classList.add('workspace-positioned');
    const v=limits(part);
    part.style.setProperty('--panel-x',(v.x+pos.x*v.dx)+'px');
    part.style.setProperty('--panel-y',(v.y+pos.y*v.dy)+'px');
  }
  function render(){
    body.dataset.navigator=model.side;
    body.classList.toggle('seamless-focus',!mw.NATIVE && model.seamlessFocus);
    body.dataset.deskColor=model.deskColor;
    body.dataset.paperColor=model.paperColor;
    for(const [key,token] of [['deskColor','desk'],['paperColor','paper'],['inkColor','ink'],['caretColor','caret']]){
      const value=model[key];
      body.toggleAttribute('data-custom-'+token,value.startsWith('#'));
      if(value.startsWith('#')) body.style.setProperty('--workspace-'+token,value);
      else body.style.removeProperty('--workspace-'+token);
    }
    if(model.paperColor.startsWith('#')){
      const channels=model.paperColor.slice(1).match(/../g).map(pair=>{
        const s=parseInt(pair,16)/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
      });
      const light=channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
      body.style.setProperty('--workspace-paper-contrast',light>.179?'#000000':'#ffffff');
    }
    const width=clamp(model.width,...widthRange());
    body.style.setProperty('--rail-w',width+'px');
    body.style.setProperty('--floating-rail-height',clamp(model.height,160,innerHeight-76)+'px');
    for(const [id,part] of Object.entries(parts)){
      part.classList.toggle('workspace-hidden',model.hidden[id]);
      locate(id);
    }
    const docked=!model.hidden.rail && !body.classList.contains('mw-scenes-detached') && !body.classList.contains('focus') && model.side!=='float';
    const left=docked && model.side==='left'?width+36:24;
    const right=docked && model.side==='right'?width+36:24;
    body.style.setProperty('--workspace-left',left+'px');body.style.setProperty('--workspace-right',right+'px');
    body.style.setProperty('--workspace-center','calc(50% + '+((left-right)/2)+'px)');
    edge.setAttribute('aria-valuenow',Math.round(width));edge.setAttribute('aria-valuemax',widthRange()[1]);
    body.classList.toggle('workspace-arranging',arranging);
    customizeControls();goalPosition();
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;mw.fitDesk();mw.placeGlider?.();});
    window.dispatchEvent(new Event('workspacechange'));
  }
  function save(){try{localStorage.setItem(key,JSON.stringify(model));}catch{}}
  function set(patch){
    const next=sanitized({...model,...patch,hidden:{...model.hidden,...patch.hidden},positions:{...model.positions,...patch.positions}});
    if(next.side==='float' && !next.positions.rail)next.positions.rail={x:.1,y:.15};
    model=next;syncToolVisibility();render();save();
  }
  function restore(value){model=sanitized(value);if(model.side==='float'&&!model.positions.rail)model.positions.rail={x:.1,y:.15};syncToolVisibility();mw.workspacePanels?.restore?.(value?.windows || {});render();save();}
  function arrange(value){arranging=!!value;render();}
  function drag(node,begin,move,end){
    node.addEventListener('pointerdown',event=>{
      if(event.button!==0 || event.isPrimary===false)return;
      const data=begin(event);if(!data)return;
      event.preventDefault();event.stopPropagation();
      const start={x:event.clientX,y:event.clientY},pointer=event.pointerId;
      body.classList.add('workspace-dragging');
      try{node.setPointerCapture(pointer);}catch{}
      const update=e=>{
        if(e.pointerId!==pointer)return;
        move(e,data,e.clientX-start.x,e.clientY-start.y);
      };
      const finish=e=>{
        if(e.pointerId!==pointer)return;
        window.removeEventListener('pointermove',update);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);
        body.classList.remove('workspace-dragging');
        try{node.releasePointerCapture(pointer);}catch{}
        end?.(e,data);save();render();
      };
      window.addEventListener('pointermove',update);window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);
    });
  }
  const edge=document.createElement('div');
  edge.className='workspace-resize';edge.title='Drag to resize Navigator. Double-click for the standard width.';
  edge.tabIndex=0;edge.setAttribute('role','separator');edge.setAttribute('aria-label','Navigator width');edge.setAttribute('aria-orientation','vertical');edge.setAttribute('aria-valuemin','190');
  parts.rail.append(edge);
  edge.ondblclick=()=>set({width:272});
  edge.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const [lo,hi]=widthRange(), sign=model.side==='right'?-1:1;
    set({width: e.key==='Home'?lo:e.key==='End'?hi:clamp(parts.rail.offsetWidth+(e.key==='ArrowRight'?1:-1)*sign*(e.shiftKey?32:8),lo,hi)});
  };
  drag(edge,()=>({width:parts.rail.offsetWidth}),(_,d,dx)=>{model.width=clamp(d.width+dx*(model.side==='right'?-1:1),...widthRange());render();});
  const bottom=document.createElement('div');bottom.className='workspace-height';bottom.title='Resize Navigator height';parts.rail.append(bottom);
  drag(bottom,()=>({height:parts.rail.offsetHeight}),(_,d,dx,dy)=>{model.height=clamp(d.height+dy,160,innerHeight-76);render();});
  for(const [id,part] of Object.entries(parts)){
    const grip=document.createElement('button');grip.type='button';grip.className='workspace-grip';
    const name={rail:'Navigator',tools:'Floating tools',dock:'Element bar'}[id];
    grip.textContent=name;grip.title='Drag '+name+' to move. Use arrow keys to nudge.';
    part.prepend(grip);
    grip.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();const r=part.getBoundingClientRect();
      place(id,r.left+({'ArrowLeft':-16,'ArrowRight':16}[e.key]||0),r.top+({'ArrowUp':-16,'ArrowDown':16}[e.key]||0));save();
    };
    drag(grip,()=>{const r=part.getBoundingClientRect();return {x:r.left,y:r.top,moved:false};},
      (e,d,dx,dy)=>{if(Math.abs(dx)+Math.abs(dy)<3 && !d.moved)return;d.moved=true;place(id,d.x+dx,d.y+dy);},
      (e,d)=>{if(id==='rail' && d.moved && (e.clientX<36 || e.clientX>innerWidth-36))model.side=e.clientX<36?'left':'right';});
  }
  function place(id,x,y){
    if(id==='rail' && model.side!=='float'){model.side='float';body.dataset.navigator='float';}
    const v=limits(parts[id]);
    model.positions[id]={x:clamp((x-v.x)/(v.dx||1),0,1),y:clamp((y-v.y)/(v.dy||1),0,1)};
    render();
  }
  function syncToolVisibility(){
    if(mw.floatingTools && mw.floatingTools.visible===model.hidden.tools)mw.floatingTools.toggle('visible');
  }
  if(localStorage.getItem(key)) syncToolVisibility();
  else model.hidden.tools=mw.floatingTools?.visible===false;
  window.addEventListener('floatingvisibility',e=>{
    if(model.hidden.tools===!e.detail)return;
    model.hidden.tools=!e.detail;render();save();
  });
  new MutationObserver(goalPosition).observe(document.querySelector('.room-gp'),{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',render);
  document.addEventListener('mw-panels-changed',render);
  window.addEventListener('mw-panels-changed',render);
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && arranging){arrange(false);}});
  mw.on('opts',render);mw.on('ready',render);
  mw.workspace={state,set,restore,arrange,widthRange,reset:()=>restore(defaults())};
  render();
})();
