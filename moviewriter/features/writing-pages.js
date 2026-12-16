// Page surfaces and gutters are decorations. The same contenteditable paragraphs
// handle input in both views, including when one paragraph spans several pages.
(() => {
  const mw=window.MW, sheet=document.querySelector('#scriptSheet');
  const layer=document.querySelector('#pageLayer');
  const gutter=24, margin=72, minimumHeight=11*96;
  const switcher=document.querySelector('.writing-view');
  function clear() {
    for(const spacer of mw.ed.querySelectorAll('[data-page-spacer]')){
      const parent=spacer.parentNode;
      spacer.remove();parent.normalize();
    }
    sheet.style.removeProperty('min-height');
    layer.querySelectorAll('.writing-surface').forEach(node=>node.remove());
  }
  function spacerAt(block,offset) {
    const spacer=document.createElement('i');
    spacer.dataset.pageSpacer='';spacer.contentEditable='false';spacer.setAttribute('aria-hidden','true');
    if(!offset){block.prepend(spacer);return spacer;}
    let left=offset;
    const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
    for(let text=walker.nextNode();text;text=walker.nextNode()){
      if(left<=text.length){
        const range=document.createRange();
        range.setStart(text,left);range.collapse(true);range.insertNode(spacer);return spacer;
      }
      left-=text.length;
    }
    block.append(spacer);return spacer;
  }
  function syncControls(){
    for(const button of switcher.querySelectorAll('button')){
      button.setAttribute('aria-pressed',String((button.dataset.pages==='true')===!!mw.state.opts.writingPages));
    }
  }
  function choose(pages){
    const b=mw.curBlock(), main=document.querySelector('#main');
    const top=b?.getBoundingClientRect().top;
    mw.setOpt('writingPages',pages);
    mw.refreshNow();
    if(b && Number.isFinite(top)) main.scrollTop+=b.getBoundingClientRect().top-top;
  }
  switcher.onmousedown=event=>event.preventDefault();
  switcher.onclick=event=>{const button=event.target.closest('button');if(button)choose(button.dataset.pages==='true');};
  function surface(y,height,label,first){
    const paper=document.createElement('div');
    paper.className='writing-surface';paper.style.top=y+'px';paper.style.height=height+'px';
    if(!first) {const folio=document.createElement('span');folio.textContent=label+'.';paper.append(folio);}
    layer.append(paper);
  }
  function render(){
    clear();
    const enabled=!!mw.state.opts.writingPages;
    document.body.classList.toggle('writing-pages',enabled);
    syncControls();
    const pages=mw.pagination.last?.pages;
    if(!enabled || !pages?.length) return;
    const anchors=[];
    for(let i=1;i<pages.length;i++){
      const p=pages[i], row=p.rows.find(line=>line.b && line.b.isConnected && (line.text || line.picture));
      if(!row) continue;
      anchors.push({index:i,node:spacerAt(row.b,Number.isInteger(row.o) ? row.o : 0)});
    }
    // Measure in layout coordinates; the desk may be scaled to fit a narrow Mac window.
    const scale=sheet.getBoundingClientRect().width/sheet.offsetWidth || 1;
    const sheetTop=sheet.getBoundingClientRect().top;
    const starts=anchors.map(a=>(a.node.getBoundingClientRect().top-sheetTop)/scale);
    let shift=0,start=0,previous=0;
    anchors.forEach((a,i)=>{
      const top=starts[i]+shift;
      const height=Math.max(minimumHeight,top+margin-start);
      surface(start,height,pages[previous].label || pages[previous].n,previous===0);
      let next=start+height+gutter;
      for(let j=previous+1;j<a.index;j++){
        surface(next,minimumHeight,pages[j].label || pages[j].n,false);
        next+=minimumHeight+gutter;
      }
      const space=Math.max(0,next+margin-top);
      a.node.style.height=space+'px';shift+=space;start=next;previous=a.index;
    });
    const lastHeight=Math.max(minimumHeight,(mw.ed.getBoundingClientRect().bottom-sheetTop)/scale+margin-start);
    surface(start,lastHeight,pages[previous].label || pages[previous].n,previous===0);
    let end=start+lastHeight;
    for(let j=previous+1;j<pages.length;j++){
      end+=gutter;surface(end,minimumHeight,pages[j].label || pages[j].n,false);end+=minimumHeight;
    }
    sheet.style.minHeight=end+'px';
  }
  mw.on('refresh',render);
  mw.on('opts',syncControls);
  function go(number){
    if(!mw.state.opts.writingPages) choose(true);
    const paper=layer.querySelectorAll('.writing-surface')[number-1];
    if(!paper) return false;
    const main=document.querySelector('#main');
    const offset=number===1 ? 90 : Math.min(240,main.clientHeight*.32);
    main.scrollTop+=paper.getBoundingClientRect().top-main.getBoundingClientRect().top-offset;
    return true;
  }
  mw.addCommand('Go to writing page…',()=>{
    const answer=prompt('Go to screenplay page',String(mw.pagination.last?.pageOf.get(mw.curBlock()) || 1));
    if(answer && !go(Number(answer))) mw.toast('Enter a page from 1 to '+mw.pages);
  },'','Navigation');
  mw.writingPages={choose,go};
})();
