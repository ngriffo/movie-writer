// First load: a plain desk, then the finished app, once. Also the trims stay trimmed.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));
const f=document.createElement('iframe');f.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999';
const FRAME=['.browser-menubar','.top','.brand','#script-tab','#insights-tab','[data-act=library]','#all-tools','#workspace-button','.rail','.rail [data-tab=notes]','#dock','#dock [data-t=shot]','#collapse-nav','#ph-nav'],PAGE=['#deskExtent','#film-name','#position','.scene-item','.rail .stats'];
const S=[];let t0=performance.now();f.src='/';document.body.append(f);
while(performance.now()-t0<6000){const d=f.contentDocument,h=d?.documentElement;
 if(d?.querySelector('.browser-menubar')){const at=L=>L.map(s=>{const e=d.querySelector(s);return s+' '+(e?['left','top','width','height'].map(k=>Math.round(e.getBoundingClientRect()[k])).join():'')}),op=s=>[...d.querySelectorAll(s)].map(e=>getComputedStyle(e).opacity).join();
  S.push({hidden:h.classList.contains('loading'),page:op('#main,#film-name,.rail .stats,dialog[open]'),frame:at(FRAME),bg:getComputedStyle(d.querySelector('.atmos')).backgroundColor+getComputedStyle(d.body).backgroundColor,at:at(PAGE).join(' | ')})}
 await W(12)}
const hid=S.filter(s=>s.hidden),vis=S.filter(s=>!s.hidden),end=S[S.length-1];
ok('the frame is there while the script is read',hid.length>0,S.length);
ok('page and title wait until they are ready',hid.every(s=>!/[1-9]/.test(s.page)),hid.find(s=>/[1-9]/.test(s.page))?.page);
ok('shows itself',vis.length>0&&/1/.test(end.page),S.length);
const moved=new Set();for(const s of S)s.frame.forEach((x,i)=>{if(x!==end.frame[i]&&!(FRAME[i]==='#ph-nav'&&s.hidden))moved.add(x+' then '+end.frame[i])});
ok('bar, sidebar and bottom line never move',!moved.size,[...moved].slice(0,12));
ok('one desk color',new Set(S.map(s=>s.bg)).size===1,[...new Set(S.map(s=>s.bg))]);
const seen=[...new Set(vis.map(s=>s.at))];ok('nothing moves once it shows',seen.length===1,seen);
f.remove();
MW.showSample();await W(900);const $=s=>document.querySelector(s);
// Windows are solid, with one calm title; cards and names are written the way people read.
const look=e=>{const c=getComputedStyle(e);return[c.fontFamily.includes('Mono')?'mono':'',+c.fontWeight>500?'heavy '+c.fontWeight:'',c.textTransform!=='none'?c.textTransform:''].filter(Boolean).join(' ')};
const names=[["221B BAKER STREET - MORNING",'221B Baker Street|Morning'],["DARTMOOR - TOR SLOPE - NIGHT",'Dartmoor - Tor Slope|Night'],["DARTMOOR - NIGHT (1742 - FLASHBACK)",'Dartmoor|Night (1742 - Flashback)'],["LAURA LYONS' CAFÉ",'Laura Lyons\' Café|'],["McDonald's - DAY","McDonald's|Day"],['','|']];
const wrong=names.filter(([a,b])=>MW.sceneName(a).join('|')!==b).map(([a])=>a+' = '+MW.sceneName(a).join('|'));ok('scene names read naturally',!wrong.length,wrong);
MW.board.open();await W(500);
{const c=$('.board-card');ok('a card says inside or outside, and when',/^(INT|EXT) · Morning$/.test(c?.querySelector('.board-ie')?.textContent)&&c.querySelector('.board-head').textContent==='221B Baker Street'&&!look(c.querySelector('.board-head')),c?.innerText)}
ok('board has its counts, not the title again',!!$('.board-bar .board-stats b')&&!$('.board-name'));
MW.insights.open();await W(900);ok('insights does not repeat the title',!$('.ins-top h2')&&!!$('.ins-top .sample-attribution'));MW.insights.close();
for(const c of ['Scripts…','Save Draft…','Revisions…']){MW.runCommand(c);await W(300);const m=[...document.querySelectorAll('.modal-bg.open')].pop();ok(c+': title with nothing above it',m&&m.querySelector('.m-head').firstElementChild.tagName==='H2');{const h=m.querySelector('h2'),b=getComputedStyle(m.querySelector('.modal'));ok(c+': calm title on a solid window',!look(h)&&/^rgb\(/.test(b.backgroundColor)&&b.backgroundImage==='none',look(h)+b.backgroundColor+b.backgroundImage)}m?.classList.remove('open')}
MW.runCommand('Compare Drafts…');await W(300);ok('Drafts opens',!!$('.room-dm-bg.open'));$('.room-dm-bg').classList.remove('open');
MW.runCommand('Customize Toolbar…');await W(400);const tb=$('.tbc-row[aria-checked=false]');tb.click();await W(200);ok('Customize Toolbar still adds a tool',!!$('.tbc-row[aria-checked=true]'));$('[data-tbc=defaults]').click();$('[data-tbc=done]').click();
// the voices window, from its button, at this size
f.remove();document.querySelectorAll('dialog[open]').forEach(d=>d.close());if(!MW.blocks().length)MW.showSample();await W(500);MW.runCommand('Find…');await W(500);{const c=document.querySelector('.room-find.open'),s=c&&getComputedStyle(c);ok('Find is solid',!!c&&/^rgb\(/.test(s.backgroundColor)&&s.opacity==='1',s?.backgroundColor);c?.querySelector('[data-f=close]')?.click()}
MW.actor.show('voices');await W(1500);[...document.querySelectorAll('#movie-actor button')].find(b=>b.textContent==='Change voices').click();await W(900);
{const c=document.querySelector('.ins-cast'),r=c.getBoundingClientRect();ok('Change voices opens where you can see and use it',getComputedStyle(c).opacity==='1'&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&c.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),[getComputedStyle(c).opacity,r.left,r.right,r.bottom])}
// small things people and search engines look for
f.remove();MW.actor.leave?.();await W(1200);document.body.classList.add('paper');MW.runCommand('Movie Maker');await W(1800);
{const v=c=>c.match(/[\d.]+/g).slice(0,3).map(x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4),L=c=>{const[r,g,b]=v(c);return .2126*r+.7152*g+.0722*b},row=document.querySelector('#movie-maker .mk-row.on'),bg=row&&L(getComputedStyle(row).backgroundColor),low=row?[...row.querySelectorAll('u,i,em,b')].map(e=>{const a=L(getComputedStyle(e).color);return(Math.max(a,bg)+.05)/(Math.min(a,bg)+.05)}).filter(x=>x<4.5):['no row'];ok('chosen scene is easy to read in Movie Maker',innerWidth<=600||!low.length,low)}
{const bare=['speaker','name','target'].filter((k,i)=>!document.querySelector('['+['data-f','data-s','data-d'][i]+'='+k+']')?.getAttribute('aria-label'));ok('every control has a name',!bare.length,bare)}
{const src=[...document.scripts].find(s=>s.textContent.includes('/_vercel/insights'))?.textContent||'',win={},doc={createElement:()=>({}),head:{append(){}}};new Function('window','document','location','va',src)(win,doc,{hostname:'movie-writer.vercel.app'},(...a)=>win.va(...a));const fn=[...(win.vaq||[])].find(a=>a[0]==='beforeSend')?.[1],u=fn?.({type:'pageview',url:'https://x.app/#abcd-secret'})?.url;ok('the visitor counter never sees an invite code',u==='https://x.app/',u)}
if(!MW.NATIVE){const icon=document.querySelector('link[rel=icon]')?.href,bad=[];for(const u of [icon,'/robots.txt','/sitemap.xml','/privacy.html'])if(!u||!(await fetch(u,{cache:'reload'})).ok)bad.push(u);if(!/WRONG ADDRESS/.test(await(await fetch('/404.html',{cache:'reload'})).text()))bad.push('404');ok('tab icon, robots, sitemap, privacy and 404 pages are there',!bad.length,bad)}
return R.join('\n');
