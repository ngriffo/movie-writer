(() => {
  const m=window.MW;
  if(!m.NATIVE && !window.RTCPeerConnection) return;
  const send=m.NATIVE ? (op,body={})=>window.webkit.messageHandlers.mw.postMessage({type:'coWrite',op,...body}) : browserTransport();
  const snapshot=()=>JSON.stringify({name:m.state.name,title:m.state.title,blocks:m.serialize(),extra:m.state.extra});
  let id=null, base='', accepted='', sending='', pending=false, applying=false, ticker;
  const badge=document.createElement('button');
  badge.type='button';badge.className='btn';badge.hidden=true;
  badge.textContent='Co-writing';badge.title='Leave shared writing session';
  badge.onclick=()=>m.runCommand('Leave shared writing session');
  document.querySelector('#saved')?.after(badge);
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
  if(m.NATIVE)m.addCommand('Host a nearby writer…',()=>start('nearbyHost'),'','Collaboration');
  if(m.NATIVE)m.addCommand('Join a nearby writer…',()=>start('nearbyJoin'),'','Collaboration');
  m.addCommand('Start shared writing session…',()=>start('host'),'','Collaboration');
  m.addCommand('Join shared writing session…',()=>start('join'),'','Collaboration');
  m.addCommand('Leave shared writing session',()=>{if(id&&!sending)transmit();m.saveNow();stop();m.toast('Session closed. Local draft saved.')},'','Collaboration');
  function browserTransport(){
    // Manual SDP exchange, without discovery, signaling, STUN or TURN servers.
    let session;
    const limit = 4 * 1024 * 1024;
    function close(){
      const s=session;session=null;
      if(!s) return;
      clearTimeout(s.timer);s.dialog.remove();s.pc.close();
    }
    function fail(s,message){
      if(session!==s)return;
      close();receive('error','','',message);
    }
    function transmit(s,data){
      const raw=JSON.stringify(data);
      if(raw.length>limit || s.channel.bufferedAmount>limit*4)throw Error('This draft is too large for this session. Your local copy is saved.');
      for(let i=0;i<raw.length;i+=8000)s.channel.send('+'+raw.slice(i,i+8000));
      s.channel.send('.');
    }
    function apply(s,proposal,local){
      if(typeof proposal.document!=='string'||typeof proposal.base!=='string')throw Error('Invalid revision');
      valid(proposal.document);
      const ok=proposal.base===s.rev;
      if(ok){s.rev=crypto.randomUUID();s.doc=proposal.document;}
      transmit(s,{kind:local?'remote':ok?'ack':'conflict',revision:s.rev,document:s.doc});
      if(local || ok)receive(local?(ok?'ack':'conflict'):'remote',s.rev,s.doc);
    }
    function bind(s,c){
      s.channel=c;
      let buffer='';
      c.onclose=()=>fail(s,'The other writer disconnected. Your draft remains in your Library.');
      c.onerror=()=>fail(s,'The connection failed.');
      c.onopen=()=>{
        if(session!==s)return;
        try{
          clearTimeout(s.timer);s.dialog.remove();
          if(s.host){transmit(s,{kind:'join',revision:s.rev,document:s.doc});receive('host',s.rev,s.doc);}
        }catch(e){fail(s,e.message);}
      };
      c.onmessage=({data})=>{
        if(session!==s)return;
        try{
          if(typeof data!=='string')throw Error('Unexpected message');
          if(data.startsWith('+') && buffer.length+data.length<=limit+1){buffer+=data.slice(1);return;}
          if(data!=='.')throw Error('Invalid message size');
          const msg=JSON.parse(buffer);buffer='';
          if(s.host){if(msg.kind!=='write')throw Error('Unexpected edit');apply(s,msg,false);}
          else{
            if(!['join','remote','ack','conflict'].includes(msg.kind)||typeof msg.revision!=='string')throw Error('Invalid revision');
            valid(msg.document);receive(msg.kind,msg.revision,msg.document);
          }
        }catch(e){fail(s,e.message);}
      };
    }
    async function describe(s){
      await s.pc.setLocalDescription();
      if(s.pc.iceGatheringState!=='complete')await new Promise(resolve=>{
        const onChange=()=>{if(s.pc.iceGatheringState==='complete'){clearTimeout(timeout);resolve();}};
        const timeout=setTimeout(resolve,4500);
        s.pc.addEventListener('icegatheringstatechange',onChange);
      });
      return JSON.stringify(s.pc.localDescription.toJSON());
    }
    async function pair(host,doc){
      const pc=new RTCPeerConnection({iceServers:[]});
      const dialog=document.createElement('dialog');
      const s=session={pc,dialog,host,doc,rev:crypto.randomUUID()};
      dialog.style.cssText='margin:auto;padding:24px;width:min(460px,92vw);max-height:90vh;overflow:auto;background:var(--panel-solid);color:var(--text);border:1px solid var(--hair2);border-radius:14px;font:14px var(--sans)';
      dialog.innerHTML='<h2></h2><p></p><label></label><textarea rows="3"></textarea><button class="btn" data-next></button><button class="btn" data-cancel>Cancel</button><p role="status"></p>';
      const [intro,status]=dialog.querySelectorAll('p');
      dialog.querySelector('h2').textContent=host?'Invite a writer':'Join a writer';
      intro.textContent='Pair two browsers on the same network. Exchange these codes privately with your writing partner. Once paired, both writers receive a copy of the host’s current project, including its draft history, notes and embedded images.';
      const input=dialog.querySelector('textarea'),label=dialog.querySelector('label'),next=dialog.querySelector('[data-next]');
      input.id='mw-pair-code';label.htmlFor=input.id;input.style.cssText='display:block;width:100%;margin:8px 0;font:12px monospace;';
      dialog.querySelector('[data-cancel]').onclick=()=>{close();receive('cancel');};
      dialog.oncancel=()=>{close();receive('cancel');};
      pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')fail(s,'The browsers could not connect directly. Try the same local network.');};
      document.body.append(dialog);dialog.showModal();
      s.timer=setTimeout(()=>fail(s,'Pairing timed out. Start a new invitation.'),180000);
      let stage;
      if(host){
        bind(s,pc.createDataChannel('movie-writer'));
        next.disabled=true;stage='invite';label.textContent='Invitation';next.textContent='Enter partner’s answer';
        input.readOnly=true;input.value=await describe(s);next.disabled=false;input.select();
      }else{
        pc.ondatachannel=e=>bind(s,e.channel);
        stage='offer';label.textContent='Paste invitation';next.textContent='Create answer';
      }
      next.onclick=async()=>{
        try{
          if(stage==='invite'){stage='accept';input.value='';input.readOnly=false;label.textContent='Paste partner’s answer';next.textContent='Connect';input.focus();return;}
          const desc=JSON.parse(input.value.trim());
          if(desc.type!==(host?'answer':'offer') || typeof desc.sdp!=='string' || desc.sdp.length>64000)throw Error('Invalid pairing code');
          next.disabled=true;await pc.setRemoteDescription(desc);
          if(!host){input.value=await describe(s);input.readOnly=true;input.select();label.textContent='Send this answer to the host';}
          next.hidden=true;status.textContent='Waiting for connection…';
        }catch(e){next.disabled=false;status.textContent=e.message;}
      };
    }
    return (op,body={})=>{
      if(op==='stop'){close();return;}
      if(op==='write'){
        const s=session;if(!s)return;
        try{if(s.host)apply(s,body,true);else transmit(s,{kind:'write',...body});}catch(e){fail(s,e.message);}
      }else{pair(op==='host',body.document).catch(e=>{close();receive('error','','',e.message);});}
    };
  }
  m.coWrite={receive};
})();
