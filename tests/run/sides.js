// Sides as a link: tick scenes, copy, open as the actor. The scenes arrive whole, nothing private goes along, bad links do no harm.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x))),errs=[];addEventListener('error',e=>errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push(String(e.reason)));
const until=async(f,ms=5000)=>{const t=performance.now();for(;;){const v=f();if(v||performance.now()-t>ms)return v;await W(50)}};
await W(800);document.querySelectorAll('dialog[open]').forEach(d=>d.close());
const act=document.querySelector('#movie-actor'),$=s=>act.querySelector(s),phone=document.body.classList.contains('phone');
// a script with everything a link must carry, and things it must not
const T=(t,x,m,r)=>({t,x,...(m&&{m}),...(r&&{r})});
const film=[T('scene','INT. HARBOR OFFICE - DAY',{sn:'7A',notes:[{text:'SECRET NOTE'}],synopsis:'SECRET PLOT'}),T('action','Rain. “Smart quotes”, é, 雨, and <b>tags</b>.'),T('character','MARA'),T('parenthetical','(low)'),T('dialogue','You really came back.',null,[[4,10,'iu']]),T('character','OLD TOM'),T('dialogue','I did.'),
 T('scene','EXT. PIER - NIGHT',{sn:'8'}),T('character','MARA'),T('dialogue','UNSENT LINE.'),T('scene','INT. BOAT - NIGHT',{sn:'9'}),T('character','MARA (V.O.)'),T('dialogue','Go.'),T('character','OLD TOM',{dual:true}),T('dialogue','Stay.'),T('scene','EXT. SEA - DAWN',{sn:'10'}),T('character','OLD TOM'),T('dialogue','Gone.')];
const mine=MW.addToLibrary([{name:'Harbor Test',title:{title:'Harbor Test',contact:'SECRET PHONE'},extra:{production:{locked:true}},blocks:film}])[0];MW.openScript(mine);await W(500);
MW.actor.enter('MARA');MW.actor.show('sides');await until(()=>$('[data-tick="2"]'));
const ticks=()=>[...act.querySelectorAll('[data-tick]')];ok('every scene of the part, all ticked',ticks().length===4&&ticks().every(t=>t.checked),ticks().map(t=>t.checked));
ticks()[2].click();await W(200);ok('untick one: the top box shows some',!ticks()[2].checked&&ticks()[0].indeterminate,ticks().map(t=>t.checked));
ok('keyboard stays on the box',document.activeElement===ticks()[2],document.activeElement?.outerHTML?.slice(0,80));
ticks()[0].click();await W(150);const had=ticks().filter(t=>t.checked).length;ticks()[0].click();await W(150);const none=ticks().filter(t=>t.checked).length;ok('top box ticks all, then none; no buttons with none',had===4&&none===0&&!$('.ac-bar button'),[had,none]);
ticks()[1].click();await W(100);ticks()[3].click();await W(400);
let url='';if(MW.NATIVE){ok('Copy link is there',!!$('[data-k=link]'));const L=MW.insights.sidesList('MARA');url=(await MW.sidesLink.make('MARA',[L[0],L[2]])).url}
else{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{url=t}}});try{Object.defineProperty(navigator,'share',{configurable:true,value:async o=>{url=o.url}})}catch{}$('[data-k=link]').click();await until(()=>url);ok('the button says so',/Link copied|Send link/.test($('[data-k=link]').textContent),$('[data-k=link]').textContent)}
ok('a link to the sides page',/^https:\/\/movie-writer\.vercel\.app\/sides#[\w-]{100,900}$/.test(url),url);const code=url.split('#')[1]||'';
{const z=Uint8Array.from(atob(code.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),t=await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).text();ok('nothing private, no scene that was not ticked',!/SECRET|UNSENT|Gone\./.test(t)&&/Stay\./.test(t),t.slice(0,300))}
// the PDF follows the ticks
{let name='';const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)name=this.download;else c.call(this)};MW.actor.pdf();await until(()=>name,8000);HTMLAnchorElement.prototype.click=c;ok('Save PDF keeps to the ticked scenes',name==='Harbor Test - MARA sides Sc 7A, 9.pdf',name)}
// the actor
const before=Object.keys(MW.lib()).length,go=async h=>{location.hash=h;await until(()=>!/sides=/.test(location.hash));await W(500)};
MW.actor.leave();await W(300);await go('#sides='+code);
const id=MW.state.id,B=MW.serialize();ok('opens on their sides',MW.actor.on&&MW.actor.tab==='sides'&&$('h1')?.textContent==='Mara'&&$('.ac-title')?.textContent==='Harbor Test',[MW.actor.tab,$('.ac-page').innerText.slice(0,120)]);
const cells=[...act.querySelectorAll('.ac-page tbody tr')].map(r=>[...r.cells].map(c=>c.textContent.trim()).join('|'));ok('two scenes, with the film’s own numbers',cells.length===2&&/^7A\s+INT\. HARBOR OFFICE - DAY\|1\|1$/.test(cells[0])&&/^9\s+INT\. BOAT - NIGHT\|1\|/.test(cells[1]),cells);
ok('nothing to tick for the actor',!ticks().length);ok('the address is clean again',!location.hash);
const want=[...film.slice(0,7),...film.slice(10,15)];ok('every word arrived',JSON.stringify(B.map(b=>[b.t,b.x]))===JSON.stringify(want.map(b=>[b.t,b.x])),B.map(b=>b.x));
ok('italics and side by side too',JSON.stringify(B[4].r)==='[[4,10,"iu"]]'&&B[10].m?.dual===true,[B[4],B[10]]);ok('tags in the text stay text',!MW.ed.querySelector('b b')&&/<b>tags<\/b>/.test(B[1].x),B[1]);
ok('scene keeps its number',MW.blocks()[0].dataset.n==='7A'&&MW.blocks()[7].dataset.n==='9',MW.blocks().map(b=>b.dataset.n));
$('[data-k=hear]').click();await W(500);ok('Read the scenes',MW.actor.tab==='read'&&/HARBOR|Harbor/.test($('.ac-head').textContent+$('.ac-head select').selectedOptions[0]?.textContent),$('.ac-head').textContent);
MW.actor.show('sides');await W(300);$('[data-k=learn]').click();await W(500);ok('Rehearse opens the first line',MW.actor.tab==='lines'&&/You really came back/.test($('.ac-mine').textContent),$('.ac-page').innerText.slice(0,120));
// the same link again: the same copy
MW.actor.leave();MW.openScript(mine);await W(300);await go('#sides='+code);ok('same link, same copy',MW.state.id===id&&Object.keys(MW.lib()).length===before+1,[MW.state.id,id]);ok('my own script is untouched',MW.lib()[mine].blocks.length===film.length&&MW.lib()[mine].name==='Harbor Test');
// rewritten sides: only what changed
{MW.actor.leave();MW.openScript(mine);await W(300);const b=MW.blocks()[4];MW.setText(b,'You really came home.');MW.saveNow();await W(300);MW.actor.enter('MARA');MW.actor.show('sides');await W(400);const L=MW.insights.sidesList('MARA'),u=(await MW.sidesLink.make('MARA',[L[0],L[2]])).url.split('#')[1];MW.actor.leave();await go('#sides='+u);MW.actor.show('lines');await W(400);ok('a new link shows the line that changed',MW.state.id!==id&&/1 changed line/.test($('.ac-page').textContent),$('.ac-page').innerText.slice(0,160))}
// tapped by someone who has never been here: straight to their sides, no welcome card, never the writing page first
if(!MW.NATIVE){const keep={...localStorage};localStorage.clear();const f=document.createElement('iframe');f.style.cssText='position:fixed;left:0;top:0;width:390px;height:800px;border:0';f.src='/#sides='+code;document.body.append(f);const seen=new Set();let w,d;
await until(()=>{w=f.contentWindow;d=f.contentDocument;const a=d?.querySelector('#movie-actor');if(w.MW&&!d.documentElement.classList.contains('loading'))seen.add(a&&!a.hidden?'sides':'writing page');return seen.has('sides')},8000);await W(600);
ok('first visit: their sides, nothing else',[...seen].join()==='sides'&&d.querySelector('.ac-title')?.textContent==='Harbor Test'&&!d.querySelector('dialog[open]')&&!w.location.hash,[[...seen],d.querySelector('.ac-title')?.textContent,d.querySelectorAll('dialog[open]').length,w.location.hash.length]);
f.remove();localStorage.clear();for(const k in keep)localStorage.setItem(k,keep[k])}
// bad links
const n=Object.keys(MW.lib()).length,packed=async v=>{const b=new Uint8Array(await new Response(new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
for(const [name,h] of [['cut short',code.slice(0,-12)],['empty',''],['one letter wrong',code.slice(0,60)+(code[60]==='A'?'B':'A')+code.slice(61)],['not sides',await packed({a:1})],['odd shapes',await packed([1,'x','y',[['1',2,[[99,'z']]]]])],['numbers for words',await packed([1,'x','y',[['1',2,[[1,5]]]]])]]){MW.actor.leave();document.querySelector('#toast').textContent='';await go('#sides='+h);ok('bad link, '+name+': says so, adds nothing',Object.keys(MW.lib()).length===n&&/not complete/.test(document.querySelector('#toast').textContent),[Object.keys(MW.lib()).length-n,document.querySelector('#toast').textContent])}
window.hit=0;const evil='<img src=x onerror="hit++">';MW.actor.leave();await go('#sides='+await packed([1,evil,evil,[[evil,evil,[[0,'INT. '+evil],[2,evil.toUpperCase()],[4,evil,[[0,99999,'b'],['x']]]]]]]));await W(400);MW.actor.show('read');await W(300);ok('a nasty link runs nothing',window.hit===0&&!document.querySelector('img[src=x]'),window.hit);
// one shoot day's scenes as a link
{const id=MW.addToLibrary([{name:'Day Test',extra:{production:{locked:true}},blocks:film}])[0];MW.actor.leave();MW.openScript(id);await W(300);const h=MW.blocks().filter(MW.isSceneHeading);MW.setMeta(h[2],{shoot:{d:0,i:0}});MW.setMeta(h[1],{shoot:{d:1,i:0}});MW.saveNow();await W(300);
MW.actor.enter('MARA');MW.actor.show('sides');const pick=await until(()=>$('.ac-page select'));if(pick){pick.selectedIndex=[...pick.options].findIndex(o=>/Day 1/.test(o.textContent));pick.dispatchEvent(new Event('change',{bubbles:true}));await W(500)}
ok('a shoot day has the link too',!!$('[data-k=link]')&&!!$('[data-k=all]'),[!!pick,$('.ac-bar').innerText]);if(!MW.NATIVE&&$('[data-k=link]')){url='';$('[data-k=link]').click();await until(()=>url);MW.actor.leave();await go('#sides='+url.split('#')[1]);ok('and carries only that day',MW.serialize()[0].x==='INT. BOAT - NIGHT'&&MW.serialize().length===5&&MW.blocks()[0].dataset.n==='9',MW.serialize().map(b=>b.x))}}
// too much for one link
{const big=MW.addToLibrary([{name:'Big',blocks:[...Array(60)].flatMap((_,i)=>[T('scene','INT. ROOM '+i+' - DAY'),T('character','ANN'),T('dialogue',[...Array(60)].map(()=>Math.random().toString(36).slice(2,9)).join(' '))])}])[0];MW.actor.leave();MW.openScript(big);await W(400);MW.actor.enter('ANN');MW.actor.show('sides');await W(900);if(!MW.NATIVE){url='';$('[data-k=link]').click();await W(700);ok('too long: asks for fewer scenes',!url&&/fewer scenes/.test(document.querySelector('#toast').textContent),document.querySelector('#toast').textContent)}}
ok('the page fits',act.scrollWidth<=innerWidth&&document.documentElement.scrollWidth<=innerWidth,[act.scrollWidth,innerWidth]);
ok('no errors',!errs.filter(e=>!/ResizeObserver/.test(e)).length,errs);
return R.join('\n');
