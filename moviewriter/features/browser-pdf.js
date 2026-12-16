(() => {
  const mw = window.MW;
  if (!mw || mw.NATIVE) return;
  const base = new URL('../vendor/pdfjs/',document.currentScript.src).href;
  let busy=false;
  function choose(mode){
    const picker=document.createElement('input');
    picker.type='file';picker.accept='.pdf,application/pdf';
    picker.onchange=()=>picker.files[0] && read(picker.files[0],mode);
    picker.click();
  }
  async function read(file,mode){
    if(busy){mw.toast('A PDF is already open. Close the comparison or wait for it to finish.');return;}
    busy=true;
    const id=mw.state.id;
    let task;
    try {
      const pdfjs=await import(base+'pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
      task=pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/'});
      const doc=await task.promise;
      const pages=[];
      for(let n=1;n<=doc.numPages;n++){
        const p=await doc.getPage(n);
        const view=p.getViewport({scale:1});
        if(mode==='match' && (Math.abs(view.width-612)>=2 || Math.abs(view.height-792)>=2 || view.rotation%360!==0))
          throw Error('Matching requires an unrotated US Letter PDF.');
        const {items}=await p.getTextContent();
        const lines=[];
        let prev=null,right=0;
        for(const it of items){
          if(typeof it.str!=='string')continue;
          const [x,y]=view.convertToViewportPoint(it.transform[4],it.transform[5]);
          const size=Math.hypot(it.transform[2],it.transform[3])||12;
          if(it.str && prev && Math.abs(prev.y-y)<1 && x>=right-1 && x-right<size*1.3){
            prev.text+=(x-right>size*.15?' ':'')+it.str;
          }else if(it.str){prev={text:it.str,x,y,size};lines.push(prev);}
          right=x+it.width;
          if(it.hasEOL)prev=null;
        }
        pages.push(lines.filter(l=>l.text.trim()));
      }
      if(mw.state.id!==id)return;
      if(mode==='match'){
        if(!pages.some(p=>p.length))throw Error('Choose a searchable PDF to match page breaks.');
        mw.referencePages.adopt(pages);
      }else{
        await compare(doc,pages);
      }
    }catch(error){mw.toast(error.name==='PasswordException'?'Choose an unlocked PDF.':error.message || 'Could not read this PDF.',6500);}
    finally{busy=false;if(task)await task.destroy();}
  }
  async function compare(doc,pages){
    await document.fonts.ready;
    let sheets;
    try{
      mw.pagination.buildPrint();
      sheets=[...document.querySelectorAll('#paginationPrint > .pagination-sheet')].map(s=>s.cloneNode(true));
    }finally{mw.pagination.removePrint();}
    const normalize=s=>s.normalize('NFC').replace(/\s+/g,' ').trim();
    const text=s=>normalize([...s.querySelectorAll('div')].filter(el=>!el.children.length || el.classList.contains('pagination-r')).map(el=>el.textContent).join(' '));
    const total=Math.max(sheets.length,pages.length);
    let delta=-1;
    for(let i=0;i<total;i++){
      if(!sheets[i] || !pages[i] || normalize(pages[i].map(x=>x.text).join(' '))!==text(sheets[i])){delta=i;break;}
    }
    const dlg=document.createElement('dialog');
    dlg.className='mw-pdf-proof';dlg.setAttribute('aria-label','Compare with original PDF');
    dlg.innerHTML='<header><strong>Compare with original PDF</strong><button data-close>Close</button></header><div class="mw-pdf-controls"><span data-result></span><button data-prev>Previous</button><output></output><button data-next>Next</button></div><div class="mw-pdf-columns"><section><h3></h3><div class="mw-pdf-paper" data-original></div></section><section><h3></h3><div class="mw-pdf-paper" data-proof></div></section></div>';
    document.body.append(dlg);
    const get=s=>dlg.querySelector(s);
    const heads=dlg.querySelectorAll('h3');
    heads[0].textContent='Original · '+pages.length+' pages';heads[1].textContent='Current proof · '+sheets.length+' pages';
    get('[data-result]').textContent=delta<0?'Extracted page text matches':'First text difference on page '+(delta+1);
    let page=0,render,token=0;
    function fit(){const s=get('[data-proof] .pagination-sheet');if(s)s.style.zoom=get('[data-proof]').clientWidth/816;}
    async function show(i){
      const request=++token;page=i;render?.cancel();get('output').value=(i+1)+' / '+total;
      get('[data-prev]').disabled=i===0;get('[data-next]').disabled=i===total-1;
      const proof=get('[data-proof]'),original=get('[data-original]');
      proof.replaceChildren(sheets[i] || document.createTextNode('No corresponding page'));fit();
      original.replaceChildren();
      if(i>=pages.length){original.textContent='No corresponding page';return;}
      try {
        const p=await doc.getPage(i+1);if(request!==token)return;
        const view=p.getViewport({scale:1.6});
        const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);original.append(canvas);
        render=p.render({canvasContext:canvas.getContext('2d'),viewport:view});
        await render.promise;
      }catch(err){if(request===token)original.textContent='Unable to display this page.';}
    }
    const observer=new ResizeObserver(fit);observer.observe(get('[data-proof]'));
    get('[data-close]').onclick=()=>dlg.close();
    get('[data-prev]').onclick=()=>show(page-1);get('[data-next]').onclick=()=>show(page+1);
    const closed=new Promise(resolve=>dlg.addEventListener('close',resolve,{once:true}));
    dlg.showModal();show(Math.max(delta,0));
    await closed;token++;render?.cancel();observer.disconnect();dlg.remove();
  }
  mw.addCommand('Use Original PDF Page Breaks…',()=>choose('match'),'','File');
  mw.addCommand('Compare with Original PDF…',()=>choose('compare'),'','File');
})();
