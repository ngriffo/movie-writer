// Call sheets: every part that comes from Schedule or Breakdown opens there, and Back returns to the same spot. Typing still works.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>/ResizeObserver loop/.test(e.message)||errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push(String(e.reason)));
document.hasFocus=()=>true;await W(1000);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(900);
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],vis=e=>e&&e.offsetWidth>0,h=MW.blocks().filter(b=>MW.isSceneHeading(b)),view=$('.mk-view'),tab=()=>$('.mk-tabs [aria-selected=true]').dataset.side,back=()=>$('[data-back]');
const put=(i,d,o,x={},m={})=>MW.setMeta(h[i],{shoot:{d,o,...x},...m});put(0,1,0,{date:'2027-01-14',call:420},{loc:'Greystone Mansion',mins:150,items:[{cat:'props',text:'Walking stick'}]});put(2,1,1,{a:[['Lunch',45]]},{mins:120});put(3,1,2,{},{mins:120});for(let i=4;i<20;i++)put(i,2+Math.floor((i-4)/4),(i-4)%4,{},{mins:60});MW.commit();
MW.maker.enter();await W(400);$('[data-side=sheets]').click();await W(500);
// a real click: whatever is on top at that point gets it
const press=(el,fx=.5,fy=.5)=>{el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width*fx,r.top+r.height*fy);t?.click();return t};
const seen=el=>{const r=el?.getBoundingClientRect(),v=view.getBoundingClientRect();return!!r&&r.height>0&&r.top>=v.top-2&&r.bottom<=v.bottom+2};
const trip=async(name,el,land,fx,fy)=>{const to=el.dataset.to||el.querySelector('[data-to]').dataset.to;el.scrollIntoView({block:'center'});const was=view.scrollTop;press(el,fx,fy);await W(80);const l=land();ok(name+' lands',l===true,[l,tab()]);ok(name+' shows Back',vis(back())&&$$('[data-back]').length===1);const b=back();if(!b)return;b.click();await W(80);ok(name+' comes back',tab()==='sheets'&&Math.abs(view.scrollTop-was)<2&&document.activeElement.dataset?.to===to,[tab(),view.scrollTop,was,document.activeElement.outerHTML.slice(0,90)])};
const strip=k=>()=>{const s=$('.mk-strip.picked');return tab()==='schedule'&&$$('.picked').length===1&&s.dataset.strip===String(k)&&seen(s)&&document.activeElement===s||[s?.dataset.strip,seen(s)]},day=n=>()=>tab()==='schedule'&&seen($('[data-day="'+n+'"] header'));
const idx=n=>$$('.cs .s')[n].querySelector('[data-to]').dataset.to.split(':')[1];
await trip('a scene, clicked on its cast',$$('.cs .s')[1],strip(idx(1)),.6,.25);await trip('a scene, clicked on its start time',$$('.cs .s')[2],strip(idx(2)),.96,.25);
await trip('the lunch row',$('.cs .bn'),()=>{const s=document.activeElement;return s.matches('.mk-ban')&&/Lunch/.test(s.textContent)&&seen(s)});
await trip('Edit in Schedule',$('.cs .hh .mv'),day(1));await trip('the date',$('.cs .d [data-to]'),day(1));
const top1=n=>$$('.cs .tm>div').find(d=>d.firstChild.textContent===n).querySelector('[data-to]');await trip('First shot',top1('First shot'),strip(idx(0)));await trip('Wrap',top1('Wrap'),day(1));
await trip('a scene of the next day',$$('.cs .nx')[1],strip($$('.cs .nx [data-to]')[1].dataset.to.split(':')[1]),.7);
await trip('a cast status',$('.cs table [data-to]'),()=>tab()==='schedule'&&seen($('.mk-dood tr.on')));
await trip('Edit in Breakdown',$('.cs h3 .mv'),()=>tab()==='breakdown'&&/Walking stick/.test($('.mk-sheet').textContent)&&$('.mk-lists [data-list=scenes]').getAttribute('aria-selected')==='true');
// a later day keeps its place
$$('[data-sheet]')[4].click();await W(80);const last=$('.cs .d>b').textContent;await trip('a scene on a late day',$$('.cs .s')[3],strip(idx(3)),.6,.25);ok('the same day is still open',$('.cs .d>b').textContent===last,[last,$('.cs .d>b').textContent]);$$('[data-sheet]')[0].click();await W(80);
// typing on a scene row still types
for(const[n,q]of[['description','.x .cs-f'],['location','.y .cs-f']]){press($$('.cs .s')[0].querySelector(q));await W(60);const f=document.activeElement;ok('typing a '+n+' still works',f.tagName==='INPUT'&&tab()==='sheets',f.tagName);const r=f.getBoundingClientRect();ok('the '+n+' box is on top',document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===f);f.value='Typed '+n;f.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await W(80);ok('the '+n+' is kept',$$('.cs .s')[0].textContent.includes('Typed '+n))}
// a change in Schedule is on the sheet when you come back
press($$('.cs .s')[0],.6,.25);await W(80);$('.picked [data-mins]').click();await W(50);document.activeElement.value='1:00';document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await W(80);ok('Back stays after a change',vis(back()));back()?.click();await W(80);ok('the new time is on the sheet',/8:00\sAM/.test($$('.cs .s')[1].textContent),$$('.cs .s')[1].textContent);
// Back is only there when you came from a sheet
$('[data-side=schedule]').click();await W(80);ok('no Back from the tabs',!back());$('[data-side=breakdown]').click();await W(80);ok('no Back in Breakdown from the tabs',!back());
$('[data-side=sheets]').click();await W(80);const over=$$('.cs .hh,.cs h3').filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent);ok('buttons fit beside their titles',!over.length,over);
const lines=$$('.cs .gn')[0].querySelectorAll('h3');ok('titles in a row line up',new Set([...lines].map(e=>Math.round(e.getBoundingClientRect().bottom))).size===1,[...lines].map(e=>e.getBoundingClientRect().bottom));
ok('no errors',!errs.length,errs);view.scrollTop=0;return R.join('\n');
