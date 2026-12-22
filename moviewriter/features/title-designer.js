(() => {
  const mw=window.MW, W=612,H=792;
  // Font names are stored clean ("Courier Screenplay"); on screen, Courier-family fonts a Mac may lack fall back to Courier, never Times.
  const fontName=f=>String(f||'Courier').split(',')[0].trim().replace(/^["']|["']$/g,'')||'Courier';
  const fontStack=f=>{const n=fontName(f);return /courier/i.test(n)?'"'+n+'", "Courier Prime", Courier, "Courier New", monospace':'"'+n+'"';};
  const ptSize=v=>Math.round(Number(v)*10)/10;
  const make=(text='',x=72,y=72,width=468)=>({text,x,y,width,font:'Courier',size:12,weight:400,tracking:0,leading:1,align:'left',color:'#111111'});
  const standard=t=>[['title',245],['credit',282],['author',310],['source',350],['contact',693],['date',693],['draft',709],['wga',709]].filter(([k])=>!['draft','wga'].includes(k)||t[k]).map(([field,y])=>{
    const b=make(t[field] || (field==='credit'?'Written by':''),['date','draft'].includes(field)?340:72,y,field==='contact'?270:field==='date'?200:468);
    return {...b,field,align:['date','draft'].includes(field)?'right':['contact','wga'].includes(field)?'left':'center',runs:t.fieldRuns?.[field],underline:field==='title'};
  });
  function legacyPages(t){
    if(t.layoutPages?.length)return t.layoutPages;
    if(!t.importedLines?.length)return [standard(t)];
    const out=[[]];let y=72;
    for(const line of t.importedLines){
      if(line.newPage){out.push([]);y=72;}
      y+=Number(line.before)||0;
      const left=Number.isFinite(line.leftIn)?line.leftIn*72:72;
      const right=Number.isFinite(line.rightIn)?line.rightIn*72:540;
      const b=make(line.text,left,y,Math.max(1,right-left));b.font=line.fontName||'Courier';b.size=Number(line.pointSize)||12;
      b.align=line.alignment==='centre'?'center':line.alignment||'left';b.field=({draft:'date'})[line.bookmark]||line.bookmark;
      b.spans=line.spans;b.column=left>=W/2?'right':undefined;
      if(line.text)out.at(-1).push(b);
      if(line.picture){
        const pic=line.picture,w=Math.min(468,pic.width*(pic.scale||1)),h=w*pic.height/pic.width;
        out.at(-1).push({src:pic.src,width:w,height:h,y,x:b.align==='right'?540-w:b.align==='center'?(W-w)/2:72});
        y+=h;
      }
      y+=b.size*Math.max(1,(line.text||'').split('\n').length);
    }
    return out;
  }
  function content(el,b){
    if(b.src){const img=new Image();img.src=b.src;img.draggable=false;el.append(img);return;}
    if(b.spans?.length){
      for(const s of b.spans){
        const span=document.createElement('span');span.textContent=s.text;
        if(s.weight)span.style.fontWeight=s.weight;if(s.tracking!=null)span.style.letterSpacing=s.tracking+'pt';if(s.leading)span.style.lineHeight=s.leading;
        if(s.font)span.style.fontFamily=fontStack(s.font);if(s.size)span.style.fontSize=s.size+'pt';
        if(/bold/i.test(s.style||''))span.style.fontWeight='bold';
        if(s.italic!=null)span.style.fontStyle=s.italic?'italic':'normal';else if(/italic/i.test(s.style||''))span.style.fontStyle='italic';
        if(s.underline ?? (/underline/i.test(s.style||'') || b.underline))span.style.textDecoration='underline';
        const color=(s.color||'').replace(/^#/,'');
        if(/^[0-9a-f]{12}$/i.test(color))span.style.color='#'+[0,4,8].map(i=>color.slice(i,i+2)).join('');
        else if(/^[0-9a-f]{6}$/i.test(color))span.style.color='#'+color;
        el.append(span);
      }
    }else if(b.runs?.length){
      let end=0;
      for(const [i,j,flags] of b.runs){el.append(b.text.slice(end,i));const span=document.createElement('span');span.textContent=b.text.slice(i,j);if(flags.includes('b'))span.style.fontWeight='bold';if(flags.includes('i'))span.style.fontStyle='italic';if(flags.includes('u'))span.style.textDecoration='underline';el.append(span);end=j;}
      el.append(b.text.slice(end));
    }else el.textContent=b.text;
  }
  function flowPage(items){
    if(!Array.isArray(items))return items;
    let bottom=72;
    const paragraphs=items.filter(b=>!b.src).slice().sort((a,b)=>a.y-b.y||a.x-b.x).map(item=>{
      const {x,y,width,height,...para}=item;
      para.before=Math.max(0,(y||0)-bottom);
      bottom=Math.max(bottom,(y||0)+(para.size||12)*(para.leading||1)*Math.max(1,(para.text||'').split('\n').length));
      return para;
    });
    if(!paragraphs.length)paragraphs.push({text:'',font:'Courier',size:12,leading:1,align:'left'});
    return {paragraphs,images:items.filter(b=>b.src),center:false};
  }
  const fieldNames={title:'Title',author:'Author',credit:'Credit',source:'Source',contact:'Contact',date:'Date',draft:'Draft',wga:'WGA number'};
  const areaKeys=['paragraphs','left','right'];
  const blank=align=>({text:'',font:'Courier',size:12,align,leading:1});
  function splitCover(model,t){
    if(model.left&&model.right)return model;
    const result={...model,paragraphs:[],left:[],right:[],center:true};
    let footer=false;
    for(const original of model.paragraphs){
      const b={...original},text=(b.text||'').trim();
      let key=(b.field||'').toLowerCase();
      if(!key && /^[^\s@]+@[^\s@]+$/.test(text))key='contact';
      if(!fieldNames[key] && text)key=Object.keys(fieldNames).find(k=>(t[k]||'').split('\n').some(line=>line.trim()===text))||'';
      if(!key && /^(?:WGA|Writers Guild)\b/i.test(text))key='wga';
      if(!key && /^(?:first|second|third|final|revised|shooting) draft\b/i.test(text))key='draft';
      if(!key && /@/.test(text))key='contact';
      if(['contact','date','draft','wga','copyright'].includes(key))footer=true;
      // keep the writer's own placement: right-aligned lines stay bottom right
      const side=footer?(b.column==='right'||b.align==='right'?'right':'left'):'paragraphs';
      b.field=key||(footer?'contact':undefined);
      if(!result[side].length || footer&&b.before>48)b.before=0;
      result[side].push(b);
    }
    for(const k of areaKeys)if(!result[k].length)result[k].push(blank(k==='paragraphs'?'center':k));
    return result;
  }
  function pages(t){return legacyPages(t).map((p,i)=>i?flowPage(p):splitCover(flowPage(p),t));}
  const paragraphData=new WeakMap();
  let watchedFlow=null;
  const changes=new MutationObserver(records=>invalidate(records));
  function invalidate(records){
    for(const record of records){
      let node=record.target.nodeType===3?record.target.parentElement:record.target;
      while(node&&node.parentElement!==watchedFlow)node=node.parentElement;
      if(node)paragraphData.delete(node);
    }
  }
  function watch(body){
    if(watchedFlow===body)return;
    changes.disconnect();watchedFlow=body;
    if(body)changes.observe(body,{subtree:true,childList:true,characterData:true,attributes:true});
  }
  function paragraph(b){
    const el=document.createElement('p');
    if(b.field)el.dataset.field=b.field;
    Object.assign(el.style,{marginTop:(b.before||0)+'pt',fontFamily:fontStack(b.font),fontSize:(b.size||12)+'pt',
      fontStyle:b.italic?'italic':'normal',fontWeight:b.weight||400,lineHeight:String(b.leading||1),
      letterSpacing:(b.tracking||0)+'pt',textAlign:b.align||'left',color:b.color||'#111',
      textDecoration:b.underline&&!b.spans?.length?'underline':'none'});
    content(el,b);if(!el.textContent)el.append(document.createElement('br'));paragraphData.set(el,b);return el;
  }
  function paint(host,model){
    host.replaceChildren();host.classList.add('designed-page');
    host.classList.toggle('center-flow',!!model.center);host.classList.toggle('three-area-cover',!!model.left);
    for(const key of (model.left?areaKeys:['paragraphs'])){
      const body=document.createElement('div');body.className='title-flow';body.dataset.area=key;
      if(host.matches('#titlePage,.front-sheet')){body.contentEditable='true';body.setAttribute('role','textbox');body.setAttribute('aria-multiline','true');body.setAttribute('aria-label',({paragraphs:'Title and credits',left:'Bottom left',right:'Bottom right'})[key]);}
      body.append(...model[key].map(paragraph));host.append(body);
    }
    model.images.forEach((img,i)=>{const el=document.createElement('div');el.className='cover-object';el.dataset.image=i;
      Object.assign(el.style,{left:img.x+'pt',top:img.y+'pt',width:img.width+'pt',height:img.height+'pt'});content(el,img);host.append(el);});
  }
  function display(host,t){
    host.onclick=e=>{if(e.detail===0)open();};host.classList.remove('original-cover');document.querySelectorAll('.front-sheet').forEach(el=>el.remove());
    let prev=host;
    pages(t).forEach((p,i)=>{
      const el=i?document.createElement('div'):host;
      if(i){el.className='sheet front-sheet';prev.after(el);prev=el;}
      el.tabIndex=0;el.setAttribute('aria-label',i?'Edit Opening Page '+i:'Edit Title Page');
      paint(el,p);
    });
  }
  const panel=document.createElement('aside');
  panel.id='title-inspector';panel.hidden=true;panel.setAttribute('aria-label','Title page tools');
  panel.innerHTML='<header><strong>Title Page</strong></header><div data-modes class="cover-buttons"><button data-fields>Fields</button><button data-custom>Format</button></div><section></section><div><button data-picture>Insert image…</button><input hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div><label data-page-picker>Page<select data-page></select></label><button data-addpage>Add Opening Page</button><label><input type="checkbox" data-center> Vertically center</label><button data-remove hidden>Remove image</button><label>Preset<select data-preset><option value="">Choose…</option><option>Standard</option><option>Blank</option></select></label>';
  document.body.append(panel);
  const q=s=>panel.querySelector(s),fields=q('section'),pageSelect=q('[data-page]');
  let draft=[],page=0,sel=0,session=0,selection=null,imageIndex=-1;
  const sheet=()=>document.querySelectorAll('#titlePage,.front-sheet')[page];
  let area='paragraphs',mode='fields';
  const flow=()=>sheet()?.querySelector('[data-area="'+area+'"]');
  const current=()=>draft[page]?.[area]?.[sel];
  const fonts=['Courier','Courier New','Garamond','Avenir Next Condensed','Copperplate','Futura','Didot','Georgia','Helvetica Neue','Times New Roman'];
  const sizes=document.createElement('datalist');sizes.id='cover-sizes';
  for(const n of [8,9,10,11,12,14,16,18,20,24,28,32,36,48,60,72])sizes.append(new Option(n,n));
  panel.append(sizes);
  let historyId=null, steps=[],cursor=0,dirty=false,timer;
  function checkpoint(){
    clearTimeout(timer);
    if(!dirty||historyId!==mw.state.id)return;
    steps.splice(cursor+1);steps.push({title:structuredClone(mw.state.title),page,sel,area});
    if(steps.length>60)steps.shift();
    cursor=steps.length-1;dirty=false;
  }
  function undoTitle(redo=false){
    checkpoint();
    const next=cursor+(redo?1:-1),step=steps[next];if(!step||historyId!==mw.state.id)return;
    cursor=next;mw.state.title=structuredClone(step.title);mw.renderTitle();
    open(Math.min(step.page,pages(mw.state.title).length-1),0,false);
    area=step.area||'paragraphs';watch(flow());const el=flow();el.focus({preventScroll:true});
    const r=document.createRange();r.selectNodeContents(el.children[Math.min(step.sel,el.children.length-1)]||el);r.collapse(false);
    const s=getSelection();s.removeAllRanges();s.addRange(r);mw.scheduleSave();
  }
  function persist(typing=false){
    const t=mw.state.title;t.layoutPages=draft;
    for(const key of Object.keys(fieldNames)){
      t[key]=areaKeys.flatMap(a=>draft[0][a]||[]).filter(b=>b.field===key).map(b=>b.text).join('\n');
    }
    dirty=true;clearTimeout(timer);if(typing)timer=setTimeout(checkpoint,450);else checkpoint();
    mw.scheduleSave();
  }
  function update(){selection=null;persist();mw.renderTitle();watch(flow());render();}
  function hide(){if(panel.hidden)return;watch(null);panel.hidden=true;session++;selection=null;document.body.classList.remove('editing-title-pages');mw.fitDesk();}
  function apply(key,value){
    const body=flow(),ps=draft[page][area];
    const range=selection||{first:sel,last:sel,start:0,end:0};
    const partial=range.first!==range.last||range.start!==range.end;
    for(let i=range.first;i<=range.last;i++){
      const b=ps[i],el=body.children[i];if(!b||!el)continue;
      if(partial&&!['align','before','leading'].includes(key)){
        const start=i===range.first?range.start:0,end=i===range.last?range.end:b.text.length;
        let pos=0;const spans=[];
        for(const run of readSpans(el)){
          const next=pos+run.text.length;
          for(const [l,h,active] of [[pos,Math.min(start,next),false],[Math.max(start,pos),Math.min(end,next),true],[Math.max(end,pos),next,false]]){
            if(h<=l)continue;const part={...run,text:run.text.slice(l-pos,h-pos)};if(active){part[key]=value;clearFlag(part,key);}spans.push(part);
          }
          pos=next;
        }
        b.spans=spans;delete b.runs;
      }else{b[key]=value;if(b.spans)for(const run of b.spans){delete run[key];clearFlag(run,key);}}
      el.replaceWith(paragraph(b));
    }
    persist();restoreRange(range);
  }
  function restoreRange(r){
    function point(i,offset){
      const el=flow()?.children[i];if(!el)return null;
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;
      while(n=walker.nextNode()){if(offset<=n.length)return [n,offset];offset-=n.length;}return [el,el.childNodes.length];
    }
    const a=point(r.first,r.start),b=point(r.last,r.end);if(!a||!b)return;
    const range=document.createRange();range.setStart(...a);range.setEnd(...b);const s=getSelection();s.removeAllRanges();s.addRange(range);
  }
  function clearFlag(run,key){
    const flag={weight:/bold/ig,italic:/italic/ig,underline:/underline/ig}[key];
    if(flag)run.style=(run.style||'').replace(flag,'');
  }
  function number(parent,label,key,min,max,step){
    const wrap=document.createElement('label'),input=document.createElement('input');wrap.append(label,input);parent.append(wrap);
    Object.assign(input,{type:'number',min,max,step,value:key==='size'?ptSize(current()[key]):current()[key]});input.dataset.key=key;
    if(key==='size'){Object.assign(input,{type:'text',inputMode:'decimal'});input.setAttribute('list',sizes.id);input.className='cover-size';}
    input.onchange=()=>{const v=parseFloat(input.value);if(Number.isFinite(v)&&v>=min&&v<=max)apply(key,key==='size'?ptSize(v):v);};
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();flow()?.focus({preventScroll:true});if(selection)restoreRange(selection);}};
  }
  function group(label){const row=document.createElement('div');row.className='cover-buttons';row.setAttribute('role','group');row.setAttribute('aria-label',label);fields.append(row);return row;}
  function choice(row,label,key,value,html,on,off){
    const btn=document.createElement('button');btn.onmousedown=e=>e.preventDefault();btn.type='button';btn.setAttribute('aria-label',label);btn.title=label;
    btn.innerHTML=html;btn.dataset.key=key;btn.dataset.choice=value;btn.setAttribute('aria-pressed',String(on));row.append(btn);
    btn.onclick=()=>{const enabled=off===undefined||btn.getAttribute('aria-pressed')!=='true';
      for(const item of row.querySelectorAll('button'))if(item.dataset.key===key)item.setAttribute('aria-pressed',String(item===btn&&enabled));
      apply(key,enabled?value:off);
    };
    return btn;
  }
  function renderFields(){
    const model=draft[0];
    for(const [key,label] of Object.entries(fieldNames)){
      const matches=areaKeys.flatMap(a=>model[a]).filter(b=>b.field===key);
      const wrap=document.createElement('label'),input=document.createElement('textarea');
      input.rows=key==='contact'?2:1;input.value=matches.map(b=>b.text).join('\n');wrap.append(label,input);fields.append(wrap);
      input.oninput=()=>{
        const k=areaKeys.find(a=>model[a].some(b=>b.field===key))||({contact:'left',wga:'left',date:'right',draft:'right'})[key]||'paragraphs';
        const rows=model[k],old=rows.filter(b=>b.field===key);
        let index=old.length?rows.indexOf(old[0]):rows.length;
        if(!old.length && rows.length===1&&!rows[0].text&&!rows[0].field){rows.length=0;index=0;}
        if(!old.length&&k==='paragraphs'){const order=['title','credit','author','source'];const i=rows.findIndex(b=>order.indexOf(b.field)>order.indexOf(key));if(i>=0)index=i;}
        const edited=input.value.split('\n').map((text,i)=>{
          const base=old[i]||old.at(-1)||blank(k==='paragraphs'?'center':k);
          if(old[i]?.text===text)return old[i];
          const b={...base,field:key,text};delete b.runs;
          if(base.spans?.length)b.spans=[{...base.spans[0],text}];
          return b;
        });
        model[k]=rows.filter(b=>b.field!==key);model[k].splice(index,0,...edited);
        persist(true);paint(sheet(),model);watch(flow());
      };
    }
  }
  function render(){
    q('header strong').textContent=page?'Opening Page':'Title Page';
    pageSelect.replaceChildren(...draft.map((_,i)=>new Option(i?'Opening Page '+i:'Title Page',i)));pageSelect.value=page;
    q('[data-page-picker]').hidden=draft.length===1;
    const b=current();
    fields.replaceChildren();q('[data-remove]').hidden=imageIndex<0;q('[data-center]').checked=!!draft[page].center;
    q('[data-modes]').hidden=page!==0;
    q('[data-center]').parentElement.hidden=page===0;
    q('[data-fields]').setAttribute('aria-pressed',String(mode==='fields'));
    q('[data-custom]').setAttribute('aria-pressed',String(mode==='custom'));
    if(page===0&&mode==='fields'){renderFields();return;}
    if(b&&imageIndex<0){
      const menu=document.createElement('details');menu.className='cover-font-menu';
      const caption=document.createElement('span');caption.textContent='Font';fields.append(caption,menu);
      const summary=document.createElement('summary');summary.textContent=fontName(b.font);summary.style.fontFamily=fontStack(b.font);summary.dataset.key='font';menu.append(summary);
      const list=document.createElement('div');list.className='cover-font-list';menu.append(list);
      for(const font of new Set([fontName(b.font),...fonts].filter(Boolean))){
        const option=document.createElement('button');option.type='button';option.textContent=font;option.style.fontFamily=fontStack(font);option.onmousedown=e=>e.preventDefault();list.append(option);
        option.onclick=()=>{apply('font',font);summary.textContent=font;summary.style.fontFamily=fontStack(font);menu.open=false;};
      }
      const closeMenu=e=>{if(!menu.isConnected)return document.removeEventListener('mousedown',closeMenu,true);if(menu.open&&!menu.contains(e.target))menu.open=false;};
      document.addEventListener('mousedown',closeMenu,true);
      number(fields,'Size','size',1,300,.1);
      const styles=group('Text style');
      choice(styles,'Bold','weight',700,'<b>B</b>',Number(b.weight)>=600,400);
      choice(styles,'Italic','italic',true,'<i>I</i>',!!b.italic,false);
      choice(styles,'Underline','underline',true,'<u>U</u>',!!b.underline,false);
      const alignment=group('Alignment');
      for(const [name,x] of [['left',3],['center',6],['right',9]]){
        choice(alignment,'Align '+name,'align',name,'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M3 5h18 M'+x+' 10h12 M3 15h18 M'+x+' 20h12"/></svg>',b.align===name);
      }
      const inks=group('Text color');
      for(const [name,ink] of [['Black','#111111'],['Dark grey','#555555'],['Grey','#888888']]){
        choice(inks,name,'color',ink,'<span class="cover-swatch" style="background:'+ink+'"></span>',b.color===ink);
      }
      const more=document.createElement('details');more.innerHTML='<summary>More</summary>';fields.append(more);
      number(more,'Letter spacing (pt)','tracking',-10,100,.1);number(more,'Line height','leading',.5,5,.05);number(more,'Space before (pt)','before',0,640,1);
    }

  }
  function openingPages(blocks){
    const result=[[]];let y=72;
    for(const block of blocks){
      const b=make(block.x,72,y);b.runs=block.r;b.align=block.m?.align||'left';b.font=block.m?.fontOverride||'Courier';
      if(block.m?.picture){
        const pic=block.m.picture;b.src=pic.src;b.width=Math.min(468,pic.width*(pic.scale||1),640*pic.width/pic.height);b.height=pic.height*b.width/pic.width;
        b.x=b.align==='center'?(W-b.width)/2:b.align==='right'?540-b.width:72;
      }
      const height=b.height||12*block.x.split('\n').reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/60)),0);
      if((block.m?.pageBreak||y+height>H-72)&&result.at(-1).length){result.push([]);y=72;}
      b.y=y;result.at(-1).push(b);y+=height+12;
    }
    return result;
  }
  function open(index=0,block=0,scroll=true){
    if(historyId!==mw.state.id){
      clearTimeout(timer);dirty=false;mode='fields';historyId=mw.state.id;steps=[{title:structuredClone(mw.state.title),page:index,sel:block}];cursor=0;
    }
    const phone=document.body.classList.contains('phone');if(phone)mode='fields'; // phones get a plain form (phone.css)
    draft=pages(mw.state.title);page=index||0;panel.dataset.at=page;area='paragraphs';sel=block;selection=null;imageIndex=-1;session++;
    watch(flow());const hidden=panel.hidden;panel.hidden=false;document.body.classList.add('editing-title-pages');render();
    if(hidden)mw.fitDesk();if(scroll){sheet().scrollIntoView({block:'start'});if(!phone)flow().focus({preventScroll:true});}
  }
  function readSpans(root){
    const spans=[];
    function read(node,style){
      if(node.nodeType===3){if(node.data)spans.push({...style,text:node.data});return;}
      if(node.tagName==='BR'){spans.push({...style,text:'\n'});return;}
      if(node!==root && ['DIV','P'].includes(node.tagName) && node.previousSibling)spans.push({...style,text:'\n'});
      if(node.childNodes.length===1 && node.firstChild.nodeName==='BR')return;
      const s=node.style,part={...style};
      if(node!==root){
        if(s.fontFamily)part.font=fontName(s.fontFamily);
        if(s.fontSize)part.size=parseFloat(s.fontSize)*(s.fontSize.endsWith('px')?.75:1);
        if(s.fontWeight)part.weight=s.fontWeight;
        if(s.fontStyle)part.italic=s.fontStyle==='italic';
        if(s.textDecoration.includes('underline'))part.style=(part.style||'')+' Underline';
        if(s.letterSpacing)part.tracking=parseFloat(s.letterSpacing);
        if(s.lineHeight)part.leading=parseFloat(s.lineHeight);
        if(s.color){const rgb=s.color.match(/\d+/g);if(rgb)part.color='#'+rgb.slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('');}
      }
      node.childNodes.forEach(child=>read(child,part));
    }
    read(root,{});return spans;
  }
  function activate(host,element){
    const index=[...document.querySelectorAll('#titlePage,.front-sheet')].indexOf(host);
    if(panel.hidden||index!==page)open(index,0,false);
    const key=element?.closest('.title-flow')?.dataset.area;
    if(key&&area!==key){area=key;sel=0;selection=null;imageIndex=-1;watch(flow());render();}
  }
  function syncText(){
    const body=flow();if(!body)return;watch(body);invalidate(changes.takeRecords());
    // Browsers may leave a bare text node after Select All and replacement.
    for(const node of [...body.childNodes])if(node.nodeType===3||node.nodeName==='BR'){
      const p=document.createElement('p');body.insertBefore(p,node);p.append(node);
    }
    if(!body.children.length)body.append(paragraph({text:''}));
    draft[page][area]=[...body.children].map(el=>{
      if(paragraphData.has(el))return paragraphData.get(el);
      const spans=readSpans(el),st=el.style;
      const b={text:spans.map(r=>r.text).join(''),spans,field:el.dataset.field,font:fontName(st.fontFamily),size:parseFloat(st.fontSize)||12,
        align:st.textAlign||'left',weight:st.fontWeight||400,leading:parseFloat(st.lineHeight)||1,before:parseFloat(st.marginTop)||0,
        tracking:parseFloat(st.letterSpacing)||0,italic:st.fontStyle==='italic',underline:st.textDecoration.includes('underline'),color:st.color||'#111111'};
      paragraphData.set(el,b);return b;
    });
    persist(true);
  }
  function capture(){
    if(panel.hidden||panel.contains(document.activeElement))return;
    const body=flow(),s=getSelection();if(!body||!s.rangeCount)return;
    const r=s.getRangeAt(0);if(!body.contains(r.commonAncestorContainer))return;
    function endpoint(node,offset){
      if(node===body){const i=Math.min(offset,body.children.length-1);return [i,offset>=body.children.length?body.lastElementChild.textContent.length:0];}
      let el=node.nodeType===3?node.parentElement:node;while(el.parentElement!==body)el=el.parentElement;
      const prefix=document.createRange();prefix.selectNodeContents(el);prefix.setEnd(node,offset);
      return [[...body.children].indexOf(el),prefix.toString().length];
    }
    const [first,start]=endpoint(r.startContainer,r.startOffset),[last,end]=endpoint(r.endContainer,r.endOffset);
    if(!r.collapsed && mode==='fields' && page===0){mode='custom';render();}
    selection={first,start,last,end};if(sel!==first||imageIndex>=0){sel=first;imageIndex=-1;render();}
    const node=r.startContainer.nodeType===3?r.startContainer.parentElement:r.startContainer;
    const css=getComputedStyle(node),rgb=css.color.match(/\d+/g);
    const values={font:fontName(css.fontFamily),size:ptSize(parseFloat(css.fontSize)*.75),weight:css.fontWeight,italic:css.fontStyle==='italic',
      underline:css.textDecorationLine.includes('underline')||current()?.underline,color:rgb?'#'+rgb.slice(0,3).map(v=>Number(v).toString(16).padStart(2,'0')).join(''):null};
    for(const f of fields.querySelectorAll('[data-key]')){const k=f.dataset.key;if(!(k in values))continue;
      if(f.matches('button'))f.setAttribute('aria-pressed',String(f.dataset.choice===String(values[k])));
      else if(f.matches('summary')){f.textContent=values[k];f.style.fontFamily=fontStack(values[k]);}else f.value=values[k];}
  }
  function titleTarget(e){return e.target.closest?.('.title-flow,#title-inspector');}
  window.addEventListener('keydown',e=>{
    if(!titleTarget(e)||!(e.metaKey||e.ctrlKey)||e.altKey||e.key.toLowerCase()!=='z')return;
    e.preventDefault();e.stopImmediatePropagation();undoTitle(e.shiftKey);
  },true);
  window.addEventListener('beforeinput',e=>{
    if(titleTarget(e)&&['historyUndo','historyRedo'].includes(e.inputType)){
      e.preventDefault();e.stopImmediatePropagation();undoTitle(e.inputType==='historyRedo');
    }
  },true);
  document.addEventListener('selectionchange',capture);
  document.addEventListener('input',e=>{if(e.target.matches('.title-flow')){activate(e.target.parentElement,e.target);syncText();capture();}});
  document.addEventListener('paste',e=>{if(e.target.closest('.title-flow')){e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));}});
  document.addEventListener('focusin',e=>{const h=e.target.closest('#titlePage,.front-sheet');if(h)activate(h,e.target);else if(!panel.contains(e.target))hide();});
  document.addEventListener('pointerdown',e=>{
    if(panel.contains(e.target))return;const h=e.target.closest('#titlePage,.front-sheet');if(!h){hide();return;}activate(h,e.target);
    if(e.target.closest('.title-flow') && mode==='fields'){mode='custom';render();}
    const obj=e.target.closest('[data-image]');if(!obj){
      if(imageIndex>=0){imageIndex=-1;render();}
      if(e.target===h){
        e.preventDefault();const body=flow(),r=document.createRange();
        body.focus({preventScroll:true});r.selectNodeContents(body);r.collapse(e.clientY<body.getBoundingClientRect().top);
        const s=getSelection();s.removeAllRanges();s.addRange(r);
      }
      return;
    }
    e.preventDefault();imageIndex=+obj.dataset.image;render();obj.classList.add('selected');
    const b=draft[page].images[imageIndex],scale=h.getBoundingClientRect().width/W,{x,y,width,height}=b,rect=obj.getBoundingClientRect();
    const resize=e.clientX>rect.right-14&&e.clientY>rect.bottom-14;
    const move=ev=>{const dx=(ev.clientX-e.clientX)/scale,dy=(ev.clientY-e.clientY)/scale;
      if(resize){b.width=Math.max(1,Math.min(W-x,(H-y)*width/height,width+dx));b.height=b.width*height/width;}
      else{b.x=Math.max(0,Math.min(W-width,x+dx));b.y=Math.max(0,Math.min(H-height,y+dy));}
      Object.assign(obj.style,{left:b.x+'pt',top:b.y+'pt',width:b.width+'pt',height:b.height+'pt'});};
    const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);persist();};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
  });
  mw.on('load',hide);mw.on('document-view',hide);
  q('[data-fields]').onclick=()=>{mode='fields';render();};
  q('[data-custom]').onclick=()=>{mode='custom';render();};
  pageSelect.onchange=()=>open(+pageSelect.value);
  q('[data-center]').onchange=e=>{draft[page].center=e.target.checked;sheet().classList.toggle('center-flow',e.target.checked);persist();};
  q('[data-addpage]').onclick=()=>{page=draft.push(flowPage([]))-1;sel=0;imageIndex=-1;update();open(page);};
  q('[data-preset]').onchange=e=>{if(e.target.value){const preset=flowPage(e.target.value==='Standard'?standard(mw.state.title):[]);draft[page]=page?preset:splitCover(preset,mw.state.title);area='paragraphs';sel=0;imageIndex=-1;e.target.value='';update();flow().focus();}};
  q('[data-remove]').onclick=()=>{if(imageIndex>=0){draft[page].images.splice(imageIndex,1);imageIndex=-1;update();}};
  q('[data-picture]').onclick=()=>q('[type=file]').click();
  q('[type=file]').onchange=async e=>{
    const f=e.target.files[0],target=draft[page].images,token=session;e.target.value='';if(!f)return;
    try{const src=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f);});
      const img=new Image();img.src=src;await img.decode();if(token!==session||panel.hidden)return;
      const width=Math.min(240,img.width,360*img.width/img.height);target.push({src,x:72,y:72,width,height:width*img.height/img.width});
      if(target===draft[page].images)imageIndex=target.length-1;update();
    }catch{mw.toast('Could not read that image');}
  };
  function headingStyle(){document.body.classList.toggle('plain-headings',!!mw.state.opts.plainHeadings);document.body.classList.toggle('underline-headings',!!mw.state.opts.underlineHeadings);}
  mw.on('opts',headingStyle);
  mw.coverDesigner={open,hide,paint,pages,display,openingPages,undoTitle};
})();
