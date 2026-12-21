(() => {
  'use strict';
  const mw=window.MW, storageKey='moviewriter.named-workspaces.v1';
  const button=document.querySelector('#workspace-button');
  const panel=document.createElement('section');
  panel.id='workspace-settings';panel.className='glass';panel.hidden=true;
  panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','workspace-heading');
  panel.innerHTML=`
    <header><h2 id="workspace-heading">Workspace</h2><button type="button" data-command="close" aria-label="Close workspace settings">×</button></header>
    <label class="ws-focus-mode"><input type="checkbox" data-opt="focus" aria-keyshortcuts="Meta+Shift+F">Focus Mode<kbd>⌘⇧F</kbd></label>
    ${mw.NATIVE?'':'<label class="ws-focus-mode" title="Match the desk to the paper and hide page edges in Focus Mode"><input type="checkbox" id="ws-seamless">Seamless Focus</label>'}
    <fieldset><legend>Appearance</legend>
      <div class="ws-segment" role="group" aria-label="Appearance">
        <button data-ws-mode="light">Light</button>
        <button data-ws-mode="dark">Dark</button>
        <button data-ws-mode="mixed" style="flex:1.5;white-space:nowrap">Black Desk</button>
      </div>
    </fieldset>
    <fieldset class="ws-writing"><legend>Page</legend>
      <label><input type="checkbox" data-opt="writingPages">Separate pages</label>
      <label><input type="checkbox" data-opt="numbers">Scene numbers</label>
      <label><input type="checkbox" data-opt="plainHeadings" data-invert>Bold scene headings</label>
      <label><input type="checkbox" data-opt="underlineHeadings">Underline scene headings</label>
      <label><input type="checkbox" data-opt="sceneColors">Color scene headings by time of day</label>
      <label><input type="checkbox" data-opt="characterColors">Color character names</label>
    </fieldset>
    <fieldset class="ws-focus"><legend>Focus</legend>
      <label><input type="checkbox" data-opt="typewriter">Center the typing line</label>
      <label><input type="checkbox" data-opt="dim">Spotlight the current line</label>
    </fieldset>
    <fieldset class="ws-show"><legend>Show</legend>
      <label><input type="checkbox" data-part="rail">Scene navigator</label>
      <label><input type="checkbox" data-part="dock">Floating element selector</label>
      <label><input type="checkbox" id="ws-texttools">Text tools in the toolbar</label>
      <div class="ws-segment" role="group" aria-label="Navigator position"><button data-side="left">Left</button><button data-side="right">Right</button><button data-side="float">Float</button></div>
      <div class="ws-row"><label for="ws-width">Width</label><input type="range" min="180" max="480" step="1" id="ws-width"><output for="ws-width"></output></div>
      <div class="ws-row ws-glass"><label for="ws-glass">Glass</label><input type="range" min="55" max="100" step="1" id="ws-glass" title="Clear to solid"><output for="ws-glass"></output></div>
      <div class="ws-row ws-glass-edge-row"><label><input type="checkbox" id="ws-glass-edge">Glass outlines</label><button type="button" class="ws-glass-reset" title="Glass back to the default">Reset glass</button></div>
      <button type="button" class="ws-customize" onclick="MW.toolbarCustomize.open()">Customize Toolbar…</button>
    </fieldset>
    <fieldset class="ws-float"><legend>Floating tools</legend>
      <label><input type="checkbox" data-float="vision">Vision<kbd>⌥⌘V</kbd></label>
      <label><input type="checkbox" data-float="note">Margin note</label>
      <label><input type="checkbox" data-float="proof">Page proof</label>
      <label><input type="checkbox" data-float="read">Table read</label>
    </fieldset>
    <details class="ws-more ws-colors"><summary>Colors</summary>
      <fieldset><legend>Writing colors</legend>
      <div class="ws-row"><label for="ws-desk">Background</label><select id="ws-desk"><option value="auto">Match appearance</option><option value="black">Black</option><option value="graphite">Graphite</option><option value="gray">Light gray</option></select></div>
      <div class="ws-row"><label for="ws-paper">Paper</label><select id="ws-paper"><option value="auto">Match appearance</option><option value="white">White</option><option value="ivory">Warm off-white</option><option value="night">Night</option></select></div>
      </fieldset>
    </details>
    <details class="ws-more ws-controls"><summary>Layouts and sidebar tabs</summary>
      <div class="ws-row"><label for="ws-layout">Layout</label><select id="ws-layout"><option value="">Current layout</option></select></div>
      <div class="ws-library"><button type="button" data-command="save">Save layout…</button><button type="button" data-command="delete" disabled>Delete…</button></div>
      <form class="ws-name" hidden><label for="ws-name">Layout name</label><input id="ws-name" maxlength="64" required autocomplete="off"><button>Save</button><button type="button" data-command="cancel">Cancel</button></form>
      <label for="ws-control">Item</label><select id="ws-control"></select>
      <div class="ws-control-actions"><label><input type="checkbox" id="ws-control-visible">Show</label>
      <button type="button" data-command="earlier" title="Move one position earlier">Move earlier</button>
      <button type="button" data-command="later" title="Move one position later">Move later</button></div>
      ${!mw.NATIVE ? '<div class="ws-library ws-windows"><button data-window="scenes">Detach navigator</button><button data-window="tools">Detach tools</button><button data-window="dock">Detach element bar</button></div>' : ''}
      <footer><button type="button" data-command="reset">Reset layout</button><button type="button" data-command="arrange">Arrange panels</button></footer>
    </details>
    <span role="status" class="ws-status"></span>`;
  document.body.append(panel);
  const $=selector=>panel.querySelector(selector), layout=$('#ws-layout'),width=$('#ws-width'),nameForm=$('.ws-name'),name=$('#ws-name');
  const colors=[
    ['desk','deskColor','Background','--void'],['paper','paperColor','Paper','--page'],
    ['ink','inkColor','Ink','--page-ink'],['caret','caretColor','Caret','--page-ink']
  ];
  function colorValue(color){
    if(/^#[0-9a-f]{6}$/i.test(color))return color;
    if(/^#[0-9a-f]{3}$/i.test(color))return '#'+[...color.slice(1)].map(c=>c+c).join('');
    const parts=color.match(/\d+/g);
    return parts?.length>=3 ? '#'+parts.slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('') : '#000000';
  }
  const appearance=$('#ws-paper').closest('fieldset');
  for(const [id,key,label,token] of colors){
    let select=$('#ws-'+id);
    if(!select){
      const row=document.createElement('div');row.className='ws-row';
      const caption=document.createElement('label');caption.textContent=label;caption.htmlFor='ws-'+id;
      select=document.createElement('select');select.id='ws-'+id;
      select.add(new Option('Automatic','auto'));row.append(caption,select);appearance.append(row);
    }
    select.add(new Option('Custom…','custom'));
    const well=document.createElement('input');well.type='color';well.id='ws-'+id+'-well';well.hidden=true;
    well.setAttribute('aria-label','Custom '+label.toLowerCase()+' color');
    select.after(well);
    const custom=document.createElement('input');custom.id='ws-'+id+'-hex';custom.type='text';custom.maxLength=7;custom.hidden=true;
    custom.setAttribute('aria-label',label+' hex value');custom.className='ws-hex';well.after(custom);
    select.onchange=()=>{
      if(select.value==='custom'){
        const previous=getComputedStyle(document.body).getPropertyValue(token).trim();
        mw.workspace.set({[key]:colorValue(previous)});changed();custom.focus();custom.select();
      }else{mw.workspace.set({[key]:select.value});changed();}
    };
    well.oninput=()=>{mw.workspace.set({[key]:well.value});changed();};
    custom.onchange=()=>{
      const value=custom.value.trim().replace(/^#/,'');
      if(/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)){mw.workspace.set({[key]:colorValue('#'+value)});changed();}
      else{custom.value=mw.workspace.state()[key];$('.ws-status').textContent='Use a three- or six-digit hex color.';}
    };
    custom.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();custom.blur();}};
  }
  function read(){
    try { const data=JSON.parse(localStorage.getItem(storageKey));return Array.isArray(data)?data.filter(x=>x && typeof x.name==='string' && x.layout && typeof x.layout==='object'):[]; }
    catch{return [];}
  }
  function write(items){
    try{localStorage.setItem(storageKey,JSON.stringify(items));return true;}
    catch{$('.ws-status').textContent='Could not save this layout.';return false;}
  }
  function named(selected=''){
    layout.replaceChildren(new Option('Current layout',''));
    for(const item of read()) layout.add(new Option(item.name,item.name));
    layout.value=selected;
    $('[data-command=delete]').disabled=!layout.value;
  }
  const arranging=()=>!!mw.workspace?.state().arranging || document.body.classList.contains('workspace-arranging');
  function snapshot(){
    const copy=structuredClone(mw.workspace.state());
    delete copy.arranging;return copy;
  }
  const controlTypes=[
    {prefix:'tool',label:'Toolbar',selector:'.top .tools > [data-act]',data:'act',key:'toolbarOrder'},
    {prefix:'tab',label:'Sidebar tabs',selector:'.tabs > [data-tab]',data:'tab',key:'tabOrder'}
  ];
  const controlPicker=$('#ws-control'), visible=$('#ws-control-visible');
  const actionNames={insights:'Insights',save:'Save',import:'Import',focus:'Focus mode',theme:'Appearance',glass:'Glass material',print:'Print',palette:'Command bar',library:'Scripts'};
  function controls(type,state){
    const nodes=Array.from(document.querySelectorAll(type.selector));
    const entries=new Map(nodes.map(node=>[node.dataset[type.data],node]));
    const keys=[...new Set([...(state[type.key] || []),...entries.keys()])].filter(key=>entries.has(key));
    return keys.map(key=>({key,title:(type.prefix==='tool'?actionNames[key]:null) || entries.get(key).textContent.trim() || entries.get(key).title || key}));
  }
  function selectedControl(state){
    const [prefix,key]=controlPicker.value.split(':');
    const type=controlTypes.find(candidate=>candidate.prefix===prefix);
    if(!type)return null;
    const keys=controls(type,state).map(entry=>entry.key);
    const hidden=state.hiddenControls || [];
    return {key,type,keys,hidden,last:prefix==='tab' && !hidden.includes(controlPicker.value) && keys.filter(k=>!hidden.includes('tab:'+k)).length<=1};
  }
  function syncControls(state){
    if(!$('.ws-controls').open)return;
    const previous=controlPicker.value;
    controlPicker.replaceChildren();
    for(const type of controlTypes){
      const group=document.createElement('optgroup');group.label=type.label;
      for(const entry of controls(type,state)){
        group.append(new Option(entry.title,type.prefix+':'+entry.key));
      }
      controlPicker.add(group);
    }
    if([...controlPicker.options].some(option=>option.value===previous))controlPicker.value=previous;
    const selection=selectedControl(state);
    if(!selection)return;
    visible.checked=!selection.hidden.includes(controlPicker.value);visible.disabled=selection.last;
    visible.title=selection.last?'Keep at least one sidebar tab visible':'';
    $('[data-command=earlier]').disabled=selection.keys[0]===selection.key;
    $('[data-command=later]').disabled=selection.keys.at(-1)===selection.key;
  }
  $('.ws-controls').ontoggle=()=>syncControls(mw.workspace.state());
  controlPicker.onchange=()=>syncControls(mw.workspace.state());
  visible.onchange=()=>{
    const selected=selectedControl(mw.workspace.state());
    if(!selected || selected.last)return;
    const hidden=new Set(selected.hidden);
    if(visible.checked)hidden.delete(controlPicker.value);else hidden.add(controlPicker.value);
    mw.workspace.set({hiddenControls:[...hidden]});changed();
  };
  function reorder(step){
    const {key,keys,type}=selectedControl(mw.workspace.state());
    const index=keys.indexOf(key),next=index+step;
    if(index<0 || next<0 || next>=keys.length)return;
    [keys[index],keys[next]]=[keys[next],keys[index]];
    mw.workspace.set({[type.key]:keys});changed();
  }
  const TEXT_TOOLS=['cmd:Bold','cmd:Italic','cmd:Underline','element','cmd:Dual Dialogue'];
  function optSync(){
    const o=mw.state.opts;
    panel.querySelectorAll('[data-opt]').forEach(cb=>{const v=!!o[cb.dataset.opt];cb.checked='invert' in cb.dataset?!v:v;});
    const tt=$('#ws-texttools'), items=mw.toolbarCustomize?.current?.()||[];
    if(tt) tt.checked=TEXT_TOOLS.every(id=>items.includes(id));
  }
  panel.querySelectorAll('[data-opt]').forEach(cb=>cb.onchange=()=>{
    const key=cb.dataset.opt, v='invert' in cb.dataset?!cb.checked:cb.checked;
    if(key==='writingPages' && mw.writingPages) mw.writingPages.choose(v); else mw.setOpt(key,v);
    if(key==='focus')close(false);
  });
  $('#ws-texttools').onchange=e=>{ mw.toolbarCustomize?.textTools?.(e.target.checked); optSync(); };
  mw.on?.('opts',optSync);
  function sync(){
    optSync();
    for(const el of panel.querySelectorAll('[data-window]')){
      const isOpen=!!mw.workspacePanels?.snapshot()[el.dataset.window]?.open;
      el.setAttribute('aria-pressed',String(isOpen));
      el.title=(isOpen?'Dock ':'Detach ')+el.textContent;
    }
    if(!mw.workspace) return;
    const state=mw.workspace.state();
    if(!mw.NATIVE) $('#ws-seamless').checked=state.seamlessFocus;
    for(const [id,key] of colors){
      const value=state[key] || 'auto',custom=value.startsWith('#');
      $('#ws-'+id).value=custom?'custom':value;
      const well=$('#ws-'+id+'-well'),hex=$('#ws-'+id+'-hex');
      well.hidden=hex.hidden=!custom;
      if(custom){well.value=value;hex.value=value;}
    }
    syncControls(state);
    if(layout.value){
      const selected=read().find(item=>item.name===layout.value);
      if(!selected || JSON.stringify(selected.layout)!==JSON.stringify(snapshot())){
        layout.value='';$('[data-command=delete]').disabled=true;
      }
    }
    panel.querySelectorAll('[data-ws-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.wsMode===mw.appearanceMode())));
    panel.querySelectorAll('[data-side]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.side===state.side)));
    panel.querySelectorAll('[data-part]').forEach(el=>{el.checked=!state.hidden?.[el.dataset.part];});
    syncFloat();
    const [minimum,maximum]=mw.workspace.widthRange();width.min=minimum;width.max=maximum;
    width.value=state.width;$('#ws-width + output, output').textContent=state.width+' pt';
    const label=arranging()?'Done arranging':'Workspace';
    button.title=label;button.setAttribute('aria-label',label);
    button.classList.toggle('ws-arranging',arranging());
    $('[data-command=arrange]').textContent=arranging()?'Done arranging':'Arrange panels';
  }
  function position(){
    const rect=button.getBoundingClientRect();
    const top=Math.max(8,rect.bottom+8);
    panel.style.top=top+'px';
    panel.style.maxHeight=Math.max(0,innerHeight-top-8)+'px';
    panel.style.right=Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,innerWidth-rect.right))+'px';
  }
  function close(restoreFocus=true){
    panel.hidden=true;nameForm.hidden=true;button.setAttribute('aria-expanded','false');
    if(restoreFocus)button.focus();
  }
  function open(){
    if(!mw.workspace)return;
    named(layout.value);sync();panel.hidden=false;button.setAttribute('aria-expanded','true');
    $('.ws-status').textContent='';position();panel.scrollTop=0;$('.ws-focus-mode input').focus({preventScroll:true});
  }
  function changed(){layout.value='';$('[data-command=delete]').disabled=true;sync();}
  button.onclick=()=>{
    if(arranging()){mw.workspace.arrange(false);sync();close();return;}
    if(panel.hidden)open();else close();
  };
  layout.onchange=()=>{
    const item=read().find(x=>x.name===layout.value);
    if(item){mw.workspace.restore(structuredClone(item.layout));layout.value=item.name;}
    $('[data-command=delete]').disabled=!item;sync();
  };

  if(!mw.NATIVE) $('#ws-seamless').onchange=e=>{
    mw.workspace.set({seamlessFocus:e.target.checked});
    changed();
  };
  width.oninput=()=>{mw.workspace.set({width:Number(width.value)});changed();};
  for(const cb of panel.querySelectorAll('[data-part]')) cb.onchange=()=>{
    mw.workspace.set({hidden:{...mw.workspace.state().hidden,[cb.dataset.part]:!cb.checked}});changed();
  };
  panel.onclick=e=>{
    const el=e.target.closest('button');if(!el)return;
    if(el.dataset.wsMode){mw.chooseAppearance(el.dataset.wsMode);changed();return;}
    if(el.dataset.window){
      const kind=el.dataset.window;
      if(mw.workspacePanels.snapshot()[kind]?.open)mw.workspacePanels.dock(kind);
      else mw.workspacePanels.detach(kind);
      sync();return;
    }
    if(el.dataset.side){mw.workspace.set({side:el.dataset.side});changed();return;}
    switch(el.dataset.command){
      case 'earlier':reorder(-1);break;
      case 'later':reorder(1);break;
      case 'close':close();break;
      case 'save':nameForm.hidden=false;name.value=layout.value;name.focus();name.select();break;
      case 'cancel':nameForm.hidden=true;$('[data-command=save]').focus();break;
      case 'delete':{
        const selected=layout.value;
        if(selected && confirm('Delete the saved layout “'+selected+'”?') && write(read().filter(x=>x.name!==selected)))named();
        break;
      }
      case 'reset':mw.workspace.reset();changed();break;
      case 'arrange':mw.workspace.arrange(!arranging());sync();close();break;
    }
  };
  nameForm.onsubmit=e=>{
    e.preventDefault();const title=name.value.trim();if(!title){name.focus();return;}
    const items=read(),item=items.find(x=>x.name===title);
    if(item && !confirm('Replace the saved layout “'+title+'”?'))return;
    const current=snapshot();
    if(item)item.layout=current;else items.push({name:title,layout:current});
    if(write(items)){named(title);nameForm.hidden=true;layout.focus();}
  };
  document.addEventListener('pointerdown',e=>{if(!panel.hidden && !panel.contains(e.target) && !button.contains(e.target))close(false);},true);
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
    if(e.key!=='Tab')return;
    const focusable=[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled),select,summary')].filter(el=>el.offsetWidth);
    if(e.shiftKey && document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1)?.focus();}
    else if(!e.shiftKey && document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0]?.focus();}
  });
  window.addEventListener('resize',()=>{if(!panel.hidden)position();});
  window.addEventListener('workspacechange',sync);
  window.addEventListener('mw-panels-changed',sync);
  window.addEventListener('storage',e=>{if(e.key===storageKey && !panel.hidden){named(layout.value);sync();}});
  function syncFloat(){
    panel.querySelectorAll('[data-float]').forEach(el=>{const id=el.dataset.float;el.checked=id==='vision'?!!mw.vision?.isOpen:!!mw.floatingTools?.get(id);});
  }
  panel.querySelectorAll('[data-float]').forEach(el=>el.onchange=()=>{
    const id=el.dataset.float;
    if(id==='vision')mw.vision?.toggle(el.checked);else mw.floatingTools?.set(id,el.checked);
    syncFloat();
  });
  window.addEventListener('mw-vision',syncFloat);window.addEventListener('floatingvisibility',syncFloat);
  /* glass: opacity from clear (0) to solid (100), and an outline switch. Unset = the built-in look. */
  const GLASS_KEY='moviewriter.glassOpacity',EDGE_KEY='moviewriter.glassOutline',glass=$('#ws-glass'),glassOut=panel.querySelector('output[for=ws-glass]'),edge=$('#ws-glass-edge');
  const store=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v);}catch{}};
  const load=k=>{try{return localStorage.getItem(k);}catch{return null;}};
  function applyGlass(){
    const raw=load(GLASS_KEY),v=raw===null||raw===''?raw:String(Math.max(55,Math.min(100,+raw||55))),b=document.body.style;
    if(v===null||v===''){b.removeProperty('--chrome-alpha');b.removeProperty('--panel');
      glass.value=Math.round(parseFloat(getComputedStyle(document.body).getPropertyValue('--chrome-alpha'))*100)||78;glassOut.textContent='Default';}
    else{b.setProperty('--chrome-alpha',String(v/100));b.setProperty('--panel','color-mix(in srgb, var(--panel-solid) '+(+v)+'%, transparent)');glass.value=v;glassOut.textContent=v+'%';}
    const off=load(EDGE_KEY)!=='on';document.body.classList.toggle('no-glass-edge',off);edge.checked=!off;
  }
  glass.oninput=()=>{store(GLASS_KEY,glass.value);applyGlass();};
  $('.ws-glass-reset').onclick=()=>{store(GLASS_KEY,null);applyGlass();};
  edge.onchange=()=>{store(EDGE_KEY,edge.checked?'on':null);applyGlass();};
  applyGlass();mw.on&&mw.on('opts',applyGlass);
  // Preserve the old layout before adopting the new default toolbar once.
  function adoptCinemaToolbar(){
    if(mw.NATIVE)return;
    const flag='moviewriter.cinema-toolbar.v1';
    try{
      if(localStorage.getItem(flag))return;
      const current=snapshot();
      if(current.toolbarCustom){
        const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
        if(!Array.isArray(saved))return;
        const base='Previous toolbar';
        let title=base;
        for(let n=2;saved.some(item=>item?.name===title);n++)title=base+' '+n;
        saved.push({name:title,layout:current});
        if(!write(saved))return;
        mw.workspace.set({toolbarCustom:false,toolbarItems:[],toolbarOrder:[],
          hiddenControls:current.hiddenControls.filter(id=>!id.startsWith('tool:'))});
        named();
      }
      localStorage.setItem(flag,'1');
    }catch{ /* Keep the original layout if browser storage is unavailable. */ }
  }
  adoptCinemaToolbar();
  mw.workspaceSettings={open};
  mw.addCommand('Workspace settings',open,'','View');
  sync();
})();
