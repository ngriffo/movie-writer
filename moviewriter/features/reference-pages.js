(() => {
  const mw = window.MW;
  // Only geometry-affecting content participates. Notes and navigation preferences do not invalidate a layout.
  function descriptor(type, text, meta = {}, runs = []) {
    const picture = meta.picture;
    return JSON.stringify([type,mw.UPPER.has(type) ? text.toUpperCase() : text,meta.align || '',meta.fontOverride || '',
      !!meta.pageBreak,picture ? [picture.width,picture.height] : null,runs]);
  }
  function matches(ref, blocks) {
    return ref?.signature?.length === blocks.length && blocks.every((b,i) =>
      descriptor(b.dataset.t,mw.textOf(b),b.dataset.m ? mw.getMeta(b) : {},b.querySelector('b,i,u,s') ? mw.runsOf(b) : []) === ref.signature[i]);
  }
  function layout(blocks) {
    const ref = mw.state.extra?.referencePages;
    if(!ref || !matches(ref,blocks)) return null;
    const pageOf = new Map();
    const pages = ref.pages.map((lines,index) => {
      const rows = lines.map(line => {
        const b = blocks[line.block], start=line.start || 0;
        const original = b ? mw.textOf(b).slice(start,start+(line.length || 0)) : '';
        const row = {b,t:b?.dataset.t || 'action',text:line.cue ?? ((line.cap ? original.toUpperCase() : original)+(line.suffix || '')),
          o:start,pointX:line.x,pointY:line.y,size:line.size || 12,y:(line.y-84)/12};
        if(line.width && b) row.picture={...mw.getMeta(b).picture,width:line.width,height:line.height};
        if(b && !pageOf.has(b)) pageOf.set(b,index+1);
        return row;
      });
      const lead=rows.find(row=>row.b);
      return {n:index+1,rows,first:lead ? {b:lead.b,frac:lead.o/Math.max(1,mw.textOf(lead.b).length)} : null};
    });
    let preceding=1;
    blocks.forEach(b=>{preceding=pageOf.get(b) || preceding;pageOf.set(b,preceding);});
    return {pages,pageOf,lines:mw.pagination.LINES};
  }
  async function read(source,blocks) {
    const handler=window.webkit?.messageHandlers?.originalLayout;
    if(!handler) return null;
    const map=await handler.postMessage(source);
    if(!map?.pages?.length) return null;
    return {pages:map.pages,signature:blocks.map(b=>descriptor(b.t,b.x,b.m,b.r))};
  }
  // A reference PDF supplies page geometry only after every body line matches.
  // Reject partial matches so an unrelated edition cannot move the writer's pages.
  function adopt(pdfPages) {
    const blocks=mw.blocks();
    if(mw.state.extra?.pageLocks){mw.toast('Unlock production pages before adopting a new layout.');return false;}
    if(blocks.some(b=>b.querySelector('img'))){
      mw.toast('Use the original Movie Writer file for illustrated layouts, or compare both PDFs side by side.',6500);return false;
    }
    const texts=blocks.map(mw.textOf);
    const compact=s=>s.replace(/\s/g,'').toUpperCase();
    function attempt(startPage){
      let index=0,offset=0,matched=0;
      const pages=[];
      const advance=()=>{while(index<texts.length && !texts[index].slice(offset).trim()){index++;offset=0;}};
      for(const pdfPage of pdfPages.slice(startPage)){
        const page=[];
        for(const line of pdfPage){
          const text=line.text.trim(), target=compact(text);
          if(line.y<65 && /^\d+[A-Z]*\.?$/i.test(text)) continue;
          advance();
          let lineEnd=offset, result='',suffix='';
          const source=texts[index] || '';
          const consume=wanted=>{
            lineEnd=offset;result='';
            while(lineEnd<source.length && result.length<wanted.length){
              result+=compact(source[lineEnd++]);
            }
            return result===wanted && wanted.length>0;
          };
          if(!consume(target)){
            const continuation=text.match(/\s+(\(CONT['’]D\))$/i);
            if(continuation && consume(compact(text.slice(0,continuation.index)))) suffix=text.slice(continuation.index);
            else if(/^\(MORE\)$/i.test(text) || continuation){
              page.push({x:line.x,y:line.y,size:line.size,cue:text});continue;
            }else return null;
          }
          while(offset<lineEnd && /\s/.test(source[offset])) offset++;
          page.push({x:line.x,y:line.y,size:line.size,block:index,start:offset,length:lineEnd-offset,
            cap:mw.UPPER.has(blocks[index].dataset.t),suffix});
          matched++;offset=lineEnd;
        }
        if(!page.length) return null;
        pages.push(page);
      }
      advance();
      return index===texts.length && matched ? pages:null;
    }
    const pages=attempt(0) || (pdfPages.length>1 && mw.state.title?.title ? attempt(1) : null);
    if(!pages){mw.toast('The PDF text differs from this draft. Use Compare with Original PDF to inspect it.',6500);return false;}
    const signature=blocks.map(b=>descriptor(b.dataset.t,mw.textOf(b),mw.getMeta(b),mw.runsOf(b)));
    mw.state.extra.referencePages={pages,signature};
    mw.refreshNow();mw.saveNow();mw.toast('Matched '+pages.length+' screenplay pages to the original PDF.');return true;
  }
  mw.referencePages={read,matches,layout,adopt};
})();
