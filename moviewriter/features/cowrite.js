(() => {
  const m=window.MW;
  if(!m.NATIVE) return; // on the web this is features/write-together.js
  const send=(op,body={})=>window.webkit.messageHandlers.mw.postMessage({type:'coWrite',op,...body});
  const snapshot=()=>JSON.stringify({name:m.state.name,title:m.state.title,blocks:m.serialize(),extra:m.state.extra});
  let id=null, base='', accepted='', sending='', pending=false, applying=false, ticker;
  const badge=document.createElement('button');
  badge.type='button';badge.id='co-writing';badge.hidden=true;
  badge.textContent='Co-writing';badge.title='Leave shared writing session';
  badge.onclick=()=>m.runCommand('Leave shared writing session');
  document.querySelector('.top .tools').before(badge);
  function stop(){
    badge.hidden=true;clearInterval(ticker);id=null;pending=false;sending='';send('stop');
  }
  function transmit(){
    if(!id || sending || id!==m.state.id) return;
    const document=snapshot();
    if(document!==accepted){sending=document;send('write',{base,document});}
  }
  function valid(raw){
    const d=JSON.parse(raw);
    if(typeof d.name!=='string'||!d.title||!Array.isArray(d.blocks)||!d.blocks.every(b=>typeof b.x==='string'&&typeof b.t==='string')) throw Error('Invalid session document');
    return d;
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function changedSpan(base,value){
    let start=0,end=base.length,tail=value.length;
    while(start<end && start<tail && same(base[start],value[start]))start++;
    while(end>start && tail>start && same(base[end-1],value[tail-1])){end--;tail--}
    return {start,end,items:value.slice(start,tail)};
  }
  function merge(base,mine,theirs){
    const result={};
    for(const key of ['blocks','title','extra','name']){
      if(same(mine[key],theirs[key])||same(base[key],theirs[key]))result[key]=mine[key];
      else if(same(base[key],mine[key]))result[key]=theirs[key];
      else if(key==='blocks'){
        const edits=[changedSpan(base.blocks,mine.blocks),changedSpan(base.blocks,theirs.blocks)].sort((a,b)=>a.start-b.start);
        if(edits[0].end>edits[1].start || edits[0].start===edits[1].start)return null;
        result.blocks=base.blocks.slice();
        for(const edit of edits.reverse())result.blocks.splice(edit.start,edit.end-edit.start,...edit.items);
      }else return null;
    }
    return result;
  }
  function separate(raw){
    const d=valid(raw);
    m.saveNow();stop();
    m.addToLibrary([{...d,name:d.name+' — partner copy'}]);
    m.toast('Concurrent edits. Your draft is saved here. The partner copy is in Library. Rejoin after comparing.',8000);
  }
  function receive(kind,revision,raw,message){
    try {
      if(kind==='cancel'){pending=false;return}
      if(kind==='error'){stop();m.toast('Co-writing stopped: '+message,6000);return}
      if(kind==='host'||kind==='join'){
        if(!pending){stop();return}
        pending=false;applying=true;
        if(kind==='join'){const d=valid(raw);const [newID]=m.addToLibrary([d]);m.openScript(newID)}
        applying=false;id=m.state.id;base=revision;accepted=kind==='host'?raw:snapshot();
        badge.textContent='Co-writing';badge.hidden=false;ticker=setInterval(transmit,900);m.toast('Shared writing session connected');return;
      }
      if(!id)return;
      if(kind==='ack'){base=revision;accepted=sending;sending='';return}
      if(kind==='remote' && sending)return; // pending write will acknowledge or reject against this revision
      const current=snapshot(), incoming=valid(raw);
      let d=incoming;
      if(kind==='conflict'||current!==accepted){
        d=merge(valid(accepted),valid(current),incoming);
        if(!d){separate(raw);return}
      }
      sending='';
      const cursor=m.caret(),idx=cursor?m.blocks().indexOf(cursor.b):0,offset=cursor?.off||0;
      applying=true;m.state.name=d.name;m.state.title=d.title;m.state.extra=d.extra||{};
      // Reload through the ordinary library path so cover, board, and editor refresh together.
      const lib=m.lib();m.saveNow();Object.assign(lib[id],d);m.state.id=null;m.openScript(id);
      const block=m.ed.children[Math.min(idx,m.ed.children.length-1)];
      if(block)m.setCaret(block,Math.min(offset,block.textContent.length));
      applying=false;base=revision;accepted=d===incoming?snapshot():raw;m.saveNow();transmit();
    }catch(err){applying=false;stop();m.toast(err.message,6000)}
  }
  function start(op){
    if(id||pending){m.toast('Leave the current shared session first');return}
    pending=true;
    if(op==='nearbyHost'){badge.textContent='Waiting for writer…';badge.hidden=false}
    send(op,{document:(op==='host'||op==='nearbyHost')?snapshot():''});
  }
  m.on('load',()=>{if(!applying&&(id||pending))stop()});
  m.addCommand('Host a nearby writer…',()=>start('nearbyHost'),'','Collaboration');
  m.addCommand('Join a nearby writer…',()=>start('nearbyJoin'),'','Collaboration');
  m.addCommand('Start shared writing session…',()=>start('host'),'','Collaboration');
  m.addCommand('Join shared writing session…',()=>start('join'),'','Collaboration');
  m.addCommand('Leave shared writing session',()=>{if(id&&!sending)transmit();m.saveNow();stop();m.toast('Session closed. Local draft saved.')},'','Collaboration');
  m.coWrite={receive};
})();
