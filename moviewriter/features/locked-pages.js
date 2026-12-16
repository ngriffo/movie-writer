/* Issued pages own a range of paragraphs. Their identities survive saving and editing. */
(() => {
'use strict';
const m=window.MW;
function suffix(value){
  let out='';
  while(value){ value--; out=String.fromCharCode(65+value%26)+out; value=Math.floor(value/26); }
  return out;
}
function layoutStyle(block){
  const meta=m.getMeta(block);
  return JSON.stringify([meta.pageBreak,meta.align,meta.fontOverride,meta.sn,meta.picture?.width,meta.picture?.height]);
}
function movedOffset(before,after,offset){
  if(!offset || before===after) return offset;
  let head=0, tail=0;
  while(head<before.length && head<after.length && before[head]===after[head]) head++;
  while(tail<before.length-head && tail<after.length-head && before[before.length-1-tail]===after[after.length-1-tail]) tail++;
  if(offset<=head) return offset;
  if(offset>=before.length-tail) return after.length-(before.length-offset);
  return Math.min(offset,after.length-tail);
}
function lock(){
  if(m.state.extra?.pageLocks){m.toast('Pages are already locked');return;}
  const blocks=m.blocks(), seen=new Set();
  const initial=m.pagination.layout(blocks,{contd:m.pagination.contd});
  for(const b of blocks){
    const meta=m.getMeta(b);
    if(!meta.lockId || seen.has(meta.lockId)) meta.lockId=crypto.randomUUID();
    seen.add(meta.lockId);b.dataset.m=JSON.stringify(meta);
  }
  const ids=new Map(blocks.map(b=>[b,m.getMeta(b).lockId]));
  const records=blocks.map(b=>({id:ids.get(b),text:m.textOf(b),kind:b.dataset.t,style:layoutStyle(b)}));
  const pages=initial.pages.map(page=>{
    const rows=page.rows.map(row=>{
      const {b,picture,pictureX,pictureDisplay,...rest}=row;
      return {...rest,id:ids.get(b),pictureSize:picture ? [picture.width,picture.height] : null};
    });
    const first=page.first?.b || page.rows.find(row=>row.b)?.b;
    const id=ids.get(first), firstRow=rows.find(row=>row.id===id && row.o!=null);
    return {id,offset:firstRow?.o || 0,rows};
  });
  m.state.extra.pageLocks={records,pages};
  m.refreshNow();m.saveNow();m.toast('Production pages locked');
}
function unlock(){
  if(!m.state.extra?.pageLocks){m.toast('Pages are already unlocked');return;}
  if(!confirm('Unlock production pages and repaginate the draft?')) return;
  delete m.state.extra.pageLocks;
  m.refreshNow();m.saveNow();m.toast('Pages unlocked');
}
function resolve(blocks,locked){
  const original=new Map(locked.records.map((r,i)=>[r.id,{...r,i}]));
  const ids=blocks.map(b=>m.getMeta(b).lockId);
  const positions=new Map();
  ids.forEach((id,i)=>{if(id && !positions.has(id)) positions.set(id,i);});
  // When the original anchor was deleted, the next surviving issued paragraph
  // takes its place. Empty intervals remain issued page numbers.
  let previous=[0,0];
  const cuts=locked.pages.map((page,i)=>{
    if(!i) return previous;
    let index=positions.get(page.id), off=0;
    const rec=original.get(page.id);
    if(index==null){
      for(let j=rec?.i ?? locked.records.length;j<locked.records.length;j++){
        index=positions.get(locked.records[j].id); if(index!=null) break;
      }
    } else off=movedOffset(rec.text,m.textOf(blocks[index]),page.offset);
    const next=[index??blocks.length,off];
    if(next[0]>previous[0] || (next[0]===previous[0] && next[1]>=previous[1])) previous=next;
    return previous;
  });
  cuts.push([blocks.length,0]);
  return {cuts,original,positions,ids};
}
function anchors(){
  const locked=m.state.extra?.pageLocks;
  if(!locked?.pages?.length) return [];
  const {cuts}=resolve(m.blocks(),locked);
  return locked.pages.map((page,i)=>({index:cuts[i][0],offset:cuts[i][1],
    label:page.label || String(i+1),deleted:!!page.deleted || (cuts[i][0]===cuts[i+1][0] && cuts[i][1]===cuts[i+1][1])}));
}
function layout(blocks,opts,flow){
  const locked=m.state.extra?.pageLocks;
  if(!locked?.pages?.length) return null;
  const {cuts,original,positions,ids}=resolve(blocks,locked);
  const pages=[],pageOf=new Map(),reserved=new Set(locked.pages.map((p,i)=>p.label || String(i+1)));
  for(let i=0;i<locked.pages.length;i++){
    const base=locked.pages[i], [start,lo]=cuts[i], [end,hi]=cuts[i+1];
    const group=[], sources=new Map();
    let same=true;
    for(let j=start;j<blocks.length && (j<end || (j===end && hi>0));j++){
      const b=blocks[j], text=m.textOf(b), from=j===start?lo:0,to=j===end?hi:text.length;
      if(from===to && text.length) continue;
      const record=original.get(ids[j]);
      if(!record || record.text!==text || record.kind!==b.dataset.t || record.style!==layoutStyle(b) || positions.get(ids[j])!==j) same=false;
      let part=b;
      if(from || to<text.length){part=b.cloneNode(false);part.textContent=text.slice(from,to);}
      group.push(part);sources.set(part,{b,from});
    }
    // Match the full issued interval, including blank action paragraphs which
    // legitimately have no printed row and would otherwise trigger reflow.
    const originalStart=i ? original.get(base.id)?.i : 0;
    const following=locked.pages[i+1];
    const originalEnd=following ? original.get(following.id)?.i : locked.records.length;
    const issued=locked.records.slice(originalStart,originalEnd+(following?.offset>0 ? 1 : 0));
    const actual=group.map(part=>m.getMeta(sources.get(part).b).lockId);
    same=same && issued.length===actual.length && issued.every((record,n)=>record.id===actual[n]);
    let result;
    if(same && group.length && base.rows){
      const rows=base.rows.map(({id,pictureSize,...row})=>{
        const b=blocks[positions.get(id)];
        return {...row,b,...(pictureSize?{picture:{...m.getMeta(b).picture,width:pictureSize[0],height:pictureSize[1]}}:{})};
      });
      result=[{rows,first:{b:blocks[start],frac:lo/Math.max(1,m.textOf(blocks[start]).length)}}];
    } else if(group.length){
      const firstPart=group[0], lastPart=group[group.length-1];
      const firstSource=sources.get(firstPart), lastSource=sources.get(lastPart);
      const continued=base.rows?.find(row=>row.t==='character' && !row.id);
      if(firstSource.from && firstPart.dataset.t==='dialogue' && continued){
        const cue=document.createElement('div');cue.dataset.t='character';cue.textContent=continued.text;
        group.unshift(cue);sources.set(cue,{b:firstSource.b,from:firstSource.from});
      }
      result=flow(group,opts).pages;
      if(lastPart.dataset.t==='dialogue' && end<blocks.length && blocks[end]===lastSource.b && hi>0 && hi<m.textOf(blocks[end]).length){
        const last=result[result.length-1], y=(last.rows.at(-1)?.y ?? -1)+1;
        if(y<m.pagination.LINES) last.rows.push({t:'more',text:'(MORE)',y});
      }
      for(const p of result){
        for(const row of p.rows){const src=sources.get(row.b);if(src){row.b=src.b;if(row.o!=null)row.o+=src.from;}}
        if(p.first){const src=sources.get(p.first.b);if(src){p.first={b:src.b,frac:(src.from+(p.first.frac||0)*m.textOf(p.first.b).length)/Math.max(1,m.textOf(src.b).length)};}}
      }
    } else result=[{rows:[{t:'action',text:'OMITTED',y:0}],first:null}];
    let spill=0;
    result.forEach((p,n)=>{
      const number=pages.length+1;
      p.n=number;
      const issuedLabel=base.label || String(i+1);
      p.label=issuedLabel;
      if(n){do{p.label=issuedLabel+suffix(++spill);}while(reserved.has(p.label));reserved.add(p.label);}
      pages.push(p);
      for(const row of p.rows) if(row.b && !pageOf.has(row.b)) pageOf.set(row.b,number);
    });
    for(const part of group){const b=sources.get(part).b;if(!pageOf.has(b)) pageOf.set(b,result[0].n);}
  }
  return {pages,pageOf,lines:m.pagination.LINES};
}
m.pageLocks={layout,lock,unlock,anchors};
m.addCommand('Lock production pages',lock,'','Production');
m.addCommand('Unlock production pages',unlock,'','Production');
})();
