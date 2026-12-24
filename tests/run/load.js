// First load: a plain desk, then the finished app, once. Also the trims stay trimmed.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));
const f=document.createElement('iframe');f.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999';
const S=[];let t0=performance.now();f.src='/';document.body.append(f);
while(performance.now()-t0<6000){const d=f.contentDocument,h=d?.documentElement;
 if(d?.body&&d.URL!=='about:blank'){const v=e=>e?[...['left','top','width','height']].map(k=>Math.round(e.getBoundingClientRect()[k])).join():'';
  S.push({hidden:h.classList.contains('loading'),old:!d.body.classList.contains('writer-layout')&&!d.body.classList.contains('phone'),op:getComputedStyle(d.body).opacity,dlg:[...d.querySelectorAll('dialog[open]')].map(e=>getComputedStyle(e).opacity).join(),bg:h.style.background,at:['.top','.rail','#deskExtent','#dock','#film-name'].map(s=>v(d.querySelector(s))).join(' | ')})}
 await W(15)}
const hid=S.filter(s=>s.hidden),vis=S.filter(s=>!s.hidden);
ok('starts as a plain desk',hid.length>0&&hid.every(s=>s.op==='0'&&!/[1-9]/.test(s.dlg)&&s.bg),hid.find(s=>s.op!=='0'||/[1-9]/.test(s.dlg)));
ok('shows itself',vis.length>0,S.length);
ok('the old look is never seen',vis.every(s=>!s.old),vis.filter(s=>s.old).length);
const seen=[...new Set(vis.map(s=>s.at))];ok('nothing moves once it shows',seen.length===1,seen);
ok('desk color handed back',vis.every(s=>!s.bg),vis[0]?.bg);
f.remove();
MW.showSample();await W(900);const $=s=>document.querySelector(s);
MW.board.open();await W(500);ok('board has its counts, not the title again',!!$('.board-bar .board-stats b')&&!$('.board-name'));
MW.insights.open();await W(900);ok('insights does not repeat the title',!$('.ins-top h2')&&!!$('.ins-top .sample-attribution'));MW.insights.close();
for(const c of ['Library','Save draft snapshot','Revisions…']){MW.runCommand(c);await W(300);const m=[...document.querySelectorAll('.modal-bg.open')].pop();ok(c+': title with nothing above it',m&&m.querySelector('.m-head').firstElementChild.tagName==='H2');m?.classList.remove('open')}
MW.runCommand('Drafts: compare & restore');await W(300);ok('Drafts opens',!!$('.room-dm-bg.open'));$('.room-dm-bg').classList.remove('open');
MW.runCommand('Customize Toolbar…');await W(400);const tb=$('.tbc-row[aria-checked=false]');tb.click();await W(200);ok('Customize Toolbar still adds a tool',!!$('.tbc-row[aria-checked=true]'));$('[data-tbc=defaults]').click();$('[data-tbc=done]').click();
return R.join('\n');
