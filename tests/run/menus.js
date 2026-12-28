// Every menu: grouped, named one way, every row real. The table read is Movie Actor's. Windows, notes and messages share one look.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>errs.push(e.message));
await W(1000);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(1200);
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],mac=MW.NATIVE,css=(e,p)=>getComputedStyle(e)[p];
const native=x=>window.webkit.messageHandlers.mw.postMessage(x);
// {menu: [[row, ticked] or null for a line]}
const read=async()=>{
  if(mac){window.__menus=null;await W(200);native({type:'listMenus'});for(let i=0;i<40&&!window.__menus;i++)await W(50);const o=Object.fromEntries(window.__menus),own=o.Edit.findIndex(r=>r&&/Writing Tools|AutoFill|Dictation|Emoji/.test(r[0]));if(own>0)o.Edit.length=o.Edit[own-1]?own:own-1;return o} // macOS adds its own rows to Edit
  const o={};
  for(const b of $$('.browser-menubar button').filter(b=>b.offsetWidth)){
    b.click();const p=$('.browser-menu-popup'),r=p.getBoundingClientRect();
    ok(b.textContent+' menu fits',r.bottom<=innerHeight&&r.right<=innerWidth&&p.scrollHeight<=p.clientHeight+1,[r.bottom,p.scrollHeight,p.clientHeight]);
    o[b.textContent]=[...p.children].map(e=>e.tagName==='HR'?null:[e.querySelector('span').textContent,e.getAttribute('aria-checked')==='true']);b.click();
  }
  return o;
};
const press=async(menu,row)=>{
  if(mac)native({type:'press',title:row});
  else{$$('.browser-menubar button').find(b=>b.textContent===menu).click();[...$('.browser-menu-popup').querySelectorAll('button')].find(b=>b.firstChild.textContent===row).click()}
  await W(300);
};
let m=await read();const names=menu=>m[menu].filter(Boolean).map(r=>r[0]),tick=(menu,row)=>m[menu].find(r=>r&&r[0]===row)?.[1];
// rows that do their own thing instead of running a command of the same name
const OWN=['New Script','Open…','Scripts…','Write Together…','Save','Save As…','Save as Final Draft…','Save as Fountain…','Save as Project…','Connect Folder…','Print…','Print or Export PDF…','Export PDF…','Print in Color','Back Up All Scripts…','Restore from Backup…','Undo','Redo','Select All','Cut','Copy','Paste','Paste and Match Style','Title Page…','Strikethrough','Bold Scene Headings','Underline Scene Headings','Scene Board','Movie Writer','Separate Pages','Color Scene Headings','Color Character Names','Search…','Appearance','Enter Full Screen','Import Folder…','Compare with Original PDF…','Use Original PDF Page Breaks…'];
const have=new Set(MW.commandList().map(c=>c.label.replace(/^Element: /,'')));
for(const k of ['File','Edit','Format','Script','View','Tools']){
  const L=m[k],lost=names(k).filter(n=>!have.has(n)&&!OWN.includes(n));ok(k+': '+names(k).length+' rows, all real',names(k).length>3&&!lost.length,lost);
  ok(k+': lines only between rows',L[0]&&L.at(-1)&&!L.some((r,i)=>!r&&!L[i+1]),L);
  let run=0,most=0;for(const r of L){run=r?run+1:0;most=Math.max(most,run)}ok(k+': no long unbroken list',most<=7,most);
  const odd=names(k).filter(n=>n.split(/[^A-Za-z']+/).some(w=>/^[a-z]{2,}$/.test(w)&&!['of','or','in','to','from','with','as','by','and','for'].includes(w)));ok(k+': every row in title case',!odd.length,odd);
}
ok('every row once',new Set(names('Tools')).size===names('Tools').length&&new Set(names('View')).size===names('View').length,names('View').filter((n,i,a)=>a.indexOf(n)!==i));
ok('both apps share these',['Scene Board','Insights','Vision','Movie Maker','Movie Actor','Focus','Sidebar','Separate Pages','Page View','Customize Toolbar…','Workspace Settings…','Search…'].every(n=>names('View').includes(n)),names('View'));
// ticks follow
ok('Sidebar ticked',tick('View','Sidebar'));await press('View','Sidebar');m=await read();ok('Sidebar unticked and gone',!tick('View','Sidebar')&&!$('.rail').offsetWidth);await press('View','Sidebar');
await press('View','Vision');m=await read();ok('Vision opens, ticked',MW.vision.isOpen&&tick('View','Vision'));await press('View','Vision');
await press('Tools','Lock Scene Numbers');m=await read();ok('Lock turns into Unlock',names('Tools').includes('Unlock Scene Numbers')&&!names('Tools').includes('Lock Scene Numbers'),names('Tools'));await press('Tools','Unlock Scene Numbers');
ok('tags ticked',tick('Tools','Show Breakdown Tags'));await press('Tools','Show Breakdown Tags');m=await read();ok('tags unticked',!tick('Tools','Show Breakdown Tags'));await press('Tools','Show Breakdown Tags');
await press('Tools',names('Tools').find(n=>/^Start Revision/.test(n)));m=await read();const pause=names('Tools').find(n=>/^Pause Revision/.test(n));ok('Start turns into Pause',!!pause,names('Tools'));if(pause)await press('Tools',pause);
const c0=MW.pagination.contd;await press('Format',"Automatic (CONT'D)");m=await read();ok("CONT'D switches",MW.pagination.contd!==c0&&tick('Format',"Automatic (CONT'D)")===!c0);await press('Format',"Automatic (CONT'D)");
if(!mac){
  const b=$$('.browser-menubar button')[0];b.click();const p=$('.browser-menu-popup'),n=p.querySelectorAll('button').length;
  for(let i=0;i<n;i++)document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));ok('arrows pass the lines and come round',document.activeElement===p.querySelector('button'));b.click();
}
// the old glass looks are gone: no command, no shortcut, no setting, nothing see-through
const cls=document.body.className;$('#toast').textContent='';document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'G',code:'KeyG',metaKey:true,shiftKey:true,bubbles:true,cancelable:true}));await W(200);
ok('no glass anywhere',document.body.className===cls&&!$('#toast').textContent&&!/glass|frost/i.test(MW.commandList().map(c=>c.label).join()+$('#workspace-settings').textContent)&&!$('[data-act=glass]'),[$('#toast').textContent,cls,document.body.className]);
const thru=$$('.glass').filter(e=>{const g=css(e,'backgroundColor'),f=css(e,'webkitBackdropFilter')||css(e,'backdropFilter');return /blur/.test(f)||(/^rgba/.test(g)&&!/, 0\)$/.test(g))}).map(e=>e.id||e.className);ok('no blurred or see-through windows',!thru.length,thru);
// names from before
for(const old of ['Table read from caret','Find & replace','Add note to current line','Library','Workspace settings','Toggle sidebar'])ok('old name works: '+old,MW.commandList().some(c=>c.label===MW.commandName(old)));
MW.workspace.set({toolbarCustom:true,toolbarItems:['tabs','cmd:Add note to current line','cmd:Table read from caret']});await W(300);ok('a toolbar made before keeps its buttons',$$('.top .tb-made').length===2,$$('.top .tb-made').map(e=>e.title));MW.workspace.set({toolbarCustom:false,toolbarItems:[]});await W(300);
// note
const line=MW.blocks().find(b=>b.dataset.t==='dialogue');MW.jumpTo(line);MW.setCaret(line,0);await W(300);await press('Tools','Add Note…');const pop=$('.room-pop.open');ok('note opens',!!pop);
if(pop){ok('note is solid',/^rgb\(/.test(css(pop,'backgroundColor')),css(pop,'backgroundColor'));const w=pop.querySelector('.room-pop-where');ok('note label plain',css(w,'textTransform')==='none'&&!/Mono/.test(css(w,'fontFamily')),css(w,'font'));pop.querySelector('[data-p=close]').click()}
// takes
MW.setCaret(line,0);MW.runCommand('Scene Takes…');await W(300);ok('takes title',$('#takes-title').textContent==='Scene takes'&&/^(INT|EXT)\. [A-Z0-9]+[a-z ]/.test($('.takes-scene').textContent),$('.takes-scene').textContent);$('.takes-x').click();await W(100);ok('takes closes',!$('.scene-takes-dialog').open);
// breakdown
$('.tabs [data-tab=breakdown]')?.click();await W(300);const ct=$('.prod-bd-item .ct');ok('breakdown says scenes',/^\d+ scenes?$/.test(ct?.textContent),[ct?.textContent,$$('.tabs [data-tab]').map(e=>e.dataset.tab)]);
if(ct)ok('breakdown label plain',!/Mono/.test(css(ct,'fontFamily'))&&css($('.prod-bd-cat header em'),'backgroundColor')==='rgba(0, 0, 0, 0)');$('.tabs [data-tab=scenes]')?.click();
// search, messages, one shade
MW.ACTIONS.palette();await W(200);ok('search in the interface font',!/Mono/.test(css($('#palIn'),'fontFamily')));MW.closeModals();MW.toast('Test');ok('messages too',!/Mono/.test(css($('#toast'),'fontFamily')));
const veil=css($('#libModal'),'backgroundColor'),off=$$('dialog:not(.tw-card)').filter(d=>{d.showModal();const c=getComputedStyle(d,'::backdrop').backgroundColor;d.close();return c!==veil}).map(d=>d.id||d.className);ok('one shade behind every window',!off.length,[veil,off]);
// table read
const h=MW.blocks().filter(b=>MW.isSceneHeading(b))[3];MW.jumpTo(h.nextElementSibling);MW.setCaret(h.nextElementSibling,0);await W(200);
document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'r',code:'KeyR',metaKey:true,shiftKey:true,bubbles:true,cancelable:true}));await W(1800);
ok('table read is Movie Actor’s',MW.actor.on&&MW.actor.tab==='read'&&!$('.ins-tr'));const at=$('#movie-actor').querySelector('.mk-row.on,.mk-row[aria-current=true],.mk-row[aria-pressed=true]');ok('at the scene the cursor was in',/^\s*0?4/.test(at?.textContent),at?.outerHTML?.slice(0,200));
MW.runCommand('Cast Voices…');await W(900);{const c=$('.ins-cast'),r=c.getBoundingClientRect();ok('cast voices open, and can be seen',css(c,'opacity')==='1'&&c.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))&&!$('.ins-me'),css(c,'opacity'))}$('.ins-cast [data-a=close]')?.click();
MW.actor.leave();await W(1500);MW.insights.open();await W(700);$('[data-x=read]').click();await W(1200);ok('Insights opens it too',MW.actor.on&&MW.actor.tab==='read');MW.actor.leave();await W(1200);
// Help, and the menus in Movie Maker and Movie Actor
ok('Help rows',mac||names('Help').join()==='Movie Writer Help,Keyboard Shortcuts,Send Feedback…,Privacy',mac||names('Help'));
if(!mac)for(const [name,app,views] of [['Movie Maker',MW.maker,{Breakdown:'breakdown',Schedule:'schedule',Shots:'shots','Call Sheets':'sheets'}],['Movie Actor',MW.actor,{Lines:'lines','Table Read':'read',Sides:'sides','Self Tape':'tape'}]]){
  await press('View',name);await W(1500);ok(name+' opens from View',app.on);m=await read();
  for(const k of Object.keys(m)){const L=m[k];ok(name+' '+k+': lines only between rows',L[0]&&L.at(-1)&&!L.some((r,i)=>!r&&!L[i+1]),L)}
  ok(name+' has its own menus',!m.Tools&&!m.Script&&names('File').length>2,Object.keys(m));
  for(const [row,key] of Object.entries(views)){await press('View',row);await W(300);m=await read();ok(name+': '+row+' opens, ticked',(app.side||app.tab)===key&&tick('View',row),[app.side,app.tab])}
  await press('View','Movie Writer');await W(1500);ok(name+' leaves from View',!app.on);
}
const real=errs.filter(e=>!/ResizeObserver/.test(e));ok('no errors',!real.length,real);return R.join('\n');
