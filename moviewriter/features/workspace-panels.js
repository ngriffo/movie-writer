(() => {
  const m=window.MW;
  if(!m.NATIVE) return;
  const detached=new Set(), ids=new WeakMap();
  let sequence=0, scheduled=false, last='', heartbeat;
  let frames={scenes:{open:false},tools:{open:false}};
  const post=body=>window.webkit.messageHandlers.mw.postMessage(body);
  function key(block){if(!ids.has(block))ids.set(block,String(++sequence));return ids.get(block)}
  function push(){
    scheduled=false;
    if(!detached.size)return;
    const state={type:'workspacePanelState',doc:m.state.id,name:m.state.name};
    if(detached.has('scenes')){
      const items=[...document.querySelectorAll('#scenesPanel .scene-item')].filter(el=>el._block);
      state.rows=items.map(el=>({key:key(el._block),number:el.querySelector('.n')?.textContent||'',name:el.querySelector('.h')?.textContent||'',full:el.title}));
      const current=items.find(el=>el.classList.contains('cur'));
      state.current=current?key(current._block):'';
    }
    if(detached.has('tools')){
      state.progress=document.querySelector('.room-goal-n')?.textContent || '';
      state.reading=!!m.insights.reading;
    }
    const json=JSON.stringify(state);
    if(json!==last){last=json;post(state)}
  }
  function schedule(){if(detached.size&&!scheduled){scheduled=true;requestAnimationFrame(push)}}
  m.on('refresh',schedule);m.on('load',schedule);
  document.addEventListener('selectionchange',schedule);
  m.workspacePanels={
    snapshot(){return JSON.parse(JSON.stringify(frames))},
    restore(snapshot){if(snapshot && typeof snapshot==='object')post({type:'restoreWorkspacePanels',snapshot})},
    dockAll(){this.restore({scenes:{open:false},tools:{open:false}})},
    updateFrames(snapshot){frames=snapshot},
    detach(kind){if(kind==='scenes'||kind==='tools')post({type:'openWorkspacePanel',kind})},
    setDetached(kind,on){
      if(on)detached.add(kind);else detached.delete(kind);
      frames[kind]={...frames[kind],open:on};
      document.body.classList.toggle('mw-'+kind+'-detached',on);
      window.dispatchEvent(new CustomEvent('mw-panels-changed',{detail:{kind,on}}));
      clearInterval(heartbeat);
      if(detached.has('tools'))heartbeat=setInterval(schedule,1250);
      last='';push();
    },
    jump(doc,id){
      if(doc!==m.state.id)return;
      const el=[...document.querySelectorAll('#scenesPanel .scene-item')].find(item=>item._block && ids.get(item._block)===id);
      if(el){m.jumpTo(el._block);schedule()}
    },
    tool(doc,id){
      if(doc!==m.state.id)return;
      const actions={goal:()=>m.runCommand('Writing goals'),note:()=>m.room.noteForCurrent(),proof:()=>m.pagination.openView(),read:()=>m.insights.read()};
      actions[id]?.();schedule();
    }
  };
})();
