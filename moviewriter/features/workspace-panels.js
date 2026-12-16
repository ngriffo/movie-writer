(() => {
  const m=window.MW;
  if(!m.NATIVE){
    const titles={scenes:'Scene navigator',tools:'Writing tools',dock:'Element bar'};
    const windows=new Map();
    const dockStyle=document.createElement('style');
    dockStyle.textContent='body.mw-dock-detached #dock{display:none!important}';
    document.head.append(dockStyle);
    function notify(kind,on){
      document.body.classList.toggle('mw-'+kind+'-detached',on);
      window.dispatchEvent(new CustomEvent('mw-panels-changed',{detail:{kind,on}}));
    }
    function close(kind){
      const panel=windows.get(kind);
      if(!panel)return;
      windows.delete(kind);clearInterval(panel.timer);
      if(!panel.win.closed)panel.win.close();
      notify(kind,false);
    }
    function detach(kind,frame={}){
      if(!Object.hasOwn(titles,kind))return;
      if(windows.has(kind)){windows.get(kind).win.focus();return;}
      const width=Math.round(frame.width)||340,height=Math.round(frame.height)||(kind==='scenes'?540:300);
      let features='popup,width='+width+',height='+height;
      if(Number.isFinite(frame.x)&&Number.isFinite(frame.y))features+=',left='+Math.round(frame.x)+',top='+Math.round(frame.y);
      const win=window.open('','_blank',features);
      if(!win){m.toast('Allow pop-up windows to detach a panel.');return;}
      const doc=win.document;
      doc.title=titles[kind]+' · Movie Writer';
      const style=doc.createElement('style');
      style.textContent=':root{color-scheme:light dark;font:14px system-ui}body{margin:16px}header{display:flex;align-items:center;justify-content:space-between;gap:10px}h1{font:600 17px system-ui}p{opacity:.7}input,button{font:inherit;color:inherit;padding:7px;border:1px solid GrayText;border-radius:5px;background:Canvas}input{width:100%;box-sizing:border-box}main{display:grid;gap:5px;margin-top:12px}main button{text-align:left}button[aria-current=true]{background:Highlight;color:HighlightText}';
      doc.head.append(style);
      const header=doc.createElement('header'),title=doc.createElement('h1'),dock=doc.createElement('button');
      title.textContent=titles[kind];dock.textContent='Dock';dock.onclick=()=>close(kind);
      header.append(title,dock);
      const subtitle=doc.createElement('p'),list=doc.createElement('main'),search=doc.createElement('input');
      doc.body.append(header,subtitle);
      if(kind==='scenes'){search.type='search';search.placeholder='Find a scene';search.setAttribute('aria-label','Find a scene');doc.body.append(search);}
      doc.body.append(list);
      let last='';
      function render(){
        if(win.closed){close(kind);return;}
        subtitle.textContent=m.state.name;
        let items=[];
        if(kind==='scenes'){
          const rows=[...document.querySelectorAll('#scenesPanel .scene-item')];
          items=rows.map(el=>({label:el.querySelector('.n').textContent+'  '+el.querySelector('.h').textContent,full:el.title,active:el.classList.contains('cur'),run:()=>m.jumpTo(el._block)})).filter(x=>(x.label+' '+x.full).toLowerCase().includes(search.value.toLowerCase()));
        }else if(kind==='dock'){
          items=[...document.querySelectorAll('#chips .chip')].map(el=>({label:el.title.split('  ')[0],active:el.classList.contains('on'),run:()=>el.click()}));
        }else{
          items=[['Daily progress · '+(document.querySelector('.room-goal-n')?.textContent || 'Writing goals'),()=>m.runCommand('Writing goals')],['Margin note',()=>m.room.noteForCurrent()],['Page proof',()=>m.pagination.openView()],['Table read',()=>m.insights.read()]].map(([label,run])=>({label,run}));
        }
        const signature=JSON.stringify([m.state.id,items.map(x=>[x.label,x.full,x.active])]);
        if(signature!==last){
          last=signature;list.replaceChildren(...items.map((item,i)=>{
            const btn=doc.createElement('button');btn.textContent=item.label;
            if(item.full)btn.title=item.full;
            btn.setAttribute('aria-current',String(!!item.active));
            btn.onclick=()=>{window.focus();panel.items[i]?.run();};return btn;
          }));
        }
        panel.items=items;
      }
      const panel={win,items:[],timer:window.setInterval(render,350)};
      windows.set(kind,panel);notify(kind,true);search.oninput=render;render();
      win.addEventListener('pagehide',()=>{if(windows.get(kind)===panel)close(kind);},{once:true});
    }
    window.addEventListener('pagehide',()=>{for(const kind of windows.keys())close(kind);});
    m.workspacePanels={detach,dock:close,dockAll(){for(const kind of windows.keys())close(kind);},
      snapshot(){return Object.fromEntries(Object.keys(titles).map(kind=>{const win=windows.get(kind)?.win;return [kind,win&&!win.closed?{open:true,frame:{x:win.screenX,y:win.screenY,width:win.innerWidth,height:win.innerHeight}}:{open:false}];}));},
      restore(snapshot){for(const [kind,value] of Object.entries(snapshot||{})){if(value?.open)detach(kind,value.frame);else close(kind);}}
    };
    return;
  }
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
