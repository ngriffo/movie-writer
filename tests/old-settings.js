// Settings saved by older versions must open with today's toolbar. Website: a real reload for each. Mac: restored in the page, since the app can't be reloaded.
const W=ms=>new Promise(r=>setTimeout(r,ms)),K='moviewriter.workspace.v1',out=[],judge=(n,want,custom,modern,h,vis)=>out.push((custom===(want!=='plain')&&modern&&h===48&&vis.length>4?'ok   ':'FAIL ')+n+' -> '+[want,custom?'custom':'plain',modern?'new layout':'OLD LAYOUT','bar '+h,vis.join(' | ')].join(', '));
const all=['tabs','view','act:library','act:import','act:save','act:print','sep:a','act:focus','act:glass','act:theme','workspace','act:palette','help'];
const his=['tabs','act:palette','view','workspace','sep:a','act:library','act:import','act:save','act:print','sep:b','act:focus','act:glass','act:theme','help'];
const text=['tabs','view','sep:q','cmd:Bold','cmd:Italic','cmd:Underline','element','cmd:Dual Dialogue',...all.slice(2)];
const base={side:'left',width:272,height:520,hidden:{},positions:{},toolbarOrder:[],tabOrder:[],hiddenControls:[]};
const C=[['clean',null,'plain'],['his bar',{toolbarCustom:true,toolbarItems:his},'plain'],['old full bar',{toolbarCustom:true,toolbarItems:all},'plain'],['old bar plus text tools',{toolbarCustom:true,toolbarItems:text},'text'],
['old order',{toolbarOrder:['theme','focus','print','library']},'plain'],['old hidden buttons',{hiddenControls:['tool:library','tool:palette','tool:print']},'plain'],['old moved panels',{positions:{tools:{x:.4,y:.4},dock:{x:.2,y:.2}},hidden:{tools:true}},'plain'],
['old floating list',{side:'float',positions:{rail:{x:.1,y:.15}},toolbarCustom:true,toolbarItems:his},'plain'],['small own bar',{toolbarCustom:true,toolbarItems:['tabs','act:print','workspace']},'own'],['new full bar on purpose',{toolbarCustom:true,toolbarItems:all,toolbarRev:2},'kept']];
const run=async([n,v,want])=>{ if(v)localStorage.setItem(K,JSON.stringify({...base,...v}));else localStorage.removeItem(K);
 const f=document.createElement('iframe');f.style.cssText='position:fixed;left:0;top:0;width:'+innerWidth+'px;height:'+innerHeight+'px;border:0;z-index:99999';f.src='/?sample=hound&legacy='+encodeURIComponent(n);document.body.append(f);
 await new Promise(r=>f.onload=r);await W(2200);const w=f.contentWindow,d=w.document;d.querySelectorAll('dialog[open]').forEach(x=>x.close());await W(300);
 const vis=[...d.querySelectorAll('.top button,.top select,.top a')].filter(e=>e.getClientRects().length&&w.getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden]')).map(e=>(e.textContent.trim()||e.getAttribute('aria-label')||e.title||e.id||e.dataset.act||'?').replace(/\s+/g,' ').slice(0,18));
 judge(n,want,!!w.MW.workspace.state().toolbarCustom,d.body.classList.contains('writer-layout'),Math.round(d.querySelector('.top').getBoundingClientRect().height),vis);f.remove()};
const inPage=async([n,v,want])=>{MW.workspace.restore({...base,...(v||{})});await W(700);const vis=[...document.querySelectorAll('.top button,.top select')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')).map(e=>(e.textContent.trim()||e.title||e.id).slice(0,18));
 judge(n,want,!!MW.workspace.state().toolbarCustom,document.body.classList.contains('writer-layout'),Math.round(document.querySelector('.top').getBoundingClientRect().height),vis)};
await W(2000);document.querySelectorAll('dialog[open]').forEach(d=>d.close());const P=/*P*/0;
if(MW.NATIVE){MW.showSample();await W(1000);for(const c of C)await inPage(c)}else{for(const c of C.filter((_,i)=>i%2===P))await run(c);localStorage.removeItem(K)}
return out.join('\n');
