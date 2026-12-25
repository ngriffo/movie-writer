// Every export gives a real file. On the Mac the save panel answers itself and run.sh looks inside the files.
const W=ms=>new Promise(r=>setTimeout(r,ms)),R=[],ok=(n,v,x)=>R.push((v?'ok   ':'FAIL ')+n+(v?'':' -> '+JSON.stringify(x)));const errs=[];addEventListener('error',e=>/ResizeObserver loop/.test(e.message)||errs.push(e.message));addEventListener('unhandledrejection',e=>errs.push(String(e.reason)));
document.hasFocus=()=>true;await W(1000);document.querySelectorAll('dialog[open]').forEach(d=>d.close());MW.showSample();await W(900);
const mac=MW.NATIVE,$=s=>document.querySelector(s),h=MW.blocks().filter(b=>MW.isSceneHeading(b)),saved=[],said=[];
const put=(i,d,o)=>MW.setMeta(h[i],{shoot:{d,o,...o?{}:{date:'2027-01-14',call:420}},mins:90,items:[{cat:'props',text:'Walking stick'}],shots:[{id:'x'+i,d:'The door opens',s:'Wide'}]});for(let i=0;i<8;i++)put(i,1+(i>>2),i%4);MW.commit();
const toast=MW.toast;MW.toast=(s,...a)=>{said.push(s);if(/^Saved /.test(s))saved.push(s.slice(6));return toast(s,...a)};
if(!mac){ // the browser's part: take the file, and give an export its own page
 HTMLAnchorElement.prototype.click=function(){if(!this.download)return;const n=this.download;fetch(this.href).then(r=>r.arrayBuffer()).then(b=>saved.push(b.byteLength>300?n:'EMPTY '+n))};
 window.open=()=>{const f=document.createElement('iframe');f.style.cssText='position:fixed;left:-9999px;width:1200px;height:900px';document.body.append(f);const w=f.contentWindow;w.print=()=>{const d=w.document,bars=[...d.querySelectorAll('.ins-sh-bar i')].map(x=>x.offsetWidth);if(bars.length)ok('Dialogue Share bars keep their lengths',bars[0]>bars.at(-1)*3,bars);saved.push((d.body.innerText.length>200?'':'EMPTY ')+d.title+'.pdf');setTimeout(()=>f.remove(),50)};return w};}
const go=async(name,want,run)=>{saved.length=said.length=0;try{await run()}catch(e){errs.push(name+': '+e.message)}for(let i=0;i<60&&!saved.length;i++)await W(150);await W(120);ok(name,saved.length===1&&want.test(saved[0]),[saved,said])};
await go('Script PDF',/^[^/]+\.pdf$/,()=>MW.ACTIONS.exportPdf());
await go('Final Draft',/\.fdx$/,()=>MW.ACTIONS.exportFdx());
await go('Fountain',/\.fountain$/,()=>MW.ACTIONS.exportFountain());
MW.insights.open();await W(900);
await go('Export Insights',/Insights\.pdf$/,()=>$('[data-report=export][data-value=summary]').click());
$('[data-report=locations]').click();await W(300);await go('Export location list',/Location list\.pdf$/,()=>$('[data-report=export][data-value=locations]').click());
await go('Sides',/sides.*\.pdf$/i,()=>MW.insights.sides('HOLMES'));MW.insights.close();await W(300);
MW.maker.enter();await W(500);
for(const[k,n]of[['breakdown',/breakdown/i],['schedule',/schedule/i],['oneline',/one.?line/i],['dood',/day out of days/i],['shotslist',/shot list/i],['shotsboards',/storyboard/i]])await go('Movie Maker '+k,n,()=>MW.maker.makePdf(k));
$('[data-side=sheets]').click();await W(300);await go('Movie Maker call sheet',/call sheet/i,()=>MW.maker.makePdf('sheets'));MW.maker.leave();await W(300);
MW.production.openReports();await W(400);
await go('Reports CSV',/\.csv$/,()=>$('[data-r=csv]').click());await go('Stripboard CSV',/Stripboard\.csv$/,()=>$('[data-r=strip]').click());
ok('no errors',!errs.length,errs);return R.join('\n');
