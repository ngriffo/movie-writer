/* A take owns the body of a scene. The heading, scene number and board identity
   stay in the script. Alternate bodies live in that document's private library data. */
(() => {
  'use strict';
  const m=window.MW, ephemeral=new WeakMap(), original='original';
  const copy=value=>structuredClone(value);
  function token(){return crypto.randomUUID()}
  function headingFor(ref){
    if(typeof ref==='string'){
      for(const b of m.ed.children){
        if(m.isSceneHeading(b) && (ephemeral.get(b)===ref || m.getMeta(b).takeScene===ref))return b;
      }
      return null;
    }
    let b=ref || m.curBlock() || m.ed.querySelector('.b.active');
    if(!b || b.parentNode!==m.ed)return null;
    while(b&&!m.isSceneHeading(b)) b=b.previousElementSibling;
    return b;
  }
  function identity(h){
    const saved=m.getMeta(h).takeScene;
    if(saved && headingFor(saved)===h)return saved;
    if(!ephemeral.has(h))ephemeral.set(h,token());
    return ephemeral.get(h);
  }
  function body(h){
    const nodes=[];
    for(let b=h.nextElementSibling;b&&!m.isSceneHeading(b);b=b.nextElementSibling)nodes.push(b);
    return nodes;
  }
  function capture(nodes){
    return nodes.map(b=>{
      const o={t:b.dataset.t,x:m.UPPER.has(b.dataset.t)?m.textOf(b).toUpperCase():m.textOf(b)};
      if(b.dataset.m)o.m=m.getMeta(b);
      if(b.querySelector('b,i,u,s,strong,em,strike,del')){
        const runs=m.runsOf(b);if(runs.length)o.r=runs;
      }
      return o;
    });
  }
  function state(ref){
    const h=headingFor(ref);
    if(!h)return null;
    const sceneId=identity(h),meta=m.getMeta(h);
    const saved=m.state.extra?.sceneTakes?.[sceneId];
    const takes=saved?.takes || [{id:original,name:'Original',updated:0,blocks:[]}];
    const active=takes.find(t=>t.id===meta.takeActive) || takes.find(t=>t.id===original);
    if(!active)return null;
    return {h,sceneId,takes,active};
  }
  function list(ref){
    const s=state(ref);if(!s)return null;
    return {sceneId:s.sceneId,heading:m.textOf(s.h),activeId:s.active.id,takes:s.takes.map(t=>({
      id:t.id,name:t.name,updated:t.updated,blocks:t===s.active?capture(body(s.h)):copy(t.blocks)
    }))};
  }
  function mark(s,id){
    s.h.dataset.m=JSON.stringify({...m.getMeta(s.h),takeScene:s.sceneId,takeActive:id});
  }
  function finish(s){
    m.refreshNow();m.commit();m.scheduleSave();m.saveNow();m.emit('takes',{sceneId:s.sceneId});
  }
  function create(name,ref){
    const s=state(ref);if(!s)return null;
    name=String(name || '').trim();
    if(!name || s.takes.some(t=>t.name.toLocaleLowerCase()===name.toLocaleLowerCase())){
      m.toast('Choose a unique take name');return null;
    }
    const id=token(),now=Date.now(),blocks=capture(body(s.h));
    mark(s,s.active.id);m.commit();
    s.active.blocks=blocks;s.active.updated=now;
    s.takes.push({id,name,blocks:copy(blocks),updated:now});
    (m.state.extra.sceneTakes ||= {})[s.sceneId]={takes:s.takes};
    mark(s,id);finish(s);return id;
  }
  function switchTo(id,ref){
    const s=state(ref);if(!s)return false;
    const target=s.takes.find(t=>t.id===id);if(!target)return false;
    if(target===s.active)return true;
    // Build the complete replacement before disturbing the active paragraphs.
    const nodes=body(s.h),fragment=document.createDocumentFragment();
    const next=nodes.at(-1)?.nextSibling || (nodes.length ? null:s.h.nextSibling);
    for(const o of target.blocks)fragment.append(m.mk(o.t,o.x,o.m,o.r));
    const cursor=m.caret(),i=cursor ? nodes.indexOf(cursor.b) : -1;
    m.commit();s.active.blocks=capture(nodes);s.active.updated=Date.now();
    nodes.forEach(b=>b.remove());m.ed.insertBefore(fragment,next);
    mark(s,id);
    const dest= i>=0 ? body(s.h)[Math.min(i,target.blocks.length-1)] || s.h : s.h;
    m.setCaret(dest,Math.min(cursor?.off || 0,m.textOf(dest).length));
    finish(s);return true;
  }
  function restoreLine(takeId,index,ref){
    const s=state(ref),take=s?.takes.find(t=>t.id===takeId);
    if(!take || take===s.active || !Number.isInteger(index) || index<0 || index>=take.blocks.length)return false;
    const line=copy(take.blocks[index]);
    if(line.m){
      // A copied paragraph is new; references to the issued source remain on the original.
      delete line.m.lockId;
      for(const note of line.m.notes || []) note.id=token();
    }
    const range=body(s.h),c=m.curBlock();
    const anchor=(c===s.h || range.includes(c)) ? c : range.at(-1) || s.h;
    const node=m.mk(line.t,line.x,line.m,line.r);
    m.commit();anchor.after(node);m.setCaret(node,m.textOf(node).length);finish(s);return true;
  }
  m.sceneTakes={headingFor,list,create,switchTo,restoreLine};
})();
