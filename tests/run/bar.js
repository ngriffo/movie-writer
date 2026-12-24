// The toolbar: nothing overlaps, every button works, one writer or two, sidebar anywhere, Writer and Maker.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>errs.push(e.message));
await W(1000);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(1200);
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],vis=e=>e&&e.offsetWidth>0;
const box=e=>{const r=e.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom].map(Math.round)};
const clash=(where)=>{const top=$('.top'),t=box(top),els=[...top.querySelectorAll('.brand,#film-name,#doc-menu,.document-tabs,#mk-display,#mk-pdf,#ac-voices,#tw-button,#collapse-nav,.tools button')].filter(vis);
 ok(where+': bar in place',t[1]===(MW.NATIVE?0:28)&&t[3]-t[1]===48,t);if(MW.NATIVE)ok(where+': logo clear of the window buttons',box($('.top .brand'))[0]>=96);else ok(where+': menus above the bar',vis($('.browser-menubar'))&&box($('.browser-menubar'))[3]<=t[1]);ok(where+': bar inside the window',t[0]>=0&&t[2]<=innerWidth,t);
 els.forEach(e=>{const b=box(e);if(b[0]<t[0]||b[2]>t[2]||b[1]<t[1]||b[3]>t[3]+1)ok(where+': '+(e.id||e.className)+' inside bar',false,[b,t])});
 for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const a=box(els[i]),b=box(els[j]);if(els[i].contains(els[j])||els[j].contains(els[i]))continue;if(a[0]<b[2]-1&&b[0]<a[2]-1&&a[1]<b[3]-1&&b[1]<a[3]-1)ok(where+': '+(els[i].id||els[i].className)+' clear of '+(els[j].id||els[j].className),false,[a,b])}
 ok(where+': bar checked '+els.length,els.length>4,els.length)};
clash('writer');
const foot=()=>{const a=['#dock','#position','.rail .stats','.rail #scenesPanel'].map($).filter(vis).map(e=>[e.id||e.className,box(e)]);for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const[p,q]=[a[i][1],a[j][1]];if(p[0]<q[2]-1&&q[0]<p[2]-1&&p[1]<q[3]-1&&q[1]<p[3]-1)return[a[i],a[j]]}return 0};
{ok('bottom words clear of each other',!foot(),foot());
 for(const side of ['right','float','left']){MW.workspace.set({side});await W(500);await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations<9).map(a=>a.finished.catch(()=>{})));clash('panel '+side);if(side!=='float')ok('panel '+side+': bottom words clear',!foot(),foot())}
 const all=MW.toolbarCustomize.current();MW.workspace.set({toolbarCustom:true,toolbarItems:all});await W(600);ok('own toolbar keeps the new look',document.body.classList.contains('writer-layout'));const tl=$('.top .tools');if(innerWidth>1400)ok('own toolbar fits',tl.scrollWidth<=tl.clientWidth+1,[tl.scrollWidth,tl.clientWidth]);MW.workspace.set({toolbarCustom:false,toolbarItems:[]});await W(500);
 MW.ACTIONS.focus();await W(600);ok('Focus hides the words',!vis($('#position')));MW.ACTIONS.focus();await W(600);ok('Focus gives them back',(innerWidth<816||vis($('#position')))&&vis($('#dock')))}
MW.together.open();await W(2500);$('.tw-x')?.click();await W(600);const hb=$('#tw-button');ok('heads button made',!!hb);hb.hidden=false;clash('waiting for partner');
document.body.classList.add('tw-two');MW.maker.logo();await W(1900);clash('two writers');MW.workspace.set({hidden:{rail:true}});await W(600);clash('two writers, sidebar hidden');MW.workspace.set({hidden:{rail:false}});await W(500);document.body.classList.remove('tw-two');MW.maker.logo();await W(1900);hb.hidden=true;$('#tw-line').hidden=true;window.dispatchEvent(new Event('resize'));await W(300);
// every row of the title menu does something on the Mac
const rows=$$('#doc-actions button').map(b=>b.textContent);ok('menu rows',rows.join()==='Rename…,Scripts…,Open…,Save,Print or PDF…,Workspace Settings…,Help',rows);
$('#film-name').click();await W(300);ok('title menu opens',$('#doc-actions').matches(':popover-open'));
$$('#doc-actions button').find(b=>b.textContent==='Help').click();await W(500);ok('Help opens',!!$('dialog[open]'),'none');$$('dialog[open]').forEach(d=>d.close());
$('#film-name').click();await W(200);$$('#doc-actions button').find(b=>b.textContent==='Rename…').click();await W(200);ok('Rename puts the cursor in the name',document.activeElement===$('#docName')&&vis($('#docName')));document.activeElement.blur();await W(200);ok('name back',vis($('#film-name')));
$$('.top button').find(b=>b.matches('[data-act=library]')&&vis(b))?.click();await W(500);ok('Scripts opens',!!$('dialog[open],.modal.open,.on.modal')||!!$$('.scrim,.modal').find(vis),'none');$$('dialog[open]').forEach(d=>d.close());MW.closeModals?.();await W(300);
$('#collapse-nav').click();await W(400);ok('navigator hides',!vis($('.rail'))||$('.rail').classList.contains('workspace-hidden'));$('#collapse-nav').click();await W(400);ok('navigator returns',vis($('.rail')));
// empty bar grabs, buttons do not (the test copy prints GRAB for each)
$('.top').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,detail:1}));$('#film-name').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,detail:1}));
MW.maker.enter();await W(1800);clash('maker');if(innerWidth>900)for(const v of ['breakdown','schedule','shots','sheets']){MW.maker.show(v);await W(250);const p=$('#movie-maker').getBoundingClientRect();ok('maker '+v+' starts under the bar',p.top>=box($('.top'))[3]-2,[p.top,box($('.top'))])}
if(innerWidth>900){MW.maker.show('schedule');await W(300);$('#collapse-nav').click();await W(400);ok('Maker list hides',!vis($('#movie-maker .mk-side'))&&$('#movie-maker .mk-view').getBoundingClientRect().left<5);$('#collapse-nav').click();await W(400);ok('Maker list returns',vis($('#movie-maker .mk-side')))}
const real=errs.filter(e=>!/ResizeObserver/.test(e));ok('no errors',!real.length,real);return R.join('\n');
